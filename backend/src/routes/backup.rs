use std::collections::HashSet;

use axum::extract::State;
use axum::http::header;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::DbConn;
use crate::error::AppError;
use crate::extractors::CurrentUser;
use crate::schema::{exercise_variations, exercises, locations, muscles, workout_sets};
use crate::state::AppState;

/// Mounted at /backup (GET self, POST restore) and /export (GET csv) —
/// ported from `AppRepository.createBackup`/`restoreFromBackup`/
/// `createCSV`. See docs/tasks/0020-drawer-pattern-and-backup-restore.md.
pub fn router() -> Router<AppState> {
    Router::new().route("/", get(create_backup).post(restore))
}

pub fn export_router() -> Router<AppState> {
    Router::new().route("/csv", get(export_csv))
}

/// No `archived_at` on any entity — mirrors the native gap documented in
/// docs/specs/0001-domain-model.md ("no archived-exercise state"):
/// restoring a backup always comes back active, generalized here from
/// just Exercise to every archivable entity. No `equipment` either,
/// same documented gap.
#[derive(Serialize, Deserialize)]
struct BackupLocation {
    id: Uuid,
    name: String,
}

#[derive(Serialize, Deserialize)]
struct BackupMuscle {
    id: Uuid,
    name: String,
}

#[derive(Serialize, Deserialize)]
struct BackupExercise {
    id: Uuid,
    name: String,
    muscle_id: Uuid,
}

#[derive(Serialize, Deserialize)]
struct BackupVariation {
    id: Uuid,
    name: String,
    exercise_id: Uuid,
    location_id: Option<Uuid>,
}

#[derive(Serialize, Deserialize)]
struct BackupSet {
    id: Uuid,
    exercise_id: Uuid,
    variation_id: Option<Uuid>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
    comment: String,
}

#[derive(Serialize, Deserialize)]
struct Backup {
    locations: Vec<BackupLocation>,
    muscles: Vec<BackupMuscle>,
    exercises: Vec<BackupExercise>,
    variations: Vec<BackupVariation>,
    sets: Vec<BackupSet>,
}

async fn create_backup(State(state): State<AppState>, CurrentUser(user): CurrentUser) -> Result<Json<Backup>, AppError> {
    let mut conn = state.pool.get()?;

    let locations: Vec<BackupLocation> = locations::table
        .filter(locations::user_id.eq(user.id))
        .select((locations::id, locations::name))
        .load::<(Uuid, String)>(&mut conn)?
        .into_iter()
        .map(|(id, name)| BackupLocation { id, name })
        .collect();

    let muscles: Vec<BackupMuscle> = muscles::table
        .filter(muscles::user_id.eq(user.id))
        .select((muscles::id, muscles::name))
        .load::<(Uuid, String)>(&mut conn)?
        .into_iter()
        .map(|(id, name)| BackupMuscle { id, name })
        .collect();

    let exercises: Vec<BackupExercise> = exercises::table
        .filter(exercises::user_id.eq(user.id))
        .select((exercises::id, exercises::name, exercises::muscle_id))
        .load::<(Uuid, String, Uuid)>(&mut conn)?
        .into_iter()
        .map(|(id, name, muscle_id)| BackupExercise { id, name, muscle_id })
        .collect();

    let variations: Vec<BackupVariation> = exercise_variations::table
        .filter(exercise_variations::user_id.eq(user.id))
        .select((
            exercise_variations::id,
            exercise_variations::name,
            exercise_variations::exercise_id,
            exercise_variations::location_id,
        ))
        .load::<(Uuid, String, Uuid, Option<Uuid>)>(&mut conn)?
        .into_iter()
        .map(|(id, name, exercise_id, location_id)| BackupVariation {
            id,
            name,
            exercise_id,
            location_id,
        })
        .collect();

    let sets: Vec<BackupSet> = workout_sets::table
        .filter(workout_sets::user_id.eq(user.id))
        .select((
            workout_sets::id,
            workout_sets::exercise_id,
            workout_sets::variation_id,
            workout_sets::reps,
            workout_sets::weight,
            workout_sets::time,
            workout_sets::intensity,
            workout_sets::comment,
        ))
        .load::<(Uuid, Uuid, Option<Uuid>, i32, f32, DateTime<Utc>, i16, String)>(&mut conn)?
        .into_iter()
        .map(|(id, exercise_id, variation_id, reps, weight, time, intensity, comment)| BackupSet {
            id,
            exercise_id,
            variation_id,
            reps,
            weight,
            time,
            intensity,
            comment,
        })
        .collect();

    Ok(Json(Backup {
        locations,
        muscles,
        exercises,
        variations,
        sets,
    }))
}

