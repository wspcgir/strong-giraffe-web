use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::schema::workout_sets;

#[derive(Queryable, Selectable, Debug)]
#[diesel(table_name = workout_sets)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct WorkoutSet {
    pub id: Uuid,
    pub user_id: Uuid,
    pub exercise_id: Uuid,
    pub variation_id: Option<Uuid>,
    pub reps: i32,
    pub weight: f32,
    pub time: DateTime<Utc>,
    pub intensity: i16,
    pub comment: String,
}

#[derive(Insertable)]
#[diesel(table_name = workout_sets)]
pub struct NewWorkoutSet {
    pub user_id: Uuid,
    pub exercise_id: Uuid,
    pub variation_id: Option<Uuid>,
    pub reps: i32,
    pub weight: f32,
    pub time: DateTime<Utc>,
    pub intensity: i16,
    pub comment: String,
}
