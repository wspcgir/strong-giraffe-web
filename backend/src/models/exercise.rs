use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::schema::exercises;

#[derive(Queryable, Selectable, Debug)]
#[diesel(table_name = exercises)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Exercise {
    pub id: Uuid,
    pub user_id: Uuid,
    pub muscle_id: Uuid,
    pub name: String,
    pub archived_at: Option<DateTime<Utc>>,
}

#[derive(Insertable)]
#[diesel(table_name = exercises)]
pub struct NewExercise {
    pub user_id: Uuid,
    pub muscle_id: Uuid,
    pub name: String,
}
