use anyhow::{Context, Result};
use chrono::{Duration, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::db::DbConn;
use crate::models::{NewSession, Session, User};
use crate::schema::{sessions, users};

pub const SESSION_COOKIE_NAME: &str = "session_id";
const SESSION_LIFETIME_DAYS: i64 = 30;

pub fn create_session(conn: &mut DbConn, user_id: Uuid) -> Result<Session> {
    let new_session = NewSession {
        user_id,
        expires_at: Utc::now() + Duration::days(SESSION_LIFETIME_DAYS),
    };
    diesel::insert_into(sessions::table)
        .values(&new_session)
        .get_result(conn)
        .context("failed to create session")
}

pub fn delete_session(conn: &mut DbConn, session_id: Uuid) -> Result<()> {
    diesel::delete(sessions::table.filter(sessions::id.eq(session_id))).execute(conn)?;
    Ok(())
}

/// Resolves a session token to its user. Returns `Ok(None)` for any
/// invalid/expired/disabled case rather than an error — the caller (the
/// `CurrentUser` extractor) turns that into a 401, there's nothing
/// exceptional about a stale cookie.
pub fn resolve_session(conn: &mut DbConn, session_id: Uuid) -> Result<Option<User>> {
    let session: Option<Session> = sessions::table
        .filter(sessions::id.eq(session_id))
        .first(conn)
        .optional()?;

    let Some(session) = session else { return Ok(None) };
    if session.expires_at < Utc::now() {
        return Ok(None);
    }

    let user: Option<User> = users::table
        .filter(users::id.eq(session.user_id))
        .first(conn)
        .optional()?;

    Ok(user.filter(|u| u.disabled_at.is_none()))
}
