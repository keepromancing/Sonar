# Style guide

How Pocket sonar looks and talks, and why. Claude picked this look when it built the page, and the owner hasn't ruled on it. Tests hold it to the sizes under "Reach and reading", and to nothing else yet.

## The idea: a handheld depth sounder

Two flat fields, edge to edge. The top one is the screen: deep water, with echoes that glow. The bottom one is the housing, in the yellow of dive gear, with big dark keys for a thumb.

- **The chart is the picture.** It fills whatever the controls don't need. Nothing decorates it.
- **Orange is the echo being read,** and nothing else: its line, its pointer, its button under the chart. Stop is a darker red, so the two don't mix.
- **Brightness is strength.** Echoes go from water through green to nearly white, one way only, so it also works without seeing color.
- **The screen stays dark in both themes.** In dark mode the housing goes dark, and yellow is left for the keys.

The 3D scan is the same device with a different picture. The room glows in the colors of the echoes, its walls are thin lines, and a wall it isn't quite sure of is dashed. Whoever holds the phone is yellow, and the dots they still have to point at are pale. Orange is again the echo being read: the loudest one of the latest ping. While somebody scans, the whole screen is upside down, because the charging port has to point away from them. That also tells them to turn the phone around.

The lettering is Saira, which is squarish like the numbers on gauges. The figures on the depth scale slope, the way nautical charts print depths.

## Names

The colors that the pages use over and over have names in the first block of `app/index.html`, and the same ones in `app/scan.html`. Change both.

| Name | Use |
| --- | --- |
| `--deep` | The water: the screen, and the background of the instructions |
| `--foam`, `--mist` | Words on the water: first, and second |
| `--lock` | The echo being read, and the ring around whatever a keyboard is on |
| `--deck`, `--ink`, `--soft` | The housing, and words on it: first, and second |
| `--key`, `--keyink` | Keys, and words on them |
| `--rule` | Thin lines on the housing |

Not everything goes by name yet. The chart can't read the names by itself, so `draw()` and `RAMP` have their colors typed in, on both pages. Sizes and spaces have no names at all. If a color changes, look for its number in the whole file.

## Reach and reading

- Everything you tap is at least 44 pixels tall, and no words are under 13. `tests/look.mjs` fails if something breaks this.
- Nothing is wider than the screen, down to 320 pixels.
- Nothing is told by color alone: the echo being read is also named, and its distance written out.
- The big number is too quick for a screen reader, so the distance is also said every six seconds.
- With less motion asked for, the demo draws itself once and stands still. So does a scanned room, until somebody drags it.
- A scanned room can be turned with the arrow keys too, and its size is said out loud.

## Words

- Say what it means, and what to do about it. "Can't hear the chirp. Turn media volume up and Bluetooth off."
- Ordinary words, in sentence case. No decibels, no hertz, apart from the one place that explains Quiet.
- Admit gaps: "No clear echo", "Close call", "Noisy here", "still settling", "No clear answer from one wall". In the 3D scan, ~ in front of a length means it could be well off, and ? that there's none.
- Feet and inches to the nearest half inch, or meters to the nearest centimeter. Finer would promise too much.
- Never call a pretend reading anything but that.
