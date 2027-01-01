# Style guide

How Pocket sonar looks and talks, and why. Claude picked this look when it built the page, and the owner hasn't ruled on it. Tests hold it to the sizes under "Reach and reading", and to nothing else yet.

## The idea: a handheld depth sounder

Two flat fields, edge to edge. The top one is the screen: deep water, with echoes that glow. The bottom one is the housing, in the yellow of dive gear, with big dark keys for a thumb.

- **The chart is the picture.** It fills whatever the controls don't need. Nothing decorates it.
- **Orange is the echo being read,** and nothing else: its line, its pointer, its button under the chart. Stop is a darker red, so the two don't mix.
- **Brightness is strength.** Echoes go from water through green to nearly white, one way only, so it also works without seeing color.
- **The screen stays dark in both themes.** In dark mode the housing goes dark, and yellow is left for the keys.

The lettering is Saira, which is squarish like the numbers on gauges. The figures on the depth scale slope, the way nautical charts print depths.

## Names

The colors that the page uses over and over have names in the first block of `app/index.html`.

| Name | Use |
| --- | --- |
| `--deep` | The water: the screen, and the background of the instructions |
| `--foam`, `--mist` | Words on the water: first, and second |
| `--lock` | The echo being read, and the ring around whatever a keyboard is on |
| `--deck`, `--ink`, `--soft` | The housing, and words on it: first, and second |
| `--key`, `--keyink` | Keys, and words on them |
| `--rule` | Thin lines on the housing |

Not everything goes by name yet. The chart can't read the names by itself, so `draw()` and `RAMP` have their colors typed in. Sizes and spaces have no names at all. If a color changes, look for its number in the whole file.

## Reach and reading

- Everything you tap is at least 44 pixels tall, and no words are under 13. `tests/look.mjs` fails if something breaks this.
- Nothing is wider than the screen, down to 320 pixels.
- Nothing is told by color alone: the echo being read is also named, and its distance written out.
- The big number is too quick for a screen reader, so the distance is also said every six seconds.
- With less motion asked for, the demo draws itself once and stands still.

## Words

- Say what it means, and what to do about it. "Can't hear the chirp. Turn media volume up and Bluetooth off."
- Ordinary words, in sentence case. No decibels, no hertz, apart from the one place that explains Quiet.
- Admit gaps: "No clear echo", "Close call", "Noisy here", "still settling".
- Feet and inches to the nearest half inch, or meters to the nearest centimeter. Finer would promise too much.
- Never call a pretend reading anything but that.
