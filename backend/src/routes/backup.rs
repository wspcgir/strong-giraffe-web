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

/// The wire format mirrors the *actual* native JSON exactly, verified
/// against a real export from the native app (not inferred from the
/// Kotlin `data class` shapes alone, which would have been wrong): every
/// id and every `Reps`/`Weight`/`Comment`-typed field is a plain Kotlin
/// `data class` wrapper, and kotlinx.serialization serializes those as
/// `{"value": ...}`, not as a bare scalar — only `Time` and `Intensity`
/// have custom serializers that flatten to a raw scalar (epoch seconds,
/// plain int). Field names also follow the native model's own property
/// names (`muscle`, `exercise`, `location`, `variation`), not this API's
/// usual `_id` suffix. Matching this exactly (both directions — export
/// produces it, restore accepts it) is what makes a real backup taken
/// out of the native Android app actually importable here, which is the
/// whole point of the feature. See
/// docs/tasks/0020-drawer-pattern-and-backup-restore.md.
///
/// No `archived_at` on any entity — mirrors the native gap documented in
/// docs/specs/0001-domain-model.md ("no archived-exercise state"):
/// restoring a backup always comes back active, generalized here from
/// just Exercise to every archivable entity. `location`/`equipment` on
/// a set are the legacy dormant fields documented in that same doc —
/// accepted (so a real native export deserializes at all) but ignored
/// on restore and always written back out as `null` on export, since
/// this schema has no columns for them.
#[derive(Serialize, Deserialize, Clone, Copy)]
struct IdVal {
    value: Uuid,
}

impl From<Uuid> for IdVal {
    fn from(value: Uuid) -> Self {
        IdVal { value }
    }
}

#[derive(Serialize, Deserialize)]
struct IntVal {
    value: i32,
}

#[derive(Serialize, Deserialize)]
struct FloatVal {
    value: f32,
}

#[derive(Serialize, Deserialize)]
struct StringVal {
    value: String,
}

#[derive(Serialize, Deserialize)]
struct BackupLocation {
    id: IdVal,
    name: String,
}

#[derive(Serialize, Deserialize)]
struct BackupMuscle {
    id: IdVal,
    name: String,
}

#[derive(Serialize, Deserialize)]
struct BackupExercise {
    id: IdVal,
    name: String,
    muscle: IdVal,
}

#[derive(Serialize, Deserialize)]
struct BackupVariation {
    id: IdVal,
    name: String,
    exercise: IdVal,
    location: Option<IdVal>,
}

#[derive(Serialize, Deserialize)]
struct BackupSet {
    id: IdVal,
    exercise: IdVal,
    #[serde(default)]
    location: Option<IdVal>,
    #[serde(default)]
    equipment: Option<IdVal>,
    variation: Option<IdVal>,
    reps: IntVal,
    weight: FloatVal,
    /// Epoch seconds, matching `Time`'s custom serializer natively —
    /// not an RFC3339 string like the rest of this API.
    time: i64,
    intensity: i16,
    comment: StringVal,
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
        .map(|(id, name)| BackupLocation { id: id.into(), name })
        .collect();

    let muscles: Vec<BackupMuscle> = muscles::table
        .filter(muscles::user_id.eq(user.id))
        .select((muscles::id, muscles::name))
        .load::<(Uuid, String)>(&mut conn)?
        .into_iter()
        .map(|(id, name)| BackupMuscle { id: id.into(), name })
        .collect();

