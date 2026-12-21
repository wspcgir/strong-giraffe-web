use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::DbConn;
use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::User;
use crate::schema::{locations, users};
use crate::state::AppState;

/// Per-user settings, currently just the default-location preference
/// used to filter the exercise-variation picker when logging a new set
/// (see docs/specs/0003-functional-requirements.md "Sets list"). Not a
/// standalone resource with its own id — one row's worth of columns on
/// `users`, exposed as a singleton under `/settings`.
pub fn router() -> Router<AppState> {
    Router::new().route("/", get(get_settings).patch(update_settings))
}

#[derive(Serialize)]
pub struct SettingsResponse {
    default_location_id: Option<Uuid>,
    default_location_name: Option<String>,
    use_default_location: bool,
}

fn check_location_ownership(conn: &mut DbConn, location_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    locations::table
        .filter(locations::id.eq(location_id))
        .filter(locations::user_id.eq(user_id))
        .select(locations::id)
        .first::<Uuid>(conn)?;
    Ok(())
}

fn load_settings(conn: &mut DbConn, user: &User) -> Result<SettingsResponse, AppError> {
    let default_location_name = match user.default_location_id {
        Some(id) => locations::table.filter(locations::id.eq(id)).select(locations::name).first(conn).optional()?,
        None => None,
    };
    Ok(SettingsResponse {
        default_location_id: user.default_location_id,
        default_location_name,
        use_default_location: user.use_default_location,
    })
}

async fn get_settings(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Json<SettingsResponse>, AppError> {
    let mut conn = state.pool.get()?;
    Ok(Json(load_settings(&mut conn, &user)?))
}

#[derive(Deserialize)]
pub struct UpdateSettings {
    default_location_id: Option<Uuid>,
    use_default_location: bool,
}

async fn update_settings(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<UpdateSettings>,
) -> Result<Json<SettingsResponse>, AppError> {
    let mut conn = state.pool.get()?;
    if body.use_default_location && body.default_location_id.is_none() {
        return Err(AppError::BadRequest(
            "default_location_id is required when use_default_location is enabled".to_string(),
        ));
    }
    if let Some(location_id) = body.default_location_id {
        check_location_ownership(&mut conn, location_id, user.id)?;
    }

    diesel::update(users::table.filter(users::id.eq(user.id)))
        .set((
            users::default_location_id.eq(body.default_location_id),
            users::use_default_location.eq(body.use_default_location),
        ))
        .execute(&mut conn)?;

    let updated: User = users::table.filter(users::id.eq(user.id)).first(&mut conn)?;
    Ok(Json(load_settings(&mut conn, &updated)?))
}
