# demo-promo-studio

A 16:9 studio promo (1920 by 1080, 11.0 s, 1.8 MiB) of the Fernlane fixture site, drafted by fixed rules from the same take
and `brief` as `demo-walkthrough`. It is live action from the take, not stills: one walk excerpt of the use case `find-pricing`
(a promo holds one use case by default) with a spot on the last step, then the closing card, over the `pulse` bed with a made voice
(`af_heart`), captions and sound cues. The hook rides as a `lower` super on the first step, the written super "Team: $12 a month" stands beside Choose Team, and each sentence is the one in
`brief.lines`. Look `studio`, experimental: make-motion and make-demo say so when they run, and it may change. The render ended
`ok: true` with no findings.

- `film.json`: the draft, unedited. Its `src` is `take-1`, a take folder that is not committed.
- `video.mp4`, `poster.jpg`: the render and one frame of it (the spot on Choose Team, the page around it blurred).

## Commands

Run after the take of `demo-walkthrough` (same `<demo>`, same `demo.json`), with `SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --promo --format 16:9 --out promo-wide.json
node <mm>/scripts/make.mjs <demo>/promo-wide.json --outline --json
node <mm>/scripts/make.mjs <demo>/promo-wide.json --out <demo>/promo-wide.mp4 --json
```

The draft is written to `promo-wide.json`; it is copied here as `film.json`, and the render as `video.mp4`.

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
