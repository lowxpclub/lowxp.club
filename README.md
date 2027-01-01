# lowxp.club

Static website for the lowxp indie studio: about/contact sections, social links,
a time-based day/sunset/dusk/night sky with a manual selector, interactive
scene and mascot, and HUD score/XP elements.

## Local preview

From this repo, copy only the public site files to a temporary directory and
serve that directory. `.gitignore` does not hide private notes from a web
server.

```sh
preview_dir=$(mktemp -d) &&
  cp -R index.html css js assets "$preview_dir/" &&
  python3 -m http.server --bind 127.0.0.1 --directory "$preview_dir" 8000
```

Open `http://127.0.0.1:8000`. Stop the server and remove the temporary copy when
finished. There is no package manager, build step or automated test suite.

## Private notes

Raw notes and historical originals are stored in a separate private repository.
Use the workspace notes index when working in the larger workspace. For
standalone sessions or a new device, authenticate to GitHub with an account
that has access, then clone the companion from the website repository root:

```sh
git clone https://github.com/lowxpclub/lowxp.club-notes.git docs/notes/private
```

If you already cloned the companion at the website's old top-level `notes/`
path, move that checkout to `docs/notes/private/` instead of cloning again.
Verify that `notes/` is the companion and that the destination does not exist
before moving it. This preserves local notes and Git history.

Use `docs/notes/private/inbox/` for new raw input and
`docs/notes/private/archive/` for historical originals. Until the legacy
workspace copy is retired, check both inboxes and deduplicate entries and
receipts as described in the [notes workflow](docs/WORKFLOW.md).
The website ignores `docs/notes/private/`; run notes Git commands in that
checkout. Never force-add it or include it in a preview or deployment.
The website works without the companion; report any inbox that was not checked.

## Layout and docs

`index.html`, `css/style.css`, `js/{main,scene,psx,mascot}.js`,
`assets/favicon.svg`, and `CNAME` make up the site. Google Fonts are loaded
externally. `CNAME` names `lowxp.club`; this is not verification of deployment.

[AGENTS.md](AGENTS.md) is the project guide; [docs](docs/README.md) index the
workflow, processed notes, decisions and `WEB` work tracker. This repo is
independent of its parent workspace and the three Flutter app repos.
