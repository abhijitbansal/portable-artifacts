# A film over a recording

The user already has a screen recording and wants a short film of parts of it: a demo, a bug report, a changelog clip. No click plan, scout or take is
needed. `import.mjs` writes a draft film by fixed rules from a recording and a cut list, with no model call, and make-motion is not changed. Offer it
when the user names a recording file. For a site with no recording, use the take and `references/walkthrough.md`.

**Nothing in a recording is masked.** Names, faces, tokens and private pages in the picture or the sound stay in the clips. Ask the user to blur or cut
private parts before import. You may open the recording's frames, the sheets and the rendered film to check the result, but the user's recording stays
out of every file you commit and every prompt you hand to another agent.

## The steps

1. **Find the cuts.** `node <skill-dir>/scripts/import.mjs --scenes <recording>` prints the duration, the size as shown, the codec, whether there is
   sound, and the times where the picture changes (up to 200; a note says when there are more). It writes nothing. It decodes the whole file with a
   fixed threshold, so it is slow on a long recording. The times are suggestions: name the ranges with the user, who knows what matters.
2. **Write `cuts.json`** in a folder of its own, from the user's words. For a zoom box, open a frame and locate the control with make-motion's
   `locate.mjs`, or read it off the frame; the box is in pixels of the picture as shown.
3. **Import.** `node <skill-dir>/scripts/import.mjs <folder>/cuts.json`. It writes a new `import-<n>/` beside the cut list (the clips, the stills, a copy of the checked cut list as `cuts.json`, and `film.json`),
   has make-motion check the film as written (exit 1 naming `film.json` and its first problem when it refuses), and prints the make-motion
   command to run next. Render it as any film, with `make.mjs <folder>/import-<n>/film.json --json`, and read the findings.
4. **Compare**, if the user wants to see the recording against the film.
   `node <skill-dir>/scripts/import.mjs <folder>/import-<n>/film.json --compare <folder>/import-<n>/film.mp4` writes `compare.json` and prints the
   make-explainer command that builds the page. The MP4 must sit inside `import-<n>/`.

Exit 0 written, 1 refused (the lines name the field), 2 usage or make-motion or make-explainer missing. Add `--json` for one JSON line.

## cuts.json

The schema is closed: an unknown field is refused. A number is refused with its field, never clamped.

```json
{
  "recording": "demo-recording.mp4",
  "look": "keynote",
  "format": "16:9",
  "title": "Filter the board by owner",
  "ranges": [
    { "from": 4, "to": 14, "title": "Open the board" },
    { "from": 30, "to": 42.5, "muted": true }
  ],
  "zooms": [{ "at": 9, "box": [640, 120, 320, 80], "hold": 3 }],
  "words": "demo-recording.srt",
  "end": { "say": "Try it on your own board.", "ask": "example.test/board", "mark": "Harbor" }
}
```

| Field | Meaning |
|---|---|
| `recording` | Required. The file, relative to the folder of `cuts.json` or absolute. A regular file with a clip extension (MP4, MOV, M4V, WebM, MKV), at most 4 GiB and 600 s, one video stream and at most one audio stream. A folder, a link to one, a text file or GIF named `.mp4`, a subtitle stream or a second audio track is refused before ffmpeg decodes anything. |
| `ranges` | Required, 1 to 8. `from` and `to` in seconds of the recording, in order, not overlapping, each 1 to 60 s, 180 s in all. `title` (up to 200 characters) adds a title card before the range. `muted` drops the range's sound. |
| `zooms` | 0 to 8. `at` is a time inside a range with at least 1 s to spare on each side, at least 1 s from another zoom. `box` is `[x, y, width, height]` in pixels of the picture as shown (a phone recording turned 90 degrees has its sides swapped). `hold` is 1 to 5 s, 2.5 by default. |
| `words` | A `.srt` or `.vtt` file (at most 1 MiB, 5000 cues). A shot takes as its caption the cue that covers the shot's midpoint. |
| `title`, `end` | The opening statement, and the closing card (`say`, with optional `ask` and `mark`). Both optional. |
| `look`, `format` | The film's look (`keynote` by default) and format. The default format follows the recording: 16:9 for a wide one, 9:16 for a tall one. A format against the recording's shape is refused: make-motion crops the clip to a slice of it. |

## What the film is

- Each range plays at real speed with its own sound, as clip shots of `clip-<k>.mp4` (re-encoded, H.264 at CRF 18, so one more lossy step). The shots
  split at each zoom and at each cue edge, so a caption holds a stretch of its own. A stretch under 1 s joins its neighbour and one over 30 s is split evenly.
- A zoom is a still of the frame at `at`, zoomed on the box, held for `hold` seconds. The picture holds, so **the sound breaks there**, and the clip
  resumes after. Each zoom is noted.
- No voice. The `pulse` bed plays only when no kept range has sound; otherwise the recordings' own sound is the sound.
- A clip bleeds the frame when the recording's shape is within 12% of the film's (cropping up to about 12%, from the bottom first), and is a cut-out
  otherwise: about half the canvas beside its caption on a wide film, most of the frame on a tall one.
- `import-<n>/` holds `clip-<k>.mp4`, `stills/still-<n>.png` and `film.json`. A second import takes `import-<n+1>/` and leaves the first as it was. If
  ffmpeg fails partway, the message names the folder left behind. If git would track the folder (it holds the recording's frames), the import is
  refused: add the line `import-*/` to a `.gitignore`.

## Sound

A range keeps the recording's sound unless it is `muted`. The film has no bed, voice or cues of its own then. Zoom stills are silent, so a range with a
zoom has a gap in its sound. A recording with no sound gets the `pulse` bed.

## The limits

See "Recordings" in `references/limits.md`.
