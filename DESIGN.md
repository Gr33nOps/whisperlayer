# WhisperLayer design

## Idea
A photographic darkroom. The page is the room under a red safelight, work happens on sheets of
silver paper, and pictures sit on black film. Hidden data is the only thing that glows.

That last rule carries the most weight: the signal color marks hidden data and the control that
acts on it. It is not decoration.

## Color
| Token | Hex | Use |
|---|---|---|
| `room` | `#3a0c09` | Page background |
| `room-deep` | `#260705` | Footer, unlit bits |
| `paper` | `#e6e7e4` | Sheets, text on the room |
| `paper-white` | `#f8f8f6` | Form fields |
| `ink` | `#17100e` | Text and main buttons on paper |
| `ink-soft` | `#57504c` | Supporting text on paper |
| `blush` | `#e6bfb4` | Supporting text on the room and on film |
| `film` | `#0f0908` | Behind pictures |
| `signal` | `#f7b02e` | Lit bits, current page, selected layer, focus on dark |
| `stop` | `#a31d0e` | Errors, focus on paper |
| `fixed` | `#0b6141` | Verified and identical |

Measured contrast (WCAG AA needs 4.5:1):

| Pair | Ratio | Pair | Ratio |
|---|---|---|---|
| paper on room | 13.7 | ink on paper | 15.1 |
| blush on room | 10.1 | ink-soft on paper | 6.4 |
| blush on film | 11.7 | ink on signal | 10.0 |
| paper-white on stop | 7.2 | stop on paper | 6.2 |
| paper-white on fixed | 7.1 | fixed on paper | 6.0 |

## Type
Fonts are self-hosted, so opening the site contacts no font service.

- **Sofia Sans Extra Condensed**, 800: headings, navigation, tool names, short recovered messages.
- **Sofia Sans**: everything people read or fill in. Body size is 17px.
- **Sometype Mono**: bits, hashes and file names only. Not a label style.

Sentence case everywhere. No labels above headings.

## Shape and layout
- Sheets and pictures have square corners, like cut paper. Controls have a 3px radius.
- No shadows, glows, blur or gradients. Depth comes from paper lying on a dark room.
- One sheet per task. Do not nest cards inside it.
- A row of exclusive choices is one joined `.switch`, not separate buttons.
- The home photograph runs off the right edge of the page. The film strip scrolls sideways on phones.
- All five destinations stay visible on phones. There is no menu button.

## Pictures are real
Everything on the home page is computed from `public/sample-dusk.jpg` in `src/lib/photoLab.js`. The
phrase is written into bit 0 and read back out of it. Do not replace it with a drawn mockup.

## Motion
- The lens crosses the photograph once on arrival, then follows the pointer.
- Pictures and recovered secrets "develop" when they appear.
- A lamp sweeps the picture while it is being sealed or read.

Nothing else moves by itself. With reduced motion on, all three are still.

## Words
Say picture, secret, password, seal, reveal. Keep LSB, PSNR and entropy for the X-Ray, Integrity and
How it works pages, next to an explanation.