#[derive(Insertable)]
#[diesel(table_name = locations)]
struct InsertLocation {
    id: Uuid,
    user_id: Uuid,
    name: String,
}

#[derive(Insertable)]
#[diesel(table_name = muscles)]
struct InsertMuscle {
    id: Uuid,
    user_id: Uuid,
    name: String,
}

#[derive(Insertable)]
#[diesel(table_name = exercises)]
struct InsertExercise {
    id: Uuid,
    user_id: Uuid,
    muscle_id: Uuid,
    name: String,
}

#[derive(Insertable)]
#[diesel(table_name = exercise_variations)]
struct InsertVariation {
    id: Uuid,
    user_id: Uuid,
    exercise_id: Uuid,
    location_id: Option<Uuid>,
    name: String,
}

#[derive(Insertable)]
#[diesel(table_name = workout_sets)]
struct InsertSet {
    id: Uuid,
    user_id: Uuid,
    exercise_id: Uuid,
    variation_id: Option<Uuid>,
    reps: i32,
    weight: f32,
    time: DateTime<Utc>,
    intensity: i16,
    comment: String,
}

fn owned_ids(conn: &mut DbConn, user_id: Uuid, table_name: &str) -> Result<HashSet<Uuid>, AppError> {
    let rows: Vec<Uuid> = match table_name {
        "locations" => locations::table
            .filter(locations::user_id.eq(user_id))
            .select(locations::id)
            .load(conn)?,
        "muscles" => muscles::table
            .filter(muscles::user_id.eq(user_id))
            .select(muscles::id)
            .load(conn)?,
        "exercises" => exercises::table
            .filter(exercises::user_id.eq(user_id))
            .select(exercises::id)
            .load(conn)?,
        "exercise_variations" => exercise_variations::table
            .filter(exercise_variations::user_id.eq(user_id))
            .select(exercise_variations::id)
            .load(conn)?,
        _ => unreachable!(),
    };
    Ok(rows.into_iter().collect())
}

/// Bulk-inserts a full snapshot, ignore-on-conflict by id (idempotent
/// re-import), same as native `restoreFromBackup`. `user_id` is forced
/// to the caller on every row regardless of what the file contains, and
/// every foreign key is checked against what the caller actually owns
/// (re-queried after each entity's insert, since a row may reference
/// something inserted earlier in this same request) — a row whose parent
/// doesn't resolve to an owned id is silently dropped rather than
/// failing the whole restore, the same "ignore what doesn't fit" spirit
/// as the conflict handling. The native single-user app has no
/// equivalent check to make, since nothing else could own the data.
async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<Backup>,
) -> Result<axum::http::StatusCode, AppError> {
    for s in &body.sets {
        if !(0..=4).contains(&s.intensity) {
            return Err(AppError::BadRequest("intensity must be between 0 and 4".to_string()));
        }
    }

    let mut conn = state.pool.get()?;
    conn.transaction::<_, AppError, _>(|conn| {
        let new_locations: Vec<InsertLocation> = body
            .locations
            .iter()
            .map(|l| InsertLocation {
                id: l.id,
                user_id: user.id,
                name: l.name.clone(),
            })
            .collect();
        diesel::insert_into(locations::table)
            .values(&new_locations)
            .on_conflict(locations::id)
            .do_nothing()
            .execute(conn)?;

        let new_muscles: Vec<InsertMuscle> = body
            .muscles
            .iter()
            .map(|m| InsertMuscle {
                id: m.id,
                user_id: user.id,
                name: m.name.clone(),
            })
            .collect();
        diesel::insert_into(muscles::table)
            .values(&new_muscles)
            .on_conflict(muscles::id)
            .do_nothing()
            .execute(conn)?;

        let owned_muscles = owned_ids(conn, user.id, "muscles")?;
        let new_exercises: Vec<InsertExercise> = body
            .exercises
            .iter()
            .filter(|e| owned_muscles.contains(&e.muscle_id))
            .map(|e| InsertExercise {
                id: e.id,
                user_id: user.id,
                muscle_id: e.muscle_id,
                name: e.name.clone(),
            })
            .collect();
        diesel::insert_into(exercises::table)
            .values(&new_exercises)
            .on_conflict(exercises::id)
            .do_nothing()
            .execute(conn)?;

        let owned_locations = owned_ids(conn, user.id, "locations")?;
        let owned_exercises = owned_ids(conn, user.id, "exercises")?;
        let new_variations: Vec<InsertVariation> = body
            .variations
            .iter()
            .filter(|v| owned_exercises.contains(&v.exercise_id))
            .filter(|v| v.location_id.is_none_or(|id| owned_locations.contains(&id)))
            .map(|v| InsertVariation {
                id: v.id,
                user_id: user.id,
                exercise_id: v.exercise_id,
                location_id: v.location_id,
                name: v.name.clone(),
            })
            .collect();
        diesel::insert_into(exercise_variations::table)
            .values(&new_variations)
            .on_conflict(exercise_variations::id)
            .do_nothing()
            .execute(conn)?;

        let owned_variations = owned_ids(conn, user.id, "exercise_variations")?;
        let new_sets: Vec<InsertSet> = body
            .sets
            .iter()
            .filter(|s| owned_exercises.contains(&s.exercise_id))
            .filter(|s| s.variation_id.is_none_or(|id| owned_variations.contains(&id)))
            .map(|s| InsertSet {
                id: s.id,
                user_id: user.id,
                exercise_id: s.exercise_id,
                variation_id: s.variation_id,
                reps: s.reps,
                weight: s.weight,
                time: s.time,
                intensity: s.intensity,
                comment: s.comment.clone(),
            })
            .collect();
        diesel::insert_into(workout_sets::table)
            .values(&new_sets)
            .on_conflict(workout_sets::id)
            .do_nothing()
            .execute(conn)?;

        Ok(())
    })?;

    Ok(axum::http::StatusCode::NO_CONTENT)
}

