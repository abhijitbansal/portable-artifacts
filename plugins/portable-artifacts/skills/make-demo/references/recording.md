# A film over a recording

The user already has a screen recording and wants a short film of parts of it: a demo, a bug report, a changelog clip. No click plan, scout or take is
needed. `import.mjs` writes a draft film by fixed rules from a recording and a cut list, with no model call, and make-motion is not changed. Offer it
when the user names a recording file. For a site with no recording, use the take and `references/walkthrough.md`.

Nothing in a recording is hidden: the clips, the stills and the sound show what was recorded, and the agent looks at them. Blur or cut anything private in your own editor.

Names, faces, tokens and private pages in the picture or the sound stay in the clips. You may open the recording's frames, the sheets and the
rendered film to check the result, but the user's recording stays out of every file you commit.

## After a wall: the user's own browser

Scout and the take run only in this skill's own Chromium. Only a refusal by status (scout exits with `status <code>`, such as
`the start page: status 403`) may lead here; a bot check, a challenge frame or a CAPTCHA is a stop in every browser, and an empty
page is a stop too. Ask once per demo, with the warning: the site refuses automated browsers and may not want this, and outside
the skill's browser there is no click plan and no approval gate. A yes covers this demo only. On no, stop.

On yes, make a recording, then follow the steps below:

1. Use the host's tool for the user's own browser (in Claude Code, Claude in Chrome), in a new tab. A host with no such tool: the
   user records the screen and names the file. Load the site and look at it first: a refusal there too, or a challenge page, is a
   stop.
2. If the page shows the user signed in (a name, an account menu, saved items), ask them to sign out of the site or use another
   browser profile: this path is signed out only. Ask them to turn on Do Not Disturb, since the recorder catches notification
   banners.
3. Before you record, decline non-essential cookies, deny location prompts, and replace any location the site guessed (a ZIP or
   city on the page) with a neutral one the user agrees to. Name it in the report.
4. Record the page area only, never the tab strip, the bookmarks or other windows. On macOS run `screencapture -v -V <seconds>
   -R<x>,<y>,<width>,<height> <file>.mov` in the background, with a 16:9 box in screen points and even sides. To find the box,
   read the browser window's bounds (in points), take one still of that window (`screencapture -x -R<its bounds> <file>.png`)
   and read where the page starts; on a Retina screen the still has two pixels per point. Set `-V` a little past the browsing
   time: the film is cut from it, and an interrupt writes no file. A 4-second test clip first proves the permission and the box.
5. Browse the use cases at a steady pace, with steps that change nothing on the site: links, menus, tabs, previews, scrolling.
   No add to cart, save, favourite, sign-up, form submit or sign-in, and none of the danger words: the user's own cookies are
   live here. The browser tool's own GIF export keeps about one frame per action, too few for a film.
6. `screencapture` writes a variable frame rate. Imported as is, one 28 s range gave a 14.4 s clip; the same range from a constant
   30 fps copy gave 28.0 s. Make it constant before import: `ffmpeg -i <file>.mov -vf fps=30 -c:v libx264 -crf 16 -pix_fmt yuv420p
   -an <file>-cfr.mp4`.
7. The browser tool may draw its own label over the page (such as "Claude is working here"). It stays in the clips: tell the user.

For a `third-party` site, the titles and the closing card are your own words, with no logo, brand or copied text, and the closing
`mark` is `Source: <host>`. Write every title and the closing line as `references/writing.md` says.

## The steps

1. **Find the cuts.** `node <skill-dir>/scripts/import.mjs --scenes <recording>` prints the duration, the size as shown, the codec, whether there is
   sound, and the times where the picture changes (up to 200; a note says when there are more). It writes nothing. It decodes the whole file with a
   fixed threshold, so it is slow on a long recording. The times are suggestions: name the ranges with the user, who knows what matters. A screen
   recording with a variable frame rate (macOS `screencapture`, possibly others) can give clips shorter than their range: make it constant first, as
   step 6 of the section above shows.
2. **Write `cuts.json`** in a folder of its own, from the user's words. For a zoom box, open a frame and locate the control with make-motion's
   `locate.mjs`, or read it off the frame; the box is in pixels of the picture as shown.
