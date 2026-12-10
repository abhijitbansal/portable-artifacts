# Third-party notices

make-motion version 2 ports ten fragment shaders from
[gl-transitions](https://github.com/gl-transitions/gl-transitions), fetched at
`gl-transitions/gl-transitions@e7c6ce2c9173ab57382279b58d056133caed5d1f`. Each
lives in `engine/cuts/shaders/<cut>.mjs`, which keeps the file's own header
comment lines as they were and names on its port line what was changed (the
make-motion GLSL ES 3.00 wrapper, the uniform defaults lifted into `params`,
where the author hashed with `sin()`, the integer hash seeded with the film
seed, and in `page-curl` one local variable renamed). The picture is otherwise
the author's.

A file's header names its licence. The repository's `LICENSE` at that commit
covers the rest:

> Individual transitions in the transitions/ directory may have their own license specified in their file header comments. When no license is specified, the transition is covered by this MIT license.

Every file below names its licence in its header.

`ripple` and `cube` were written in this repository and are not listed.

| Cut | Upstream file | Author | Licence | Commit | SHA-256 of the file as fetched |
|---|---|---|---|---|---|
| `page-curl` | `transitions/InvertedPageCurl.glsl` | `Hewlett-Packard` | `BSD-3-Clause` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `94b329575475cf5761a6b50ce6c74f32959b9915e0fcd0be91b7aacdf3d201f4` |
| `directional-warp` | `transitions/DirectionalWarp.glsl` | `pschroen` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `9b4988a12affa2fc89a7a1d87ad2df8c8bfaf185fc83e958188e5c674dbf03ce` |
| `cross-warp` | `transitions/CrossWarp.glsl` | `Eke Péter <peterekepeter@gmail.com>` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `a3a8a4800489f26f8ff3be6b63ccef2ab53279d97df16d469db3d4f57b7df381` |
| `cross-zoom` | `transitions/CrossZoom.glsl` | `rectalogic` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `5f996ec42dee562d3c106612ed967449966bcb73ae7908ca568c31610b9372d2` |
| `wind` | `transitions/Wind.glsl` | `gre` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `a6af68366cd1feb21da596e6503994da8bb052c616ec73d4346006837494a01f` |
| `window-slices` | `transitions/WindowSlices.glsl` | `gre` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `128052b76eaa2802487cbc8940178daa54c2e91bfd0e157de69f2d6295e51449` |
| `polka-dots` | `transitions/PolkaDotsCurtain.glsl` | `bobylito` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `1a11af446cf3c50bf58d1a2b1547092e386bdcf1b7dff71179661f6a4c71d29a` |
| `glitch-memories` | `transitions/GlitchMemories.glsl` | `Gunnar Roth` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `955735ba181ffbaf22b2c2bb14df5627b341bcec75dfe2be61a7d57a1362a4d9` |
| `pixelize` | `transitions/Pixelize.glsl` | `gre` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `a6a3acd0b7e5926ba192127fc761e744f837820407577d22492f9bdeca058d5b` |
| `water-drop` | `transitions/WaterDrop.glsl` | `Paweł Płóciennik` | `MIT` | `e7c6ce2c9173ab57382279b58d056133caed5d1f` | `f18d0b9346368590533e6551cf1f18f775584934e4af78d4fdcabfb03a1efa08` |

## Sound samples (CC0-1.0)

The `studio` look plays six recordings from
[motion-graphics](https://github.com/Barty-Bart/motion-graphics)
(`Barty-Bart/motion-graphics@3d83d987d658601d8a1269eb691622bdcd427335`,
`skills/sound-effects/sfx/`), all released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). motion-graphics
trimmed them, resampled them to 48 kHz and encoded them as OGG (q4); the Freesound
files are its HQ previews. make-motion decoded each OGG once to 16-bit PCM mono
48 kHz WAV (`whoosh` is stereo upstream and was downmixed) and keeps the full
length. The decoded peaks are not one level (measured: 0.48 of full scale for
`whoosh` up to 1.00 for `chime`, which holds a few full-scale samples), so the
reader levels every recording to the synth voices' peak (`levelled`, samples.mjs).
CC0 needs no notice; the authors are named here anyway.

| File | Cue | Upstream file | Author | Licence | Source | SHA-256 of the upstream OGG | Changes |
|---|---|---|---|---|---|---|---|
| `scripts/v2/sound/samples/click.wav` | `click` | `sfx/click/kenney-interface-click-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/click_001.ogg` | CC0-1.0 | https://kenney.nl/assets/interface-sounds | `2dada4dfa34e6c47a37599f1f94c8f77b6223d34e803ced0ac84e6f25cbf0431` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |
| `scripts/v2/sound/samples/tick.wav` | `tick` | `sfx/tick/fs528561.ogg` | Jummit, "Soft UI Button Click" | CC0-1.0 | https://freesound.org/people/Jummit/sounds/528561/ | `38526c0acaf627d311ab5c043ebb8cfef4b0919d9ea3418b5796108cfc605230` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |
| `scripts/v2/sound/samples/whoosh.wav` | `whoosh` | `sfx/whoosh/fs-683101-quick-woosh.ogg` | florianreichelt | CC0-1.0 | https://freesound.org/people/florianreichelt/sounds/683101/ | `070f08d451b5d60886505b871cda40cd718561d422e8cad560429f135e60248c` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |
| `scripts/v2/sound/samples/swoosh.wav` | `swoosh` | `sfx/whoosh/fs-169867-swoosh.ogg` | Halgrimm | CC0-1.0 | https://freesound.org/people/Halgrimm/sounds/169867/ | `07ccb23fb559531c429aacf113b2e81000c6585a7daf0d61aea596c16cbd59e9` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |
| `scripts/v2/sound/samples/chime.wav` | `chime` | `sfx/ding/kenney-interface-confirmation-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/confirmation_001.ogg` | CC0-1.0 | https://kenney.nl/assets/interface-sounds | `111b82177bc58f2dd7d60625d2686f4d057c18b0dcc09c94514939c46234071e` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |
| `scripts/v2/sound/samples/pop.wav` | `pop` | `sfx/pop/kenney-interface-pluck-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/pluck_001.ogg` | CC0-1.0 | https://kenney.nl/assets/interface-sounds | `b33fe09929922956aae31ec6e191303e09437636e90cb10237090972bafb595f` | trimmed, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono 48 kHz WAV (make-motion) |

## MIT

The nine files marked MIT, under the repository's licence:

```
MIT License

Copyright (c) 2017-present gl-transitions contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## BSD-3-Clause

`page-curl` (`InvertedPageCurl.glsl`), whose header carries this notice; the
module keeps it in its source:

```
Copyright (c) 2010 Hewlett-Packard Development Company, L.P. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
     notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
     copyright notice, this list of conditions and the following disclaimer
     in the documentation and/or other materials provided with the
     distribution.
   * Neither the name of Hewlett-Packard nor the names of its
     contributors may be used to endorse or promote products derived from
     this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Ideas credited, no code ported

The following are ideas, rewritten here in our own words and code. No file, table or paragraph from these projects is in this repository.

- **HyperFrames** (HeyGen, Apache-2.0): planning a film around one thing and three storylines; review notes ranked P0 to P2 with no score; the pictures-alone question; a render that stalls names the capture stage it stalled in and shows the console tail (W1); a transition between two shots that both move, the outgoing one included (W2); sound placed apart from the picture, so narration can start before a cut or run past it (W2); an iris that opens from the thing that was clicked (W2); a colour flood between two shots (W2); a hero that fills the frame, read as a measure of empty space and scale (W2); the two-pass numbered-grid picker for a region, and findings that carry their fix value (W3); film-level overlays drawn apart from the shots, so no cut moves them (W4); rotating takes of a repeated sound (W4); a board of stills to approve before any voice is made (W5); a preview that keeps its playhead through a reload (W5); a comparison sheet of one frame across looks, marking what was measured apart from what was guessed, and per-glyph and per-line text entrances (P15) (W6).
- **Rune** (MIT): converting the picture to BT.709 and tagging the stream in the encode (W1); time references by name (W3); reading a move as bounce and visible length (W6).
- **motionmaxxing** (github.com/Tejashmakwana/motionmaxxing, Apache-2.0): a tell stated with the case where it is right; a cue pass over the script; a standing list of what a review cannot see; decoding the finished file to check its picture (W1).
- **video-shotcraft** (github.com/Vincentwei1021/video-shotcraft, Apache-2.0): "cannot verify" in place of a guessed baseline; made-up data before a page is captured (W1); a rules page that states each threshold's evidence and asks one question per creative rule (W3).
- **Reelfactory** (reelfactory.dev; a closed product, ideas from its public guides only): the shape of a short's opening and the honest-hook checks (W1).
