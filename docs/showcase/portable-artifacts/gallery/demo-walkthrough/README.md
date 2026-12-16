# demo-walkthrough

The make-demo walkthrough film: a 16:9 film of two use cases on the Fernlane fixture site, drafted from one take captured at
1440x810. Look `studio` (the default for a make-demo film): the take's pictures fill the frame with no browser window, the
camera pushes in to each step, and a spot holds the step's target sharp. A made voice (`af_heart`) over the `drift` music bed,
captions on, sound cues on; 22.4 s, 3.2 MiB. The `studio` look is experimental: make-motion and make-demo say so when they run,
and it may change.

The film has no opening cards. The hook rides as a `lower` super on the first step, each use case is named by a `chip` super
("1 of 2 · Find the pricing"), the two figures from the home page ride as `beside` supers on the steps `type-query` and
`submit-query`, and "Team: $12 a month" is a written super on the Team plan step. The last shot is the closing card.

- `demo.json`: the spec. Two use cases, "Find the pricing" and "Search the docs", and a `brief`: the audience (a buyer, on a website,
  who should take "Start free trial"), a length of 25 seconds, two stories each with an evidence page, and `brief.lines`, one spoken
  sentence per step and one written super. The hook is the home page's own headline, the two facts are the home page's own figures
  (each fact carries the `step` it rides on), and the closing card is the page's own trial line. The brand is the name scout read
  (`og:site_name`); scout found no `theme-color`, so the film sets no accent. It sets no `viewport` and no `look`, so the defaults
  apply: a 1440x810 capture and a `studio` film.
- `film.json`: the film as rendered. Its `src` is `take-1`, a take folder that is not committed (a take holds 3x frames).
- `video.mp4`, `poster.jpg`: the render and one frame of it.

The words come from `brief.lines` in `demo.json`; `film.json` was not edited by hand. make-motion ended `ok: true` with one creative
finding (the hero text is 1.4 times the smallest text on the first shot), left as drafted.

The same demo and take are also drafted in three other looks: `demo-walkthrough-midnight`, `demo-walkthrough-terminal` and
`demo-walkthrough-spark`.

## Commands

Run each from `<demo>`, one at a time, with `SOURCE_DATE_EPOCH=1795996800` set. Start the fixture server first (below).

```
node <skill>/scripts/validate.mjs <demo>/demo.json
node <skill>/scripts/scout.mjs <demo>/demo.json
node <skill>/scripts/make.mjs <demo>/demo.json --json --shots <demo>/shots
node <me>/scripts/answers.mjs <demo>/click-plan.json <demo>/plan-answers.json
node <skill>/scripts/take.mjs <demo>/demo.json --answers <demo>/plan-answers.json
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --out walk.json
node <mm>/scripts/doctor.mjs --json --for voiceover
node <mm>/scripts/make.mjs <demo>/walk.json --outline --json
node <mm>/scripts/make.mjs <demo>/walk.json --out <demo>/walk.mp4 --json
```

`plan-answers.json` is written by a script for this fixture: it approves every row of the click plan (a fixture, so the owner of the
repo approved it for the gallery), with `planKey` and `planHash` taken from `click-plan.json`. `answers.mjs` must print `valid`
before `take.mjs` runs. The words are written in `brief.lines` in `demo.json` before `film.mjs` runs; the draft is copied here as
`film.json` and the render as `video.mp4`.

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
