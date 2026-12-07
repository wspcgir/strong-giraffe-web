use std::collections::HashMap;

use axum::extract::{Path, Query, State};
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Datelike, Duration, FixedOffset, TimeZone, Utc};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::DbConn;
use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::{Muscle, NewMuscle};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercises, muscles, workout_sets};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list).post(create))
        .route("/weekly-volume", get(weekly_volume))
        .route("/:id", get(get_one).patch(update).delete(delete))
        .route("/:id/restore", axum::routing::post(restore))
}

#[derive(Serialize)]
pub struct MuscleResponse {
    id: Uuid,
    name: String,
    archived_at: Option<DateTime<Utc>>,
}

impl From<Muscle> for MuscleResponse {
    fn from(m: Muscle) -> Self {
        Self {
            id: m.id,
            name: m.name,
            archived_at: m.archived_at,
        }
    }
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    archived: bool,
}

async fn list(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<MuscleResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    let mut query = muscles::table.filter(muscles::user_id.eq(user.id)).into_boxed();
    query = if q.archived {
        query.filter(muscles::archived_at.is_not_null())
    } else {
        query.filter(muscles::archived_at.is_null())
    };
    let rows: Vec<Muscle> = query.order(muscles::name.asc()).load(&mut conn)?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

async fn get_one(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<MuscleResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Muscle = muscles::table
        .filter(muscles::id.eq(id))
        .filter(muscles::user_id.eq(user.id))
        .first(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct CreateMuscle {
    name: String,
}

async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<CreateMuscle>,
) -> Result<Json<MuscleResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let new_muscle = NewMuscle {
        user_id: user.id,
        name: body.name,
    };
    let row: Muscle = diesel::insert_into(muscles::table)
        .values(&new_muscle)
        .get_result(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct UpdateMuscle {
    name: String,
}

async fn update(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateMuscle>,
) -> Result<Json<MuscleResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Muscle = diesel::update(
        muscles::table
            .filter(muscles::id.eq(id))
            .filter(muscles::user_id.eq(user.id)),
    )
    .set(muscles::name.eq(body.name))
    .get_result(&mut conn)?;
    Ok(Json(row.into()))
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

    muscles::table
        .filter(muscles::id.eq(id))
        .filter(muscles::user_id.eq(user.id))
        .select(muscles::id)
        .first::<Uuid>(&mut conn)?;

    let dependents: i64 = exercises::table
        .filter(exercises::muscle_id.eq(id))
        .filter(exercises::user_id.eq(user.id))
        .count()
        .get_result(&mut conn)?;

    if dependents > 0 {
        diesel::update(muscles::table.filter(muscles::id.eq(id)))
            .set(muscles::archived_at.eq(Some(Utc::now())))
            .execute(&mut conn)?;
        return Ok(Json(DeleteResult::archived(dependents, "muscle")));
    }

    if !q.confirm {
        return Ok(Json(DeleteResult::confirm_required("muscle")));
    }

    diesel::delete(muscles::table.filter(muscles::id.eq(id))).execute(&mut conn)?;
    Ok(Json(DeleteResult::deleted()))
}

async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<MuscleResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Muscle = diesel::update(
        muscles::table
            .filter(muscles::id.eq(id))
            .filter(muscles::user_id.eq(user.id)),
    )
    .set(muscles::archived_at.eq(None::<DateTime<Utc>>))
    .get_result(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct WeeklyVolumeQuery {
    /// The viewer's current local time, offset included (e.g.
    /// "2026-12-06T22:00:00-08:00") — the week boundary (Sunday–Saturday,
    /// per docs/specs/0001-domain-model.md) is computed in whatever
    /// offset the client is actually in, not the server's.
    now: DateTime<FixedOffset>,
}

#[derive(Serialize)]
pub struct MuscleWeeklyVolume {
    muscle_id: Uuid,
    name: String,
    this_week: i64,
    last_week: i64,
}

fn count_qualifying_sets_in_range(
    conn: &mut DbConn,
    user_id: Uuid,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<HashMap<Uuid, i64>, AppError> {
    // Only Normal/Early-Failure intensity (2/3) counts toward weekly
    // volume — see docs/specs/0001-domain-model.md.
    let rows: Vec<(Uuid, i64)> = workout_sets::table
        .inner_join(exercises::table)
        .filter(workout_sets::user_id.eq(user_id))
        .filter(workout_sets::time.ge(start))
        .filter(workout_sets::time.lt(end))
        .filter(workout_sets::intensity.gt(1))
        .filter(workout_sets::intensity.lt(4))
        .group_by(exercises::muscle_id)
        .select((exercises::muscle_id, diesel::dsl::count(workout_sets::id)))
        .load(conn)?;
    Ok(rows.into_iter().collect())
}

async fn weekly_volume(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<WeeklyVolumeQuery>,
) -> Result<Json<Vec<MuscleWeeklyVolume>>, AppError> {
    let mut conn = state.pool.get()?;

    let offset = *q.now.offset();
    let local_date = q.now.date_naive();
    let days_since_sunday = i64::from(local_date.weekday().num_days_from_sunday());
    let week_start_date = local_date - Duration::days(days_since_sunday);
    let week_start_naive = week_start_date
        .and_hms_opt(0, 0, 0)
        .ok_or_else(|| AppError::BadRequest("invalid date".to_string()))?;
    let week_start_fixed = offset
        .from_local_datetime(&week_start_naive)
        .single()
        .ok_or_else(|| AppError::BadRequest("invalid local time".to_string()))?;

    let this_week_start = week_start_fixed.with_timezone(&Utc);
    let this_week_end = this_week_start + Duration::days(7);
    let last_week_start = this_week_start - Duration::days(7);
    let last_week_end = this_week_start;

    let muscle_rows: Vec<(Uuid, String)> = muscles::table
        .filter(muscles::user_id.eq(user.id))
        .filter(muscles::archived_at.is_null())
        .select((muscles::id, muscles::name))
        .order(muscles::name.asc())
        .load(&mut conn)?;

    let this_week_counts = count_qualifying_sets_in_range(&mut conn, user.id, this_week_start, this_week_end)?;
    let last_week_counts = count_qualifying_sets_in_range(&mut conn, user.id, last_week_start, last_week_end)?;

    let result = muscle_rows
        .into_iter()
        .map(|(id, name)| MuscleWeeklyVolume {
            muscle_id: id,
            name,
            this_week: *this_week_counts.get(&id).unwrap_or(&0),
            last_week: *last_week_counts.get(&id).unwrap_or(&0),
        })
        .collect();
    Ok(Json(result))
}
