# WHISPERLAYER — DESIGN.md

## Visual World
**Optical Darkroom & Cryptographic Instrument.**  
Color and materiality come from darkroom film stock, photographic silver-halide paper, and warm tungsten safelight optics — avoiding preset SaaS purple gradients, glowing halos, card trios, and decorative glass blur.

## Color System (WCAG AA Verified)
| Token | Hex | Role | Contrast on `#090a0c` |
|---|---|---|---|
| `ground` | `#090a0c` | Primary canvas ground | — |
| `bench` | `#111317` | Instrument surface (1px border elevation) | — |
| `paper` | `#f2f0eb` | Primary ink & tactile primary button fill | `18.1:1` |
| `ash` | `#a3a199` | Secondary reading copy | `7.6:1` |
| `quiet` | `#8b8981` | Technical captions, placeholders, metadata | `5.6:1` |
| `amber.signal` | `#e8a838` | Active Bit-0 highlight, shutter blade, focus ring, caret | `9.8:1` |
| Semantic Verified | `#4ac98b` | AES-256-GCM authentication & SHA-256 `MATCH` | `9.4:1` |
| Semantic Alert | `#e05a52` | Decryption failure, invalid file, capacity overflow | `5.1:1` |

## Typography
- **Display / Headings:** `Space Grotesk` (`text-wrap: balance`, tight tracking capped at `-0.04em`)
- **Body / Controls:** `Plus Jakarta Sans` (`15px` native-spaced navigation, `65–75ch` reading measure)
- **Data / Bits / Hashes:** `IBM Plex Mono` with `font-variant-numeric: tabular-nums`

## Motion Thesis
- **Focal moment:** The interactive `OpticalHeroStage` shutter smoothly clips between the visible carrier and its real-time Bit-0 LSB plane while an optical loupe reads exact pixel bits under the pointer, paired with one-click `Visible / Split / Bit 0` shutter presets.
- **Continuity & Timing:** Faster exit (`130ms`) than arrival (`240ms`) using exponential ease-out `cubic-bezier(0.16, 1, 0.3, 1)`. Navigation and mode switches use shared-element `layoutId` hairlines.
- **Hover Physics:** Hovered buttons keep stationary hitboxes while inner children carry subtle directional translation (never sliding out from under the pointer).
- **Performance & Accessibility:** Cursor backdrop runs on GPU MotionValues + visibility-aware rAF canvas (pauses automatically when hidden or idle). `<MotionConfig reducedMotion="user">` removes spatial travel while preserving clear opacity and state feedback.
