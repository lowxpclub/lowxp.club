# lowxp.club

Static website for the lowxp indie studio: about/contact sections, social links,
a time-based day/sunset/dusk/night sky with a manual selector, interactive
scene and mascot, and HUD score/XP elements.

The opening uses the Pastel Chalk welcome artwork. First-time visitors enter
the studio site with “Let’s get chalking”; after entry, the browser remembers
the choice and dismisses future openings automatically. Returning visitors
with reduced motion, direct section links and restored history bypass the
opening. The Pastel Chalk artwork follows system appearance independently of
the site's interactive sky selector.

## Local preview

From this repo, run `python3 -m http.server 8000` and open
`http://localhost:8000`. There is no package manager or build step. Run the
splash behavior tests with `node --test tests/splash.test.cjs`. Stop the local
server after previewing.

## Layout and docs

`index.html`, `css/{style,splash}.css`, `js/{main,scene,psx,mascot,splash}.js`,
`assets/`, and `CNAME` make up the site. The splash uses the approved layers
from Pastel Chalk's `assets/welcome/` and its wordmark stroke guides; the web
sky and wordmark are re-encoded for transfer size. Google Fonts are loaded
externally. `CNAME` names `lowxp.club`; this is not verification of deployment.

[AGENTS.md](AGENTS.md) is the project guide; [docs](docs/README.md) index the
workflow, processed notes, decisions and `WEB` work tracker. This repo is
independent of its parent workspace and the three Flutter app repos.
