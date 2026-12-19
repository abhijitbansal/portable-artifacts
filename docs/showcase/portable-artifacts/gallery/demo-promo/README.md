# demo-promo

A 9:16 promo (1080 by 1920, 12.1 s, 3.1 MiB) of the Fernlane fixture site, drafted by fixed rules from the take of
`demo-walkthrough` and its `brief` in `demo.json`. Look `keynote`. It shows stills of the take, not live action: two zoomed
screen shots, a recap board and the closing card, over the `pulse` bed. Each screen shot speaks its sentence from `brief.lines`
(a made voice, `af_heart`) and carries a `lower` super: the hook on the first, "Team: $12 a month" on the second. A promo holds one
use case by default, so this one holds `find-pricing`. There is no walk shot in it. The render ended `ok: true` with no findings.
`film.json` is the draft, unedited; its `src` is `take-1`, a take folder that is not committed.

make-demo printed a note on the length: `target teaser 20 to 30 s; drafted about 15 s … — under`. The render measured 12.1 s.

- `film.json`, `video.mp4`, `poster.jpg` (the recap board, the home page above the pricing page).

## Commands

Run after the take of `demo-walkthrough` (same `<demo>`, same `demo.json`), with `SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --promo --format 9:16 --out promo-vert.json
node <mm>/scripts/make.mjs <demo>/promo-vert.json --outline --json
node <mm>/scripts/make.mjs <demo>/promo-vert.json --out <demo>/promo-vert.mp4 --json
```

The draft is written to `promo-vert.json`; it is copied here as `film.json`, and the render as `video.mp4`.

## Notes common to every make-demo output

- The material is the invented product "Fernlane", a small fixture site that ships with make-demo
  (`<repo>/plugins/portable-artifacts/skills/make-demo/test/fixtures/sites/showcase/`). Nothing here was made from a real product, and no
  page was signed in.
- `<repo>` is your checkout of portable-artifacts. `<skill>` is `<repo>/plugins/portable-artifacts/skills/make-demo`, `<mm>` is
  `<repo>/plugins/portable-artifacts/skills/make-motion` and `<me>` is `<repo>/plugins/portable-artifacts/skills/make-explainer`.
  `<demo>` is a work folder that git ignores (a take refuses a folder git would track).
- Every build and render ran with `SOURCE_DATE_EPOCH=1795996800`, so the stamped date is stable. Set it in the environment of each command.
- The fixture server picks a random free port each time it starts. `demo.json` holds the address of the run that made this output
  (`http://127.0.0.1:<port>`): a rerun starts the server again and must put the new address in `source.url`, `origins` and every
  fact's `from`. The server is a small script:

```js
import { startSites } from '<repo>/plugins/portable-artifacts/skills/make-demo/test/fixtures/sites/server.mjs';
const sites = await startSites();
console.log(sites.origin);
setInterval(() => {}, 1 << 30);
```

  Run it with `node <that script>` in the background, and stop it when the take is done.