/// Wraps a CSV field in quotes (doubling any internal quotes) if it
/// contains a comma, quote, or newline — fixes a real native bug
/// (zero escaping, so a comma in a name silently shifts every column
/// after it) rather than preserving it. See docs/tasks/
/// 0020-drawer-pattern-and-backup-restore.md for why this one's fixed
/// but the `variationName`/`variationId` "null"-string quirk below
/// isn't.
fn csv_field(s: &str) -> String {
    if s.contains(',') || s.contains('"') || s.contains('\n') {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

type SetSummaryRow = (Uuid, Uuid, String, Option<Uuid>, Option<String>, i32, f32, DateTime<Utc>, i16);

async fn export_csv(State(state): State<AppState>, CurrentUser(user): CurrentUser) -> Result<Response, AppError> {
    let mut conn = state.pool.get()?;

    let rows = workout_sets::table
        .inner_join(exercises::table)
        .left_join(exercise_variations::table)
        .filter(workout_sets::user_id.eq(user.id))
        .select((
            workout_sets::id,
            workout_sets::exercise_id,
            exercises::name,
            workout_sets::variation_id,
            exercise_variations::name.nullable(),
            workout_sets::reps,
            workout_sets::weight,
            workout_sets::time,
            workout_sets::intensity,
        ))
        .order(workout_sets::time.asc())
        .load::<SetSummaryRow>(&mut conn)?;

    let mut csv = "id,exerciseName,exerciseId,variationName,variationId,reps,weight,time,intensity".to_string();
    for (id, exercise_id, exercise_name, variation_id, variation_name, reps, weight, time, intensity) in rows {
        // Kotlin string-interpolates a null `variationName`/`variationId`
        // as the literal text "null" (not empty) — ported verbatim, see
        // the module doc comment on `csv_field` above.
        let variation_name = variation_name.unwrap_or_else(|| "null".to_string());
        let variation_id = variation_id.map(|v| v.to_string()).unwrap_or_else(|| "null".to_string());
        csv.push('\n');
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{}",
            id,
            csv_field(&exercise_name),
            exercise_id,
            csv_field(&variation_name),
            variation_id,
            reps,
            weight,
            time.to_rfc3339(),
            intensity,
        ));
    }

    Ok((
        [(header::CONTENT_TYPE, "text/csv; charset=utf-8")],
        csv,
    )
        .into_response())
}
