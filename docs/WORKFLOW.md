# Website documentation workflow

This is the self-contained project summary of the workspace conventions.
`AGENTS.md` owns project rules; `docs/README.md` indexes current docs;
`docs/tracking/INDEX.md` alone owns work status and ID reservations.

- IDs: `WEB-<TYPE>-<NNNN>`, e.g. `WEB-FEAT-0001`. Types: FEAT, BUG, UX,
  PERF, EXP, CHORE, DOCS, SPIKE, EPIC. Number sequentially per type, pad to
  at least four digits, never reuse or reclassify an allocated ID.
- One file per story in `tracking/stories/`; completed stories move to
  `tracking/done/` with the same IDs. Add epics/research only when needed.
- Statuses: Proposed, Approved, In progress, Blocked (reason), Done, Dropped.
  Keep source, decisions (who decided), known criteria, questions, remaining
  work, outcomes and verification as useful. Ideas are never approval.
- `decisions/README.md` links the owning decision records; `notes/` holds
  cleaned context and provenance, never session logs or a second backlog.
- For changes to visual language, foundational theme tokens, palette or font
  roles, reusable components, or recurring interaction/motion patterns in
  `../docs/DESIGN-REFERENCE.md` relative to the repo root, update its affected
  section and verify source links and values in the same change. Routine
  single-screen layout, copy and content changes need no update. Separate
  implemented facts from ideas; project design docs remain authoritative.
  The reference is tracked in the private workspace repository, not bundled
  with this project, and optional in standalone checkouts. If unavailable,
  record the needed update in the owning work item or completion report.
- At the start of each substantive work session, read only the matching
  workspace inbox `../notes/inbox/web/` and its receipts if present, even
  when starting in this repo. Without the workspace, check local ignored
  `tmp/notes-inbox/` if present and disclose its lack of backup.
  Recursively discover all `**/*.md` files within the matching inbox, including
  separate/nested notes, not just THOUGHTS.md. Do not follow links/symlinks out.
- Automatically triage unreceipted entries into existing records or new
  Proposed tickets; additions to existing tickets remain proposed, preserving
  their status, priority and approval. Route durable goals/context to existing
  intent or processed notes. Keep uncertainty; ask only when project or meaning
  cannot be classified safely. Notes alone never authorize implementation or
  priority/approval changes.
- Never rewrite or delete raw input. After saving the destination, append a
  link receipt in the same raw file identifying the entry (heading or short
  quote). Honor existing THOUGHTS receipts covering other inbox files.
  Re-read receipts and existing
  records to avoid duplicates, including new text on a processed entry.
  No unprocessed entries means no extra files or edits.
- Archive handoff originals at workspace `../notes/archive/web/` before
  removing them; record original paths and extraction destinations. Historical
  test, deployment and Git claims are not current evidence.
- Do not create persistent `handoff.md` files: they duplicate state and go
  stale. Before switching agents/sessions, update the owning ticket's status,
  outcomes, completed/failing validation and checks not run, remaining work,
  next concrete step and references. If interrupted before a full update,
  append a concise continuation note to that existing work item before
  switching; do not rely on chat history. Durable discoveries go in existing
  notes, research or decisions. Preserve archived handoff originals unchanged.
- One writer owns shared files and ID allocation. Reserve IDs in the tracker
  before parallel work; re-read before edits and preserve others' changes.
  Keep cross-project statuses only in their owning repo and use qualified IDs.
- Keep personal usernames, employer or client names and home-directory or
  worktree paths out of files; use roles and repo-relative paths or
  placeholders such as `<workspace>/<project>`.
- Git commands run inside this repo. Commit/push/PR only when explicitly asked.
  Root notes are local-only, not backed up by this repo.

When present, `../AGENTS.md` and `../docs/CONVENTIONS.md` provide cross-project
context, not a requirement for standalone use. Shared policy edits must update
all five project summaries together; retain project-specific technical rules.
