# demo-walkthrough-terminal

The make-demo walkthrough film in the `terminal` look: the same `demo.json` and the same take (`take-1`) as `demo-walkthrough`,
drafted with `--look terminal`. 16:9, 22.4 s, 3.2 MiB (3,393,403 bytes). The shots, the words, the voice (`af_heart`), the `drift`
bed, captions and sound cues are the same as in `demo-walkthrough`; only the look differs. make-demo says the look is experimental
(`look "terminal" is experimental: pass --look keynote for a listed look`), so it may change. The render ended `ok: true` with one
creative finding (the hero text is 1.4 times the smallest text on the first shot), left as drafted.

- `film.json`: the film as rendered. Its `src` is `take-1`, a take folder that is not committed.
- `video.mp4`, `poster.jpg`: the render and one frame of it (the pointer on Choose Team on the pricing page).

## Commands

Run after the take of `demo-walkthrough` (same `<demo>`, same `demo.json`), with `SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --look terminal --out terminal.json
node <mm>/scripts/make.mjs <demo>/terminal.json --outline --json
node <mm>/scripts/make.mjs <demo>/terminal.json --out <demo>/terminal.mp4 --json
```

The draft is written to `terminal.json`; it is copied here as `film.json`, and the render as `video.mp4`.

The notes common to every make-demo output (the fixture product, the placeholders, `SOURCE_DATE_EPOCH`, the fixture server) are in
[`../demo-walkthrough/README.md`](../demo-walkthrough/README.md).
