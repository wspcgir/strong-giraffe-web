use axum::extract::{Path, Query, State};
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::DbConn;
use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::{NewWorkoutSet, WorkoutSet};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercise_variations, exercises, workout_sets};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list).post(create))
        .route("/latest", get(latest))
        .route("/:id", get(get_one).patch(update).delete(delete))
}

fn validate_intensity(intensity: i16) -> Result<(), AppError> {
    if !(0..=4).contains(&intensity) {
        return Err(AppError::BadRequest("intensity must be between 0 and 4".to_string()));
    }
    Ok(())
}

fn check_exercise_ownership(conn: &mut DbConn, exercise_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    exercises::table
        .filter(exercises::id.eq(exercise_id))
        .filter(exercises::user_id.eq(user_id))
        .select(exercises::id)
        .first::<Uuid>(conn)?;
    Ok(())
}

/// A variation must belong to both the current user AND the specific
/// exercise being logged — a variation from a different exercise
/// shouldn't be attachable, even if you happen to own it.
fn check_variation_belongs_to_exercise(
    conn: &mut DbConn,
    variation_id: Uuid,
    exercise_id: Uuid,
    user_id: Uuid,
) -> Result<(), AppError> {
    exercise_variations::table
        .filter(exercise_variations::id.eq(variation_id))
        .filter(exercise_variations::exercise_id.eq(exercise_id))
        .filter(exercise_variations::user_id.eq(user_id))
        .select(exercise_variations::id)
        .first::<Uuid>(conn)?;
    Ok(())
}

type SetSummaryRow = (Uuid, Uuid, String, Option<Uuid>, Option<String>, i32, f32, DateTime<Utc>, i16);
type SetContentRow = (
    Uuid,
    Uuid,
    String,
    Option<Uuid>,
    Option<String>,
    i32,
    f32,
    DateTime<Utc>,
    i16,
    String,
);

#[derive(Serialize)]
pub struct SetSummaryResponse {
    id: Uuid,
    exercise_id: Uuid,
    exercise_name: String,
    variation_id: Option<Uuid>,
    variation_name: Option<String>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
}

impl From<SetSummaryRow> for SetSummaryResponse {
    fn from(
        (id, exercise_id, exercise_name, variation_id, variation_name, reps, weight, time, intensity): SetSummaryRow,
    ) -> Self {
        Self {
            id,
            exercise_id,
            exercise_name,
            variation_id,
            variation_name,
            reps,
            weight,
            time,
            intensity,
        }
    }
}

#[derive(Serialize)]
pub struct SetContentResponse {
    id: Uuid,
    exercise_id: Uuid,
    exercise_name: String,
    variation_id: Option<Uuid>,
    variation_name: Option<String>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
    comment: String,
}

impl From<SetContentRow> for SetContentResponse {
    fn from(
        (id, exercise_id, exercise_name, variation_id, variation_name, reps, weight, time, intensity, comment): SetContentRow,
    ) -> Self {
        Self {
            id,
            exercise_id,
            exercise_name,
            variation_id,
            variation_name,
            reps,
            weight,
            time,
            intensity,
            comment,
        }
    }
}

#[derive(Serialize)]
pub struct PlainSetResponse {
    id: Uuid,
    exercise_id: Uuid,
    variation_id: Option<Uuid>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
    comment: String,
}

impl From<WorkoutSet> for PlainSetResponse {
    fn from(s: WorkoutSet) -> Self {
        Self {
            id: s.id,
            exercise_id: s.exercise_id,
            variation_id: s.variation_id,
            reps: s.reps,
            weight: s.weight,
            time: s.time,
            intensity: s.intensity,
            comment: s.comment,
        }
    }
}

fn load_content(conn: &mut DbConn, id: Uuid, user_id: Uuid) -> Result<SetContentResponse, AppError> {
    let row = workout_sets::table
        .inner_join(exercises::table)
        .left_join(exercise_variations::table)
        .filter(workout_sets::id.eq(id))
        .filter(workout_sets::user_id.eq(user_id))
        .select((
            workout_sets::id,
            workout_sets::exercise_id,
            exercises::name,
            workout_sets::variation_id,
            exercise_variations::name.nullable(),
            workout_sets::reps,
            workout_sets::weight,
            workout_sets::time,
            workout_sets::intensity,
            workout_sets::comment,
        ))
        .first::<SetContentRow>(conn)?;
    Ok(row.into())
}

#[derive(Deserialize)]
pub struct ListQuery {
    exercise_id: Option<Uuid>,
    /// Only meaningful when `exercise_id` is also given (the
    /// previous-sets-lookback use case): present = exact match, absent =
    /// `variation_id IS NULL`. When `exercise_id` is absent (the unscoped
    /// history view), this is ignored entirely.
    variation_id: Option<Uuid>,
    before: Option<DateTime<Utc>>,
    limit: Option<i64>,
}

