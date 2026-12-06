use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum_extra::extract::cookie::CookieJar;
use uuid::Uuid;

use crate::error::AppError;
use crate::models::User;
use crate::sessions::{resolve_session, SESSION_COOKIE_NAME};
use crate::state::AppState;

/// Resolves the session cookie to the requesting user. 401s if the cookie
/// is missing, malformed, points at an expired/nonexistent session, or
/// the user is disabled — all collapsed to one outcome on purpose, none
/// of those cases need to be distinguishable to the client.
pub struct CurrentUser(pub User);

#[axum::async_trait]
impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let jar = CookieJar::from_headers(&parts.headers);
        let session_id = jar
            .get(SESSION_COOKIE_NAME)
            .and_then(|cookie| Uuid::parse_str(cookie.value()).ok())
            .ok_or(AppError::Unauthorized)?;

        let mut conn = state.pool.get().map_err(|e| AppError::Internal(e.into()))?;
        let user = resolve_session(&mut conn, session_id).map_err(AppError::Internal)?;
        user.map(CurrentUser).ok_or(AppError::Unauthorized)
    }
}
