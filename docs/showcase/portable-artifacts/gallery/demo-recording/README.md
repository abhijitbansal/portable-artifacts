# demo-recording

A film made from a screen recording, with a page that compares the two. The recording is not a real screen capture: it was made with
ffmpeg from the frames of the take of the Fernlane fixture site (1280 by 720, 10 s), with a quiet 220 Hz tone so that it has sound.
There is no walk shot here. make-motion reported one creative finding (the title card leaves 36% of its height empty), left as it is.

- `recording.mp4`: the recording. `recording.srt`: four cues, written for this fixture.
- `cuts.json`: two ranges (0.5 to 4.5 s, and 5 to 9.5 s), one zoom on the Team plan, a closing card.
- `film.json`, `video.mp4`, `poster.jpg`: the film `import.mjs` drafted, as rendered (about 22 s, 4.7 MiB). Its clip files
  (`clip-1.mp4`, `clip-2.mp4`) and stills are not committed; the clips are here under `compare.assets/`.
- `compare.json`, `compare.html`, `compare.assets/`: the compare page, with the film and the two ranges as recorded.

## Commands

Run with `SOURCE_DATE_EPOCH=1795996800` set. The recording is made first, from the frames of the take of `demo-walkthrough`
(`take-1/take.json` lists them): an ffmpeg concat of the distinct frames at 30 fps, scaled to 1280 by 720, plus
`-f lavfi -i sine=frequency=220:sample_rate=48000 -af volume=0.03`, encoded H.264 and AAC. Put `recording.mp4`, `recording.srt`
and `cuts.json` in `<rec>`, a folder that git ignores, then:

```
node <skill>/scripts/import.mjs <rec>/cuts.json
node <mm>/scripts/make.mjs <rec>/import-1/film.json --out <rec>/import-1/film.mp4 --json
node <skill>/scripts/import.mjs <rec>/import-1/film.json --compare <rec>/import-1/film.mp4
node <me>/scripts/build.mjs <rec>/import-1/compare.json --out <rec>/site/compare.html
node <skill>/scripts/check.mjs <rec>/site/compare.html --shots <rec>/shots
```

The build writes `compare.assets/` next to `compare.html`: copy both together. The check ran on the copy in this folder. The
recording is made from the take's own frames, so nothing in it is private; a real recording is not masked (see make-demo's
`references/recording.md`).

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