async fn list(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<SetSummaryResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    let mut query = workout_sets::table
        .inner_join(exercises::table)
        .left_join(exercise_variations::table)
        .filter(workout_sets::user_id.eq(user.id))
        .into_boxed();

    if let Some(exercise_id) = q.exercise_id {
        query = query.filter(workout_sets::exercise_id.eq(exercise_id));
        query = match q.variation_id {
            Some(v) => query.filter(workout_sets::variation_id.eq(v)),
            None => query.filter(workout_sets::variation_id.is_null()),
        };
    }
    if let Some(before) = q.before {
        query = query.filter(workout_sets::time.lt(before));
    }
    if let Some(limit) = q.limit {
        query = query.limit(limit);
    }

    let rows = query
        .select((
            workout_sets::id,
            workout_sets::exercise_id,
            exercises::name,
            workout_sets::variation_id,
            exercise_variations::name.nullable(),
            workout_sets::reps,
            workout_sets::weight,
            workout_sets::time,
            workout_sets::intensity,
        ))
        .order(workout_sets::time.desc())
        .load::<SetSummaryRow>(&mut conn)?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

#[derive(Deserialize)]
pub struct LatestQuery {
    exclude_id: Option<Uuid>,
}

async fn latest(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<LatestQuery>,
) -> Result<Json<Option<PlainSetResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    let mut query = workout_sets::table.filter(workout_sets::user_id.eq(user.id)).into_boxed();
    if let Some(exclude_id) = q.exclude_id {
        query = query.filter(workout_sets::id.ne(exclude_id));
    }
    let row: Option<WorkoutSet> = query.order(workout_sets::time.desc()).first(&mut conn).optional()?;
    Ok(Json(row.map(Into::into)))
}

async fn get_one(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<SetContentResponse>, AppError> {
    let mut conn = state.pool.get()?;
    Ok(Json(load_content(&mut conn, id, user.id)?))
}

#[derive(Deserialize)]
pub struct CreateSet {
    exercise_id: Uuid,
    variation_id: Option<Uuid>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
    #[serde(default)]
    comment: String,
}

async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<CreateSet>,
) -> Result<Json<SetContentResponse>, AppError> {
    let mut conn = state.pool.get()?;
    validate_intensity(body.intensity)?;
    check_exercise_ownership(&mut conn, body.exercise_id, user.id)?;
    if let Some(variation_id) = body.variation_id {
        check_variation_belongs_to_exercise(&mut conn, variation_id, body.exercise_id, user.id)?;
    }

    let new_set = NewWorkoutSet {
        user_id: user.id,
        exercise_id: body.exercise_id,
        variation_id: body.variation_id,
        reps: body.reps,
        weight: body.weight,
        time: body.time,
        intensity: body.intensity,
        comment: body.comment,
    };
    let row: WorkoutSet = diesel::insert_into(workout_sets::table)
        .values(&new_set)
        .get_result(&mut conn)?;
    Ok(Json(load_content(&mut conn, row.id, user.id)?))
}

/// No `time` field — a set's timestamp is fixed at creation (when the
/// draft editor was opened, per docs/specs/0003-functional-requirements.md)
/// and the web UI never exposes a way to change it, so the update
/// endpoint doesn't accept one either.
#[derive(Deserialize)]
pub struct UpdateSet {
    exercise_id: Uuid,
    variation_id: Option<Uuid>,
    reps: i32,
    weight: f32,
    intensity: i16,
    #[serde(default)]
    comment: String,
}

async fn update(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateSet>,
) -> Result<Json<SetContentResponse>, AppError> {
    let mut conn = state.pool.get()?;
    validate_intensity(body.intensity)?;
    check_exercise_ownership(&mut conn, body.exercise_id, user.id)?;
    if let Some(variation_id) = body.variation_id {
        check_variation_belongs_to_exercise(&mut conn, variation_id, body.exercise_id, user.id)?;
    }

    diesel::update(
        workout_sets::table
            .filter(workout_sets::id.eq(id))
            .filter(workout_sets::user_id.eq(user.id)),
    )
    .set((
        workout_sets::exercise_id.eq(body.exercise_id),
        workout_sets::variation_id.eq(body.variation_id),
        workout_sets::reps.eq(body.reps),
        workout_sets::weight.eq(body.weight),
        workout_sets::intensity.eq(body.intensity),
        workout_sets::comment.eq(body.comment),
    ))
    .execute(&mut conn)?;
    Ok(Json(load_content(&mut conn, id, user.id)?))
}

#[derive(Deserialize)]
pub struct DeleteQuery {
    #[serde(default)]
    confirm: bool,
}

/// A workout set can never have dependents — nothing references one —
/// so this never archives, only ever confirm-required or deleted. See
/// "Deletion" under Global patterns in
/// docs/specs/0003-functional-requirements.md.
async fn delete(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Query(q): Query<DeleteQuery>,
) -> Result<Json<DeleteResult>, AppError> {
    let mut conn = state.pool.get()?;

    workout_sets::table
        .filter(workout_sets::id.eq(id))
        .filter(workout_sets::user_id.eq(user.id))
        .select(workout_sets::id)
        .first::<Uuid>(&mut conn)?;

    if !q.confirm {
        return Ok(Json(DeleteResult::confirm_required("workout set")));
    }

    diesel::delete(workout_sets::table.filter(workout_sets::id.eq(id))).execute(&mut conn)?;
    Ok(Json(DeleteResult::deleted()))
}
