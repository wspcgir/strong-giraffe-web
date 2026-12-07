use axum::extract::{Path, Query, State};
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::{Location, NewLocation};
use crate::routes::delete_result::DeleteResult;
use crate::schema::{exercise_variations, locations};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list).post(create))
        .route("/:id", get(get_one).patch(update).delete(delete))
        .route("/:id/restore", axum::routing::post(restore))
}

#[derive(Serialize)]
pub struct LocationResponse {
    id: Uuid,
    name: String,
    archived_at: Option<DateTime<Utc>>,
}

impl From<Location> for LocationResponse {
    fn from(l: Location) -> Self {
        Self {
            id: l.id,
            name: l.name,
            archived_at: l.archived_at,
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
) -> Result<Json<Vec<LocationResponse>>, AppError> {
    let mut conn = state.pool.get()?;
    let mut query = locations::table
        .filter(locations::user_id.eq(user.id))
        .into_boxed();
    query = if q.archived {
        query.filter(locations::archived_at.is_not_null())
    } else {
        query.filter(locations::archived_at.is_null())
    };
    let rows: Vec<Location> = query.order(locations::name.asc()).load(&mut conn)?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

async fn get_one(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<LocationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Location = locations::table
        .filter(locations::id.eq(id))
        .filter(locations::user_id.eq(user.id))
        .first(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct CreateLocation {
    name: String,
}

async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<CreateLocation>,
) -> Result<Json<LocationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let new_location = NewLocation {
        user_id: user.id,
        name: body.name,
    };
    let row: Location = diesel::insert_into(locations::table)
        .values(&new_location)
        .get_result(&mut conn)?;
    Ok(Json(row.into()))
}

#[derive(Deserialize)]
pub struct UpdateLocation {
    name: String,
}

async fn update(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateLocation>,
) -> Result<Json<LocationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Location = diesel::update(
        locations::table
            .filter(locations::id.eq(id))
            .filter(locations::user_id.eq(user.id)),
    )
    .set(locations::name.eq(body.name))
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

    // Confirms the row exists and belongs to this user before anything else.
    locations::table
        .filter(locations::id.eq(id))
        .filter(locations::user_id.eq(user.id))
        .select(locations::id)
        .first::<Uuid>(&mut conn)?;

    let dependents: i64 = exercise_variations::table
        .filter(exercise_variations::location_id.eq(id))
        .filter(exercise_variations::user_id.eq(user.id))
        .count()
        .get_result(&mut conn)?;

    if dependents > 0 {
        diesel::update(locations::table.filter(locations::id.eq(id)))
            .set(locations::archived_at.eq(Some(Utc::now())))
            .execute(&mut conn)?;
        return Ok(Json(DeleteResult::archived(dependents, "location")));
    }

    if !q.confirm {
        return Ok(Json(DeleteResult::confirm_required("location")));
    }

    diesel::delete(locations::table.filter(locations::id.eq(id))).execute(&mut conn)?;
    Ok(Json(DeleteResult::deleted()))
}

async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<LocationResponse>, AppError> {
    let mut conn = state.pool.get()?;
    let row: Location = diesel::update(
        locations::table
            .filter(locations::id.eq(id))
            .filter(locations::user_id.eq(user.id)),
    )
    .set(locations::archived_at.eq(None::<DateTime<Utc>>))
    .get_result(&mut conn)?;
    Ok(Json(row.into()))
}
