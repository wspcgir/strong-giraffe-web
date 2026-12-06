use axum::{routing::get, Router};
use tower_http::trace::TraceLayer;

use crate::db::DbPool;

/// Login/session routes aren't built yet — this is deliberately just a
/// health check for now. See docs/design/0004-user-accounts.md for what's
/// next (session issuance, auth middleware).
pub fn build_router(pool: DbPool) -> Router {
    Router::new()
        .route("/health", get(health))
        .layer(TraceLayer::new_for_http())
        .with_state(pool)
}

async fn health() -> &'static str {
    "ok"
}
