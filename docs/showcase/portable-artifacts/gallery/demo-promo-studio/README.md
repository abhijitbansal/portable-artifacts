# demo-promo-studio

A 16:9 studio promo (1920 by 1080, about 21.4 s, 3.0 MiB) of the Fernlane fixture site, drafted by fixed rules from the same take
as `demo-walkthrough`. It is live action from the take, not stills: the hook, a walk excerpt of each use case (at most two steps,
with a spot on the last step that points or types), a chapter card between them, and the closing card, over the `pulse` bed with a
made voice (`af_heart`), captions and sound cues. The opening's facts are left out (a promo keeps the hook only), and the search
excerpt keeps one step: Enter shows the same picture as typing, and the wait has no box. Look `studio`, experimental: make-motion
and make-demo say so when they run, and it may change. make-motion reported two creative findings (empty space above the hook and
the chapter card), left as drafted.

- `film.json`: the draft, with three lines of words rewritten by hand for the ear. Its `src` is `take-1`, a take folder that is
  not committed.
- `video.mp4`, `poster.jpg`: the render and one frame of it (the spot on Choose Team).

The length is a target (15 to 25 s), not checked by the code: this one measured 21.4 s (643 frames at 30 fps).

## Commands

Run after the take of `demo-walkthrough` (same `<demo>`, same `demo.json`), with `SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --promo --format 16:9 --out <demo>/promo-studio.json
node <mm>/scripts/make.mjs <demo>/promo-studio.json --outline --json
node <mm>/scripts/make.mjs <demo>/promo-studio.json --out <demo>/promo-studio.mp4 --json
```

The draft is written to `promo-studio.json`; it is copied here as `film.json`, and the render as `video.mp4`. Edit the words
before the last two commands.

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
