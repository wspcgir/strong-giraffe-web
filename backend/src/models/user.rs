use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::schema::users;

/// See docs/design/0004-user-accounts.md and docs/specs/0001-domain-model.md
/// for the account design this mirrors (Rung 1: Argon2 + server-side
/// sessions, `disabled_at` following the same archive-or-confirm pattern
/// used by every other entity).
#[derive(Queryable, Selectable, Debug)]
#[diesel(table_name = users)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct User {
    pub id: Uuid,
    pub email: String,
    pub password_hash: String,
    pub is_admin: bool,
    pub disabled_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub default_location_id: Option<Uuid>,
    pub use_default_location: bool,
}

#[derive(Insertable)]
#[diesel(table_name = users)]
pub struct NewUser<'a> {
    pub email: &'a str,
    pub password_hash: &'a str,
}
