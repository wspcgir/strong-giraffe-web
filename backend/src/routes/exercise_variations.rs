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
use crate::models::{ExerciseVariation, NewExerciseVariation};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercise_variations, exercises, locations, workout_sets};
use crate::state::AppState;

/// Mounted at /exercises/:id/variations — list and create, scoped to a
/// specific exercise (an id the parent router already extracted).
pub fn nested_router() -> Router<AppState> {
    Router::new().route("/", get(list).post(create))
}

/// Mounted at /exercise_variations — a variation's own id is already
/// globally unique and user-scoped, so update/delete/restore don't need
/// the parent exercise id repeated in the path.
pub fn item_router() -> Router<AppState> {
    Router::new()
        .route("/:id", get(get_one).patch(update).delete(delete))
        .route("/:id/restore", axum::routing::post(restore))
}

type VariationRow = (Uuid, String, Option<Uuid>, Option<DateTime<Utc>>, Option<String>);

#[derive(Serialize)]
pub struct VariationResponse {
    id: Uuid,
    name: String,
    location_id: Option<Uuid>,
    location_name: Option<String>,
    archived_at: Option<DateTime<Utc>>,
}

impl From<VariationRow> for VariationResponse {
    fn from((id, name, location_id, archived_at, location_name): VariationRow) -> Self {
        Self {
            id,
            name,
            location_id,
            location_name,
            archived_at,
        }
    }
}

fn check_exercise_ownership(conn: &mut DbConn, exercise_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    exercises::table
        .filter(exercises::id.eq(exercise_id))
        .filter(exercises::user_id.eq(user_id))
        .select(exercises::id)
        .first::<Uuid>(conn)?;
    Ok(())
}

fn check_location_ownership(conn: &mut DbConn, location_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    locations::table
        .filter(locations::id.eq(location_id))
        .filter(locations::user_id.eq(user_id))
        .select(locations::id)
        .first::<Uuid>(conn)?;
    Ok(())
}

fn load_one(conn: &mut DbConn, id: Uuid, user_id: Uuid) -> Result<VariationResponse, AppError> {
    let row = exercise_variations::table
        .left_join(locations::table)
        .filter(exercise_variations::id.eq(id))
        .filter(exercise_variations::user_id.eq(user_id))
        .select((
            exercise_variations::id,
            exercise_variations::name,
            exercise_variations::location_id,
            exercise_variations::archived_at,
            locations::name.nullable(),
        ))
        .first::<VariationRow>(conn)?;
    Ok(row.into())
}

async fn get_one(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<VariationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    Ok(Json(load_one(&mut conn, id, user.id)?))
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    archived: bool,
    location_id: Option<Uuid>,
}

async fn list(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(exercise_id): Path<Uuid>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<VariationResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    check_exercise_ownership(&mut conn, exercise_id, user.id)?;

    let mut query = exercise_variations::table
        .left_join(locations::table)
        .filter(exercise_variations::exercise_id.eq(exercise_id))
        .filter(exercise_variations::user_id.eq(user.id))
        .into_boxed();
    query = if q.archived {
        query.filter(exercise_variations::archived_at.is_not_null())
    } else {
        query.filter(exercise_variations::archived_at.is_null())
    };
    if let Some(location_id) = q.location_id {
        // A variation with no location at all applies anywhere, so it
        // should still show up when filtering to a specific location.
        query = query.filter(
            exercise_variations::location_id
                .eq(location_id)
                .or(exercise_variations::location_id.is_null()),
        );
    }
    let rows = query
        .select((
            exercise_variations::id,
            exercise_variations::name,
            exercise_variations::location_id,
            exercise_variations::archived_at,
            locations::name.nullable(),
        ))
        .order(exercise_variations::name.asc())
        .load::<VariationRow>(&mut conn)?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

#[derive(Deserialize)]
pub struct CreateVariation {
    name: String,
    location_id: Option<Uuid>,
}

async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(exercise_id): Path<Uuid>,
    Json(body): Json<CreateVariation>,
) -> Result<Json<VariationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    check_exercise_ownership(&mut conn, exercise_id, user.id)?;
    if let Some(location_id) = body.location_id {
        check_location_ownership(&mut conn, location_id, user.id)?;
    }

    let new_variation = NewExerciseVariation {
        user_id: user.id,
        exercise_id,
        location_id: body.location_id,
        name: body.name,
    };
    let row: ExerciseVariation = diesel::insert_into(exercise_variations::table)
        .values(&new_variation)
        .get_result(&mut conn)?;
    Ok(Json(load_one(&mut conn, row.id, user.id)?))
}

#[derive(Deserialize)]
pub struct UpdateVariation {
    name: String,
    location_id: Option<Uuid>,
}

async fn update(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateVariation>,
) -> Result<Json<VariationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    if let Some(location_id) = body.location_id {
        check_location_ownership(&mut conn, location_id, user.id)?;
    }

    diesel::update(
        exercise_variations::table
            .filter(exercise_variations::id.eq(id))
            .filter(exercise_variations::user_id.eq(user.id)),
    )
    .set((
        exercise_variations::name.eq(body.name),
        exercise_variations::location_id.eq(body.location_id),
    ))
    .execute(&mut conn)?;
    Ok(Json(load_one(&mut conn, id, user.id)?))
}

#[derive(Deserialize)]
pub struct DeleteQuery {
    #[serde(default)]
    confirm: bool,
}

async fn delete(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Query(q): Query<DeleteQuery>,
) -> Result<Json<DeleteResult>, AppError> {
    let mut conn = state.pool.get()?;

    exercise_variations::table
        .filter(exercise_variations::id.eq(id))
        .filter(exercise_variations::user_id.eq(user.id))
        .select(exercise_variations::id)
        .first::<Uuid>(&mut conn)?;

    let dependents: i64 = workout_sets::table
        .filter(workout_sets::variation_id.eq(id))
        .filter(workout_sets::user_id.eq(user.id))
        .count()
        .get_result(&mut conn)?;

    if dependents > 0 {
        diesel::update(exercise_variations::table.filter(exercise_variations::id.eq(id)))
            .set(exercise_variations::archived_at.eq(Some(Utc::now())))
            .execute(&mut conn)?;
        return Ok(Json(DeleteResult::archived(dependents, "exercise variation")));
    }

    if !q.confirm {
        return Ok(Json(DeleteResult::confirm_required("exercise variation")));
    }

    diesel::delete(exercise_variations::table.filter(exercise_variations::id.eq(id))).execute(&mut conn)?;
    Ok(Json(DeleteResult::deleted()))
}

async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<VariationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    diesel::update(
        exercise_variations::table
            .filter(exercise_variations::id.eq(id))
            .filter(exercise_variations::user_id.eq(user.id)),
    )
    .set(exercise_variations::archived_at.eq(None::<DateTime<Utc>>))
    .execute(&mut conn)?;
    Ok(Json(load_one(&mut conn, id, user.id)?))
}
