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
use crate::models::{Exercise, NewExercise};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercise_variations, exercises, muscles, workout_sets};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list).post(create))
        .route("/:id", get(get_one).patch(update).delete(delete))
        .route("/:id/restore", axum::routing::post(restore))
        .nest("/:id/variations", crate::routes::exercise_variations::nested_router())
}

#[derive(Serialize)]
pub struct ExerciseResponse {
    id: Uuid,
    muscle_id: Uuid,
    name: String,
    archived_at: Option<DateTime<Utc>>,
}

impl From<Exercise> for ExerciseResponse {
    fn from(e: Exercise) -> Self {
        Self {
            id: e.id,
            muscle_id: e.muscle_id,
            name: e.name,
            archived_at: e.archived_at,
        }
    }
}

/// An exercise's `muscle_id` must belong to the same user — the FK alone
/// only guarantees the muscle exists, not that it's this user's. Checked
/// on every create/update rather than trusted from the client.
fn check_muscle_ownership(conn: &mut DbConn, muscle_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    muscles::table
        .filter(muscles::id.eq(muscle_id))
        .filter(muscles::user_id.eq(user_id))
        .select(muscles::id)
        .first::<Uuid>(conn)?;
    Ok(())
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
) -> Result<Json<Vec<ExerciseResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    let mut query = exercises::table.filter(exercises::user_id.eq(user.id)).into_boxed();
    query = if q.archived {
        query.filter(exercises::archived_at.is_not_null())
    } else {
        query.filter(exercises::archived_at.is_null())
    };
    let rows: Vec<Exercise> = query.order(exercises::name.asc()).load(&mut conn)?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

async fn get_one(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ExerciseResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Exercise = exercises::table
        .filter(exercises::id.eq(id))
        .filter(exercises::user_id.eq(user.id))
        .first(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct CreateExercise {
    name: String,
    muscle_id: Uuid,
}

async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<CreateExercise>,
) -> Result<Json<ExerciseResponse>, AppError> {
    let mut conn = state.pool.get()?;
    check_muscle_ownership(&mut conn, body.muscle_id, user.id)?;

    let new_exercise = NewExercise {
        user_id: user.id,
        muscle_id: body.muscle_id,
        name: body.name,
    };
    let row: Exercise = diesel::insert_into(exercises::table)
        .values(&new_exercise)
        .get_result(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct UpdateExercise {
    name: String,
    muscle_id: Uuid,
}

async fn update(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateExercise>,
) -> Result<Json<ExerciseResponse>, AppError> {
    let mut conn = state.pool.get()?;
    check_muscle_ownership(&mut conn, body.muscle_id, user.id)?;

    let row: Exercise = diesel::update(
        exercises::table
            .filter(exercises::id.eq(id))
            .filter(exercises::user_id.eq(user.id)),
    )
    .set((exercises::name.eq(body.name), exercises::muscle_id.eq(body.muscle_id)))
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

    exercises::table
        .filter(exercises::id.eq(id))
        .filter(exercises::user_id.eq(user.id))
        .select(exercises::id)
        .first::<Uuid>(&mut conn)?;

    let variations_n: i64 = exercise_variations::table
        .filter(exercise_variations::exercise_id.eq(id))
        .filter(exercise_variations::user_id.eq(user.id))
        .count()
        .get_result(&mut conn)?;
    let sets_n: i64 = workout_sets::table
        .filter(workout_sets::exercise_id.eq(id))
        .filter(workout_sets::user_id.eq(user.id))
        .count()
        .get_result(&mut conn)?;
    let dependents = variations_n + sets_n;

    if dependents > 0 {
        diesel::update(exercises::table.filter(exercises::id.eq(id)))
            .set(exercises::archived_at.eq(Some(Utc::now())))
            .execute(&mut conn)?;
        return Ok(Json(DeleteResult::archived(dependents, "exercise")));
    }

    if !q.confirm {
        return Ok(Json(DeleteResult::confirm_required("exercise")));
    }

    diesel::delete(exercises::table.filter(exercises::id.eq(id))).execute(&mut conn)?;
    Ok(Json(DeleteResult::deleted()))
}

async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ExerciseResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Exercise = diesel::update(
        exercises::table
            .filter(exercises::id.eq(id))
            .filter(exercises::user_id.eq(user.id)),
    )
    .set(exercises::archived_at.eq(None::<DateTime<Utc>>))
    .get_result(&mut conn)?;
    Ok(Json(row.into()))
}