    let exercises: Vec<BackupExercise> = exercises::table
        .filter(exercises::user_id.eq(user.id))
        .select((exercises::id, exercises::name, exercises::muscle_id))
        .load::<(Uuid, String, Uuid)>(&mut conn)?
        .into_iter()
        .map(|(id, name, muscle_id)| BackupExercise {
            id: id.into(),
            name,
            muscle: muscle_id.into(),
        })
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
            id: id.into(),
            name,
            exercise: exercise_id.into(),
            location: location_id.map(Into::into),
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
            id: id.into(),
            exercise: exercise_id.into(),
            location: None,
            equipment: None,
            variation: variation_id.map(Into::into),
            reps: IntVal { value: reps },
            weight: FloatVal { value: weight },
            time: time.timestamp(),
            intensity,
            comment: StringVal { value: comment },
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

/// Wipes every existing row the caller owns, then bulk-inserts the
/// snapshot — **not** native `restoreFromBackup`'s behavior (that one
/// only ever merges, ignore-on-conflict, never deletes anything first).
/// Decided explicitly for the web port: a merge silently did nothing at
/// all on an id collision with a *different* user's existing rows (ids
/// are a backup's own fixed UUIDs, generated once by whatever client
/// first created the record — colliding with another account is a real
/// possibility here in a way it never was for the native single-user
/// app), which is confusing and hard to diagnose. Wipe-then-restore
/// makes Restore an unambiguous "this file is now my data" operation.
/// `user_id` is forced to the caller on every inserted row regardless of
/// what the file contains, and every foreign key is still checked
/// against what the caller actually owns post-wipe (re-queried after
/// each entity's insert, since a row may reference something inserted
/// earlier in this same request) — a row whose parent doesn't resolve to
/// an owned id is silently dropped. `on_conflict(id).do_nothing()` is
/// kept as a last-resort safety net for the one case wiping doesn't
/// cover: a row's id colliding with a *different* user's existing row
/// (still possible, just rare — random UUIDs); such a row is silently
/// skipped rather than erroring out the whole restore.
async fn restore(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<Backup>,
) -> Result<axum::http::StatusCode, AppError> {
    for s in &body.sets {
        if !(0..=4).contains(&s.intensity) {
            return Err(AppError::BadRequest("intensity must be between 0 and 4".to_string()));
        }
        if DateTime::from_timestamp(s.time, 0).is_none() {
            return Err(AppError::BadRequest("set time is not a valid epoch-seconds value".to_string()));
        }
    }

    let mut conn = state.pool.get()?;
    conn.transaction::<_, AppError, _>(|conn| {
        diesel::delete(workout_sets::table.filter(workout_sets::user_id.eq(user.id))).execute(conn)?;
        diesel::delete(exercise_variations::table.filter(exercise_variations::user_id.eq(user.id))).execute(conn)?;
        diesel::delete(exercises::table.filter(exercises::user_id.eq(user.id))).execute(conn)?;
        diesel::delete(muscles::table.filter(muscles::user_id.eq(user.id))).execute(conn)?;
        diesel::delete(locations::table.filter(locations::user_id.eq(user.id))).execute(conn)?;

        let new_locations: Vec<InsertLocation> = body
            .locations
            .iter()
            .map(|l| InsertLocation {
                id: l.id.value,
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
                id: m.id.value,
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
            .filter(|e| owned_muscles.contains(&e.muscle.value))
            .map(|e| InsertExercise {
                id: e.id.value,
                user_id: user.id,
                muscle_id: e.muscle.value,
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
            .filter(|v| owned_exercises.contains(&v.exercise.value))
            .filter(|v| v.location.is_none_or(|id| owned_locations.contains(&id.value)))
            .map(|v| InsertVariation {
                id: v.id.value,
                user_id: user.id,
                exercise_id: v.exercise.value,
                location_id: v.location.map(|l| l.value),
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
            .filter(|s| owned_exercises.contains(&s.exercise.value))
            .filter(|s| s.variation.is_none_or(|v| owned_variations.contains(&v.value)))
            .map(|s| InsertSet {
                id: s.id.value,
                user_id: user.id,
                exercise_id: s.exercise.value,
                variation_id: s.variation.map(|v| v.value),
                reps: s.reps.value,
                weight: s.weight.value,
                time: DateTime::from_timestamp(s.time, 0).expect("validated above"),
                intensity: s.intensity,
                comment: s.comment.value.clone(),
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
