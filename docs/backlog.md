# Backlog

The plan, what's unproven, known weak spots, and what's undecided. Remove an item when it's done, and say how it was settled in the pull request.

## The plan

Agreed with the owner on December 31, 2026, in this order. Steps that are done are gone from the list, and the others keep their numbers.

3. **Lock `main`.** No direct pushes or deletions, the tests must pass, and nothing merges without the owner's OK.
4. **Give it a public address** with GitHub Pages, so that it opens without a Claude account. *The address works: it's in the README.* Bundle the lettering, which is the only thing the page fetches from elsewhere. Then make it installable, and able to work offline.
5. **Make this repo the master copy.** The page on claude.ai then only points to the new address.
6. **Split up `app/index.html`.** Layout, styles and code share one file of about 800 lines. `app/scan.html` has its own copy of the colors and of the code for the mic and the speaker, so let them share that. First write tests for what none of them touches yet: Loudness, Air temperature, Correction, choosing a speaker by hand, Erase, Reset, Copy link, and settings that outlast a reload.

## Not proven yet

What a real phone has shown so far is in [Heard by a real phone](reference.md#heard-by-a-real-phone). These still need a real try, most important first:

1. **The 3D scan, all of it.** Scan a room, tap **Copy a report**, and say how big the room really is. The report holds the whole scan, so the method can be improved on it without scanning again. Open questions: whether the glow shows more than walls, whether real walls face each other well enough for the sizes, and how straight and still people are.
2. **Against a tape measure.** Measure a wall with a tape, point the phone at it, and compare. Tap Stop while it still points there, then Copy a report.
3. **Asking for the mic on claude.ai.** It should ask, reload, and work on the second tap. The tests only pretend to be claude.ai.
4. **Which speaker it picks.** On one phone it's clearly the right one. Is that the one beside the charging port? Turning the phone can swap left and right, and the page should notice and look again.
5. **Quiet on other phones.** One Android phone hears it well. On iPhones, Safari [may filter it out](https://bugs.webkit.org/show_bug.cgi?id=192932) altogether.
6. **The smear near zero.** Whether it goes away after some moving around.
7. **Whether Quiet agrees with Chirp now.** Hold still, switch from one to the other, and copy a report. It marks the switch, and says by how much Quiet was lined up.
8. **Motion with real people.** Somebody walking in, and somebody sitting still.
9. **A phone with Bluetooth, a case, or a call coming in.**

## Known weak spots

1. **It can pick the wrong echo in a messy room.** In Chirp that's 1 of 6 pretend rooms at 10 ft, and 3 of 10 at 20 ft. Quiet gets about half as many wrong. Listening alone may not get much further: see pushing, below.
2. **Motion in Chirp loses people past about 6 feet.** Quiet does better, probably because its chirp is three times as long.
3. **One hiccup in the sound, and Motion learns the room again.** That takes it about three seconds. Phones rarely hiccup, but it shouldn't need to.
4. **Quiet misplaces what moves.** See [Known limits](reference.md#known-limits). The tracker knows the speed, so it could be taken out.
5. **The 3D scan suffers when feet wander.** When somebody drifts by 4 inches each way while turning, it finds 3 of 4 surfaces instead of 19 of 20. Once it knows the box, it could work out from the echoes how they drifted.
6. **The 3D scan only knows boxes.** In a room that's open on one side, it shows a wall that isn't there about 1 time in 4.

## Undecided

These are the owner's to decide, so ask before starting.

- **The rules in `AGENTS.md` and the look in `style-guide.md`.** Claude chose both.
- **Pushing the phone to find the wall ahead.** Slide it a hand's width toward the wall. What's straight ahead comes closer by just that much, things to the side by less, and whoever holds the phone is left behind. That would tell a wall from a corner, the way the 3D scan does, but without turning around.
- **Where the 3D scan could go.** Walking through a room instead of standing in it, with the camera keeping track of where the phone is. Drawing the scan over the camera's picture. Saving a room as a 3D file.
- **Saved readings.** A list of measurements, for a whole room.
- **Real recordings as test cases.** They'd make the tests far better. But this repo is public, and a recording can have voices in it.