3. **Import.** `node <skill-dir>/scripts/import.mjs <folder>/cuts.json [--look <name>]`. `--look` picks the film's look without editing the cut list (the eight looks of the `look` row below; another name exits 2 and the message lists them, and it has no meaning with `--scenes` or `--compare`). It writes a new `import-<n>/` beside the cut list (the clips, the stills, a copy of the checked cut list as `cuts.json`, and `film.json`),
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
| `ranges` | Required, 1 to 8. `from` and `to` in seconds of the recording, in order, not overlapping, each 1 to 60 s, 180 s in all. `title` (up to 200 characters) is a `lower` super on the range's first clip, 0.4 s in, or a title card before the range when it cannot be (see "What the film is"). `muted` drops the range's sound. |
| `zooms` | 0 to 8. `at` is a time inside a range with at least 1 s to spare on each side, at least 1 s from another zoom. `box` is `[x, y, width, height]` in pixels of the picture as shown (a phone recording turned 90 degrees has its sides swapped). `hold` is 1 to 5 s, 2.5 by default. |
| `words` | A `.srt` or `.vtt` file (at most 1 MiB, 5000 cues). A shot takes as its caption the cue that covers the shot's midpoint. |
| `title`, `end` | The film's title (a `chip` super on the first clip, or an opening card when it cannot be), and the closing card (`say`, with optional `ask` and `mark`). Both optional. |
| `look`, `format` | The film's look (`keynote` by default; `keynote`, `desk`, `cosmos`, `ledger`, `poster`, `midnight`, `terminal` or `spark`, and `--look <name>` on the import command wins over this field; the last three are experimental and the import notes it; another name is refused when the cut list is read, before any clip is encoded, and the message lists these eight; with `--look` the list's own `look` is not checked) and format. The default format follows the recording: 16:9 for a wide one, 9:16 for a tall one. A 9:16 recording takes six looks, as a 9:16 promo does (`keynote`, `desk`, `cosmos`, `ledger`, `poster`, `spark`): `midnight` and `terminal` have not been drawn tall, so the import refuses either there (from the list or `--look`), before any clip is encoded, and the message names the six. A format against the recording's shape is refused: make-motion crops the clip to a slice of it. |

## What the film is

- Each range plays at real speed with its own sound, as clip shots of `clip-<k>.mp4` (re-encoded, H.264 at CRF 18, so one more lossy step). The shots
  split at each zoom and at each cue edge, so a caption holds a stretch of its own. A stretch under 1 s joins its neighbour and one over 30 s is split evenly.
- Titles ride on the recording. A range's `title` is a `lower` super and the film's `title` a `chip` super, both on the first clip of the film or range, starting 0.4 s in
  and shown for `max(1.5, characters / 20 + 0.5)` seconds (make-motion never stretches a clip, so the super must end before it does). A title stays a
  card, with a note, when it is over 42 characters, when its clip is too short (the first clip must play longer than 0.4 s plus that time), when a still comes
  before the clip, or when the look takes no supers on a clip (`keynote`, `desk`, `cosmos`, `ledger`, `poster`, `midnight`, `terminal` and `spark` do; `look "<name>" takes no supers: the words stay on cards`).
- A zoom is a still of the frame at `at`, zoomed on the box, held for `hold` seconds. The picture holds, so **the sound breaks there**, and the clip
  resumes after. Each zoom is noted.
- No voice. The `pulse` bed always plays; where a kept range has its own sound, make-motion lowers the bed under that sound (it ducks
  the bed under a clip's sound as it does under a voice), so the recording stays clear.
- A clip bleeds the frame when the recording's shape is within 12% of the film's (cropping up to about 12%, from the bottom first), and is a cut-out
  otherwise: about half the canvas beside its caption on a wide film, most of the frame on a tall one.
- `import-<n>/` holds `clip-<k>.mp4`, `stills/still-<n>.png` and `film.json`. A second import takes `import-<n+1>/` and leaves the first as it was. If
  ffmpeg fails partway, the message names the folder left behind. If git would track the folder (it holds the recording's frames), the import is
  refused: add the line `import-*/` to a `.gitignore`.

## Sound

A range keeps the recording's sound unless it is `muted`. The film always has the `pulse` bed, and no voice or cues of its own. The bed is lowered
while a range's sound plays and is at full level where nothing else sounds: under a muted range, a zoom still, a title card or the close. Zoom stills are
silent, so a range with a zoom has a gap in its sound, which the bed fills. A recording with no sound has the bed alone.

## The limits

See "Recordings" in `references/limits.md`.
