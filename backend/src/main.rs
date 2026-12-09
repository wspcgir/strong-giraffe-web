mod admin;
mod auth;
mod db;
mod error;
mod extractors;
mod models;
mod routes;
mod schema;
mod sessions;
mod state;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};

use db::build_pool;

#[derive(Parser)]
#[command(name = "strong-giraffe-web", about = "Strong Giraffe web backend")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Run the HTTP server.
    Serve,
    /// User administration — see docs/design/0004-user-accounts.md.
    Admin {
        #[command(subcommand)]
        command: AdminCommand,
    },
}

#[derive(Subcommand)]
enum AdminCommand {
    /// Create a new user.
    CreateUser {
        #[arg(long)]
        email: String,
        #[arg(long)]
        password: Option<String>,
    },
    /// List all users.
    ListUsers,
    /// Reset a user's password (also invalidates their sessions).
    ResetPassword {
        #[arg(long)]
        user: String,
        #[arg(long)]
        password: Option<String>,
    },
    /// Disable a user — their data is untouched, they just can't log in.
    DisableUser {
        #[arg(long)]
        user: String,
    },
    /// Re-enable a previously disabled user.
    EnableUser {
        #[arg(long)]
        user: String,
    },
    /// Delete a user — disables instead if they have any logged data.
    DeleteUser {
        #[arg(long)]
        user: String,
        /// Required to actually perform a permanent delete.
        #[arg(long, default_value_t = false)]
        yes: bool,
    },
    /// Grant admin privileges to a user.
    GrantAdmin {
        #[arg(long)]
        user: String,
    },
    /// Revoke admin privileges from a user.
    RevokeAdmin {
        #[arg(long)]
        user: String,
    },
}

fn main() -> Result<()> {
    tracing_subscriber::fmt::init();

    let cli = Cli::parse();
    let database_url = std::env::var("DATABASE_URL").context("DATABASE_URL must be set")?;
    let pool = build_pool(&database_url)?;

    match cli.command {
        Commands::Serve => {
            let rt = tokio::runtime::Runtime::new()?;
            rt.block_on(serve(pool))?;
        }
        Commands::Admin { command } => {
            let mut conn = pool.get().context("failed to get a database connection")?;
            match command {
                AdminCommand::CreateUser { email, password } => {
                    admin::create_user(&mut conn, &email, password)?
                }
                AdminCommand::ListUsers => admin::list_users(&mut conn)?,
                AdminCommand::ResetPassword { user, password } => {
                    admin::reset_password(&mut conn, &user, password)?
                }
                AdminCommand::DisableUser { user } => admin::disable_user(&mut conn, &user)?,
                AdminCommand::EnableUser { user } => admin::enable_user(&mut conn, &user)?,
                AdminCommand::DeleteUser { user, yes } => admin::delete_user(&mut conn, &user, yes)?,
                AdminCommand::GrantAdmin { user } => admin::grant_admin(&mut conn, &user)?,
                AdminCommand::RevokeAdmin { user } => admin::revoke_admin(&mut conn, &user)?,
            }
        }
    }

    Ok(())
}

async fn serve(pool: db::DbPool) -> Result<()> {
    let app = routes::build_router(state::AppState { pool });
    let host = std::env::var("STRONG_GIRAFFE_WEB_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("STRONG_GIRAFFE_WEB_PORT").unwrap_or_else(|_| "3000".to_string());
    let listener = tokio::net::TcpListener::bind(format!("{host}:{port}")).await?;
    tracing::info!("listening on {}", listener.local_addr()?);
    axum::serve(listener, app).await?;
    Ok(())
}
