use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::schema::exercise_variations;

#[derive(Queryable, Selectable, Debug)]
#[diesel(table_name = exercise_variations)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct ExerciseVariation {
    pub id: Uuid,
    pub user_id: Uuid,
    pub exercise_id: Uuid,
    pub location_id: Option<Uuid>,
    pub name: String,
    pub archived_at: Option<DateTime<Utc>>,
}

#[derive(Insertable)]
#[diesel(table_name = exercise_variations)]
pub struct NewExerciseVariation {
    pub user_id: Uuid,
    pub exercise_id: Uuid,
    pub location_id: Option<Uuid>,
    pub name: String,
}
