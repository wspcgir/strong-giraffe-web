use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::verify_password;
use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::models::User;
use crate::schema::users;
use crate::sessions::{create_session, delete_session, SESSION_COOKIE_NAME};
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/login", post(login))
        .route("/logout", post(logout))
        .route("/me", get(me))
}

#[derive(Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

#[derive(Serialize)]
struct UserResponse {
    id: Uuid,
    email: String,
    is_admin: bool,
}

impl From<User> for UserResponse {
    fn from(u: User) -> Self {
        UserResponse {
            id: u.id,
            email: u.email,
            is_admin: u.is_admin,
        }
    }
}

fn session_cookie(session_id: Uuid) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE_NAME, session_id.to_string()))
        .http_only(true)
        .secure(true)
        .same_site(SameSite::Lax)
        .path("/")
        .build()
}

async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(req): Json<LoginRequest>,
) -> Result<(CookieJar, Json<UserResponse>), AppError> {
    let mut conn = state.pool.get().map_err(|e| AppError::Internal(e.into()))?;

    let user: Option<User> = users::table
        .filter(users::email.eq(&req.email))
        .first(&mut conn)
        .optional()
        .map_err(|e| AppError::Internal(e.into()))?;

    let user = match user {
        Some(u) if u.disabled_at.is_none() => u,
        _ => return Err(AppError::Unauthorized),
    };

    let valid = verify_password(&req.password, &user.password_hash).map_err(AppError::Internal)?;
    if !valid {
        return Err(AppError::Unauthorized);
    }

    let session = create_session(&mut conn, user.id).map_err(AppError::Internal)?;
    let jar = jar.add(session_cookie(session.id));
    Ok((jar, Json(user.into())))
}

async fn logout(State(state): State<AppState>, jar: CookieJar) -> Result<(CookieJar, StatusCode), AppError> {
    if let Some(cookie) = jar.get(SESSION_COOKIE_NAME) {
        if let Ok(session_id) = Uuid::parse_str(cookie.value()) {
            let mut conn = state.pool.get().map_err(|e| AppError::Internal(e.into()))?;
            delete_session(&mut conn, session_id).map_err(AppError::Internal)?;
        }
    }
    let jar = jar.remove(Cookie::from(SESSION_COOKIE_NAME));
    Ok((jar, StatusCode::NO_CONTENT))
}

async fn me(CurrentUser(user): CurrentUser) -> Json<UserResponse> {
    Json(user.into())
}
