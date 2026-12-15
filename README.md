# lowxp.club

Static website for the lowxp indie studio: about/contact sections, social links,
a time-based day/sunset/dusk/night sky with a manual selector, interactive
scene and mascot, and HUD score/XP elements.

## Local preview

From this repo, run `python3 -m http.server 8000` and open
`http://localhost:8000`. There is no package manager, build step or automated
test suite. Preview only when needed; stop the server afterward.

## Layout and docs

`index.html`, `css/style.css`, `js/{main,scene,psx,mascot}.js`,
`assets/favicon.svg`, and `CNAME` make up the site. Google Fonts are loaded
externally. `CNAME` names `lowxp.club`; this is not verification of deployment.

[AGENTS.md](AGENTS.md) is the project guide; [docs](docs/README.md) index the
workflow, processed notes, decisions and `WEB` work tracker. This repo is
independent of its parent workspace and the three Flutter app repos.
