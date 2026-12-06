use serde::Serialize;

/// Shared response shape for every entity's "archive when something
/// depends on it, confirm when nothing does" delete rule — see
/// docs/specs/0003-functional-requirements.md ("Deletion" under Global
/// patterns). Mirrors the admin CLI's `delete-user` behavior exactly.
#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DeleteStatus {
    Archived,
    ConfirmRequired,
    Deleted,
}

#[derive(Serialize)]
pub struct DeleteResult {
    pub status: DeleteStatus,
    pub message: String,
}

impl DeleteResult {
    pub fn archived(dependents: i64, noun: &str) -> Self {
        Self {
            status: DeleteStatus::Archived,
            message: format!(
                "This {noun} has {dependents} row(s) of data using it, so it was archived \
                 instead of deleted."
            ),
        }
    }

    pub fn confirm_required(noun: &str) -> Self {
        Self {
            status: DeleteStatus::ConfirmRequired,
            message: format!(
                "This {noun} has no data using it and is safe to permanently delete. \
                 Call again with ?confirm=true."
            ),
        }
    }

    pub fn deleted() -> Self {
        Self {
            status: DeleteStatus::Deleted,
            message: "Deleted.".to_string(),
        }
    }
}
