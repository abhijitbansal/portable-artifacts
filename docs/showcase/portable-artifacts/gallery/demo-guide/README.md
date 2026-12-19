# demo-guide

The make-demo guide page for the Fernlane fixture site: the walkthrough film, then for each use case a list of steps and one picture per
step (the step's own settled frame from the take). It is a make-explainer page, one HTML file, rebuilt from the same take with the
22.4 s walkthrough film embedded (`demo-walkthrough/video.mp4`); the film sits beside the page in `index.assets/section-1.mp4`, so
the page plays on its own when this folder is copied anywhere. The pictures are the 1440x810 take's frames, and the embedded film is
in the `studio` look, which is experimental.

- `guide.json`: the make-explainer spec that `guide.mjs` wrote, as written. Its
  `video` and picture paths (`film.mp4`, `take-1/frames/...`) are relative to the demo folder, which is not committed, so the spec
  is a record of the build and does not build from this folder.
- `index.html`, `index.assets/`: the built page and its film.

## Commands

Run after `demo-walkthrough` is rendered (same `<demo>`), which writes its video as `<demo>/walk.mp4` (`guide.json` records the path
you pass, so it names `walk.mp4`; the `guide.json` in this folder names `film.mp4` because that build had the film saved under that name), and
`SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/guide.mjs <demo>/demo.json --take take-1 --video <demo>/walk.mp4
node <me>/scripts/build.mjs <demo>/guide.json --out <demo>/guide-site/index.html
node <skill>/scripts/check.mjs <demo>/guide-site/index.html --shots <demo>/shots
```

The build writes `index.assets/` next to `index.html`: copy both together. The check ran on the copy in this folder and printed
`check: ok (3 viewports)`.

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
