# demo-walkthrough-spark

The make-demo walkthrough film in the `spark` look: the same `demo.json` and the same take (`take-1`) as `demo-walkthrough`,
drafted with `--look spark`. 16:9, 22.4 s, 3.5 MiB (3,621,183 bytes). The shots, the words, the voice (`af_heart`), the `drift`
bed, captions and sound cues are the same as in `demo-walkthrough`; only the look differs. make-demo says the look is experimental
(`look "spark" is experimental: pass --look keynote for a listed look`), so it may change. The render ended `ok: true` with one
creative finding (the hero text is 1.7 times the smallest text on the first shot), left as drafted.

- `film.json`: the film as rendered. Its `src` is `take-1`, a take folder that is not committed.
- `video.mp4`, `poster.jpg`: the render and one frame of it (the pointer on Choose Team on the pricing page, drawn with a yellow edge).

## Commands

Run after the take of `demo-walkthrough` (same `<demo>`, same `demo.json`), with `SOURCE_DATE_EPOCH=1795996800` set:

```
node <skill>/scripts/film.mjs <demo>/demo.json --take take-1 --look spark --out spark.json
node <mm>/scripts/make.mjs <demo>/spark.json --outline --json
node <mm>/scripts/make.mjs <demo>/spark.json --out <demo>/spark.mp4 --json
```

The draft is written to `spark.json`; it is copied here as `film.json`, and the render as `video.mp4`.

The notes common to every make-demo output (the fixture product, the placeholders, `SOURCE_DATE_EPOCH`, the fixture server) are in
[`../demo-walkthrough/README.md`](../demo-walkthrough/README.md).
