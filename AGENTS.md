# lowxp.club website

Canonical guidance for this static HTML/CSS/JavaScript site. `CLAUDE.md` and
`.github/copilot-instructions.md` point here. The site lives in `lowxp/` inside
the larger workspace; this directory is its own Git repo, not a Flutter app.

## Navigation and commands

- [README.md](README.md): current site, local serving and architecture.
- [docs/README.md](docs/README.md): documentation entry point.
- [docs/WORKFLOW.md](docs/WORKFLOW.md): self-contained notes/tracking rules.
- [docs/tracking/INDEX.md](docs/tracking/INDEX.md): `WEB-<TYPE>-<NNNN>` IDs,
  status and reservations; ideas are not approval.
- [Local preview](README.md#local-preview): serve only public site files.
  No package manifest, build step or test runner exists.
- `git diff --check`: whitespace review. Validate affected relative asset
  references; browser/device checks are opt-in, not proof supplied by serving.

## Module map and conventions

`index.html` owns semantic content, metadata, navigation and script loading;
`css/style.css` owns styles; `js/main.js` owns page interactions;
`js/scene.js`, `js/psx.js`, `js/mascot.js` own visual effects and mascot behavior.
`assets/favicon.svg` is the favicon; `CNAME` names the custom domain.

Preserve existing IDs, selectors, theme choices, accessibility attributes,
reduced-motion behavior and fallback content. Keep public claims honest; do not
invent app availability or shipping status. Match the existing vanilla code
style; do not introduce a framework or dependencies without approval.
Do not change the custom domain or claim deployment without verification.

## Working rules

Make focused changes, read relevant code before editing, preserve other edits,
and update docs when current behavior or workflow changes. Keep cleaned context
in `docs/notes/`, decisions in their indexed owning records, and work status
only in the tracker.

When code/design changes alter visual language, foundational theme tokens,
palette or font roles, reusable components, or recurring interaction/motion
patterns documented in `../docs/DESIGN-REFERENCE.md`, update its affected
section and verify source links and values in the same change. Routine
single-screen layout, copy or content changes need no update. Distinguish
implemented facts from ideas; project design docs remain authoritative.
The reference is an optional overview, not a component library, and is
local-only, not version-controlled. If unavailable in a standalone checkout,
record the needed update in the owning work item or completion report for later.

When present, `../AGENTS.md` provides cross-project coordination; this guide
and `docs/WORKFLOW.md` work independently. Raw notes and archives are in the
separate private companion checkout at `docs/notes/private/`. For standalone
sessions or a new device, follow the [private notes setup](README.md#private-notes).
At the start of each substantive work session, check `docs/notes/private/inbox/`
and, until the legacy copy is retired, the website inbox in the private
workspace when available. Use the workspace index to locate the legacy copy;
report any inbox that was not checked. Add new notes only to the companion.
When working from the workspace root, also inspect the lowxp section of
workspace-root `docs/notes/THOUGHTS.md`; it supplements, but does not replace,
this repo's inbox. Standalone checkouts do not need that workspace file.
Recursively discover all `**/*.md` files in each inbox,
not just THOUGHTS.md; do not follow links/symlinks outside either inbox.
Keep private material out of this public repo. Organize unreceipted entries
into existing records or new Proposed tickets only when a non-sensitive
summary is appropriate for publication; additions remain proposed without
changing status, priority or approval. Keep other material private. Preserve
uncertainty; ask only when project or meaning cannot be classified safely.
Never rewrite or delete raw notes:
after saving the destination, append a source-specific link receipt in the
same raw file. Honor existing cross-file THOUGHTS receipts.
Check receipts across both copies and existing records before processing:
a receipt for the same entry in either inbox counts. Process each distinct
entry only once without discarding later additions. No unprocessed entries
means no extra edits. Notes alone never authorize implementation or
priority/approval changes.
Use one writer per shared file and tracker allocator; re-read before changes.
Commit/push/PR only when explicitly asked, and run Git inside this repo.
Keep personal usernames, employer or client names and home-directory paths
out of files; use roles and repo-relative paths or placeholders.

Do not create persistent `handoff.md` files; they duplicate state and go stale.
Before switching agents/sessions, update the owning ticket's status, outcomes,
completed/failing validation and checks not run, remaining work, next concrete
step and references. If interrupted before a full update, append a concise
continuation note to that work item before switching; do not rely on chat
history. Keep durable discoveries in existing docs and archived handoff
originals unchanged as historical provenance.
