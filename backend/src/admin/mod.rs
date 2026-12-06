//! Admin CLI subcommand implementations.
//!
//! See docs/design/0004-user-accounts.md: this is deliberately a CLI, not
//! a web admin panel. Every "delete" here follows the same
//! archive-or-confirm rule as the rest of the schema (see
//! docs/specs/0003-functional-requirements.md) — generalized to `User`:
//! disable instead of delete when the user has any logged data, confirm
//! then permanently delete when they have none.

use anyhow::{anyhow, Context, Result};
use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::auth::{generate_temp_password, hash_password};
use crate::db::DbConn;
use crate::models::{NewUser, User};
use crate::schema::{exercise_variations, exercises, locations, muscles, sessions, users, workout_sets};

fn resolve_user(conn: &mut DbConn, user_ref: &str) -> Result<User> {
    let found = if let Ok(id) = Uuid::parse_str(user_ref) {
        users::table.filter(users::id.eq(id)).first::<User>(conn)
    } else {
        users::table.filter(users::email.eq(user_ref)).first::<User>(conn)
    };
    found.optional()?.ok_or_else(|| anyhow!("no user found matching '{user_ref}'"))
}

fn count_dependents(conn: &mut DbConn, user_id: Uuid) -> Result<i64> {
    let locations_n: i64 = locations::table.filter(locations::user_id.eq(user_id)).count().get_result(conn)?;
    let muscles_n: i64 = muscles::table.filter(muscles::user_id.eq(user_id)).count().get_result(conn)?;
    let exercises_n: i64 = exercises::table.filter(exercises::user_id.eq(user_id)).count().get_result(conn)?;
    let variations_n: i64 = exercise_variations::table
        .filter(exercise_variations::user_id.eq(user_id))
        .count()
        .get_result(conn)?;
    let sets_n: i64 = workout_sets::table.filter(workout_sets::user_id.eq(user_id)).count().get_result(conn)?;
    Ok(locations_n + muscles_n + exercises_n + variations_n + sets_n)
}

fn disable(conn: &mut DbConn, user: &User) -> Result<()> {
    conn.transaction::<_, anyhow::Error, _>(|conn| {
        diesel::update(users::table.filter(users::id.eq(user.id)))
            .set(users::disabled_at.eq(Some(Utc::now())))
            .execute(conn)?;
        diesel::delete(sessions::table.filter(sessions::user_id.eq(user.id))).execute(conn)?;
        Ok(())
    })
}

pub fn create_user(conn: &mut DbConn, email: &str, password: Option<String>) -> Result<()> {
    let (password, generated) = match password {
        Some(p) => (p, false),
        None => (generate_temp_password(), true),
    };
    let hash = hash_password(&password)?;
    let new_user = NewUser { email, password_hash: &hash };
    let user: User = diesel::insert_into(users::table)
        .values(&new_user)
        .get_result(conn)
        .context("failed to create user (is the email already taken?)")?;

    println!("Created user {} ({})", user.email, user.id);
    if generated {
        println!("Temporary password (relay this out-of-band — it will not be shown again): {password}");
    }
    Ok(())
}

pub fn list_users(conn: &mut DbConn) -> Result<()> {
    let all: Vec<User> = users::table.order(users::created_at.asc()).load(conn)?;
    println!(
        "{:<36}  {:<30}  {:<5}  {:<25}  created_at",
        "id", "email", "admin", "disabled_at"
    );
    for u in all {
        println!(
            "{:<36}  {:<30}  {:<5}  {:<25}  {}",
            u.id,
            u.email,
            u.is_admin,
            u.disabled_at.map(|d| d.to_rfc3339()).unwrap_or_default(),
            u.created_at.to_rfc3339(),
        );
    }
    Ok(())
}

pub fn reset_password(conn: &mut DbConn, user_ref: &str, password: Option<String>) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    let (password, generated) = match password {
        Some(p) => (p, false),
        None => (generate_temp_password(), true),
    };
    let hash = hash_password(&password)?;

    conn.transaction::<_, anyhow::Error, _>(|conn| {
        diesel::update(users::table.filter(users::id.eq(user.id)))
            .set(users::password_hash.eq(&hash))
            .execute(conn)?;
        diesel::delete(sessions::table.filter(sessions::user_id.eq(user.id))).execute(conn)?;
        Ok(())
    })?;

    println!("Password reset for {}. All existing sessions were invalidated.", user.email);
    if generated {
        println!("New temporary password (relay this out-of-band): {password}");
    }
    Ok(())
}

pub fn disable_user(conn: &mut DbConn, user_ref: &str) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    disable(conn, &user)?;
    println!("Disabled {} and invalidated their sessions.", user.email);
    Ok(())
}

pub fn enable_user(conn: &mut DbConn, user_ref: &str) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    diesel::update(users::table.filter(users::id.eq(user.id)))
        .set(users::disabled_at.eq(None::<DateTime<Utc>>))
        .execute(conn)?;
    println!("Re-enabled {}.", user.email);
    Ok(())
}

pub fn delete_user(conn: &mut DbConn, user_ref: &str, confirmed: bool) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    let dependents = count_dependents(conn, user.id)?;

    if dependents > 0 {
        disable(conn, &user)?;
        println!(
            "{} has {dependents} row(s) of logged data, so they were disabled instead of \
             deleted — same rule as every other entity in this app.",
            user.email
        );
        return Ok(());
    }

    if !confirmed {
        println!("{} has no data and is safe to permanently delete.", user.email);
        println!("Re-run with --yes to confirm — this cannot be undone.");
        return Ok(());
    }

    conn.transaction::<_, anyhow::Error, _>(|conn| {
        diesel::delete(sessions::table.filter(sessions::user_id.eq(user.id))).execute(conn)?;
        diesel::delete(users::table.filter(users::id.eq(user.id))).execute(conn)?;
        Ok(())
    })?;
    println!("Permanently deleted {}.", user.email);
    Ok(())
}

pub fn grant_admin(conn: &mut DbConn, user_ref: &str) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    diesel::update(users::table.filter(users::id.eq(user.id)))
        .set(users::is_admin.eq(true))
        .execute(conn)?;
    println!("{} is now an admin.", user.email);
    Ok(())
}

pub fn revoke_admin(conn: &mut DbConn, user_ref: &str) -> Result<()> {
    let user = resolve_user(conn, user_ref)?;
    diesel::update(users::table.filter(users::id.eq(user.id)))
        .set(users::is_admin.eq(false))
        .execute(conn)?;
    println!("{} is no longer an admin.", user.email);
    Ok(())
}
