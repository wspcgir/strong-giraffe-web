// @generated automatically by Diesel CLI.

diesel::table! {
    exercise_variations (id) {
        id -> Uuid,
        user_id -> Uuid,
        exercise_id -> Uuid,
        location_id -> Nullable<Uuid>,
        name -> Text,
        archived_at -> Nullable<Timestamptz>,
    }
}

diesel::table! {
    exercises (id) {
        id -> Uuid,
        user_id -> Uuid,
        muscle_id -> Uuid,
        name -> Text,
        archived_at -> Nullable<Timestamptz>,
    }
}

diesel::table! {
    locations (id) {
        id -> Uuid,
        user_id -> Uuid,
        name -> Text,
        archived_at -> Nullable<Timestamptz>,
    }
}

diesel::table! {
    muscles (id) {
        id -> Uuid,
        user_id -> Uuid,
        name -> Text,
        archived_at -> Nullable<Timestamptz>,
    }
}

diesel::table! {
    sessions (id) {
        id -> Uuid,
        user_id -> Uuid,
        created_at -> Timestamptz,
        expires_at -> Timestamptz,
    }
}

diesel::table! {
    users (id) {
        id -> Uuid,
        email -> Text,
        password_hash -> Text,
        is_admin -> Bool,
        disabled_at -> Nullable<Timestamptz>,
        created_at -> Timestamptz,
        default_location_id -> Nullable<Uuid>,
        use_default_location -> Bool,
    }
}

diesel::table! {
    workout_sets (id) {
        id -> Uuid,
        user_id -> Uuid,
        exercise_id -> Uuid,
        variation_id -> Nullable<Uuid>,
        reps -> Int4,
        weight -> Float4,
        time -> Timestamptz,
        intensity -> Int2,
        comment -> Text,
    }
}

diesel::joinable!(exercise_variations -> exercises (exercise_id));
diesel::joinable!(exercise_variations -> locations (location_id));
diesel::joinable!(exercise_variations -> users (user_id));
diesel::joinable!(exercises -> muscles (muscle_id));
diesel::joinable!(exercises -> users (user_id));
diesel::joinable!(muscles -> users (user_id));
diesel::joinable!(sessions -> users (user_id));
diesel::joinable!(workout_sets -> exercise_variations (variation_id));
diesel::joinable!(workout_sets -> exercises (exercise_id));
diesel::joinable!(workout_sets -> users (user_id));

diesel::allow_tables_to_appear_in_same_query!(
    exercise_variations,
    exercises,
    locations,
    muscles,
    sessions,
    users,
    workout_sets,
);
