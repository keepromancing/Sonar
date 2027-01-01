# Backlog

The plan, what's unproven, known weak spots, and what's undecided. Remove an item when it's done, and say how it was settled in the pull request.

## The plan

Agreed with the owner on December 31, 2026, in this order:

1. **Move it here as it is.** The app unchanged, its tests, and these documents. *This is done once the first pull request is merged.*
2. **Make the tests pass or fail by themselves,** and have GitHub run them on every change.
3. **Lock `main`.** No direct pushes or deletions, the tests must pass, and nothing merges without the owner's OK.
4. **Give it a public address** with GitHub Pages, so that it opens without a Claude account. Bundle the lettering, which is the only thing the page fetches from elsewhere. Then make it installable, and able to work offline.
5. **Make this repo the master copy.** The page on claude.ai then only points to the new address.
6. **Split up `app/index.html`.** Layout, styles and code share one file of about 800 lines. Wait until the tests guard it.

## Not proven yet

Everything works in simulation. These need a real try, most important first:

1. **A real phone.** Measure a wall with a tape, point the phone at it, and compare. Then tap Copy a report.
2. **Asking for the mic on claude.ai.** It should ask, reload, and work on the second tap. The tests only pretend to be claude.ai.
3. **Which speaker it picks.** Tuning, Speaker should say which one. It should be the one beside the charging port. Turning the phone can swap left and right, and the page should notice and look again.
4. **Quiet.** Small speakers and mics get weak that high up. On iPhones, Safari [may filter it out](https://bugs.webkit.org/show_bug.cgi?id=192932) altogether.
5. **The smear near zero.** Whether a real phone's ring looks anything like the pretend one, and whether it goes away after some moving around.
6. **Motion with real people.** Somebody walking in, and somebody sitting still.
7. **A phone with Bluetooth, a case, or a call coming in.**

## Known weak spots

1. **Under a foot it can misread,** by 2 to 4 inches on two of four pretend phones. Very close echoes are marked down because the phone's ring is there, even after the ring has been learned and taken out. Marking them down less from then on is the first thing to try: `ring` in `Tracker.update()`.
2. **Motion in Chirp loses people past about 6 feet.** Quiet does better, probably because its chirp is three times as long.
3. **Chirp picks the wrong echo in 3 of 200 pretend rooms.** `node tests/logic/rooms.mjs 200 -v` names them.
4. **Quiet misplaces what moves.** See [Known limits](reference.md#known-limits). The tracker knows the speed, so it could be taken out.

## Undecided

These are the owner's to decide, so ask before starting.

- **The rules in `AGENTS.md` and the look in `style-guide.md`.** Claude chose both.
- **Saved readings.** A list of measurements, for a whole room.
- **Real recordings as test cases.** They'd make the tests far better. But this repo is public, and a recording can have voices in it.
