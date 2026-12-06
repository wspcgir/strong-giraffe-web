use axum::extract::{Path, Query, State};
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::{Muscle, NewMuscle};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercises, muscles};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list).post(create))
        .route("/:id", axum::routing::patch(update).delete(delete))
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
