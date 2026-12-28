# Thulir: phone design system

The plant and its kolam floor stay the heart of the app. The interface around them is flat, quiet and typographic.

## Rules
- **Each person owns a flower colour.** Kavi is hibiscus, Appa is marigold. A play button, recording screen or people tile takes the colour of the person speaking.
- **Voice is drawn as kolam dots.** Audio never appears as a browser player or a bar waveform.
- **The plant speaks in Tiro Tamil,** directly on the wall with no card. The app speaks in Anek Tamil.
- **Leaf green means act.** One filled green button per task; other actions are outlined or on sunk limewash.
- Panels are flat with straight edges. No glass, decorative gradients, pastel pills or shadows.

## Colour
| Role | Hex |
|---|---|
| Limewash surface / sunk / line | #F3F6F0 / #E3EBE3 / #C3D0C6 |
| Ink strong / soft | #10251C / #44584E |
| Leaf (action) | #1F5C3F |
| Hibiscus / marigold | #D4245E / #F6B31B |
| Danger | #B3261E |
| Walls: mint / peach / dusk / night | #AAD1C2 / #E1A26B / #C89A72 / #2B3E82 |

Measured text contrast: lowest pair is white on hibiscus at 4.98:1; the rest are 5.6:1 or higher (WCAG AA needs 4.5:1).

## Type
| Style | Font | Size/line |
|---|---|---|
| display/wordmark | Tiro Tamil | 56/64 |
| voice/lg | Tiro Tamil | 20/30 |
| read/body | Tiro Tamil | 18/29 |
| title/xl, lg, md | Anek Tamil ExtraBold, ExtraBold, Bold | 32/36, 26/30, 20/26 |
| label/lg, md | Anek Tamil SemiBold | 18/24, 16/22 |
| body/lg, md | Anek Tamil Regular | 17/26, 15/22 |
| caption | Anek Tamil Medium | 13/18 |

## In code
Tokens are the variables at the top of `app/globals.css`. `paint()` in `lib/colours.ts` turns a person's flower into a field colour with readable words, and `components/Player.tsx` draws every recording. The window sill and office desk keep a plain card behind the plant's words, because those scenes are too busy to read against.

## UX profile
Warm, human voice. WCAG AA. 48px targets for buttons and icon buttons; underlined text links need 48px hit areas in code. Icons: Phosphor, bold and fill. Buttons name their action.
