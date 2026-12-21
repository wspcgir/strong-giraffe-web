mod auth;
mod backup;
mod delete_result;
mod exercise_variations;
mod exercises;
mod locations;
mod muscles;
mod settings;
mod workout_sets;

use axum::{routing::get, Router};
use tower_http::trace::TraceLayer;

use crate::state::AppState;

pub fn build_router(state: AppState) -> Router {
    let api = Router::new()
        .nest("/auth", auth::router())
        .nest("/locations", locations::router())
        .nest("/muscles", muscles::router())
        .nest("/exercises", exercises::router())
        .nest("/exercise_variations", exercise_variations::item_router())
        .nest("/workout_sets", workout_sets::router())
        .nest("/settings", settings::router())
        .nest("/backup", backup::router())
        .nest("/export", backup::export_router());

    Router::new()
        .route("/health", get(health))
        .nest("/api", api)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn health() -> &'static str {
    "ok"
}
