use chrono::{DateTime, Utc};
use diesel::prelude::*;
use uuid::Uuid;

use crate::schema::muscles;

#[derive(Queryable, Selectable, Debug)]
#[diesel(table_name = muscles)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Muscle {
    pub id: Uuid,
    pub user_id: Uuid,
    pub name: String,
    pub archived_at: Option<DateTime<Utc>>,
}

#[derive(Insertable)]
#[diesel(table_name = muscles)]
pub struct NewMuscle {
    pub user_id: Uuid,
    pub name: String,
}
