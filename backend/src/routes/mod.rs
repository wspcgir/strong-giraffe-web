mod auth;
mod delete_result;
mod exercises;
mod locations;
mod muscles;

use axum::{routing::get, Router};
use tower_http::trace::TraceLayer;

use crate::state::AppState;

pub fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .nest("/auth", auth::router())
        .nest("/locations", locations::router())
        .nest("/muscles", muscles::router())
        .nest("/exercises", exercises::router())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn health() -> &'static str {
    "ok"
}
