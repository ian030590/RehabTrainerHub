# 字形辨識訓練 / Similar Character Discrimination

## Summary

The player looks at one Chinese character for as long as needed, then identifies it among two similar characters. The exercise records the answer and the time from revealing the choices to selecting one. The player sets the level of stroke highlighting.

## Overview

The official game ID is `glyph-discrimination`. Its trainer and category are both `vision`. Each question has a single black cue on a white field, a Next step button, a pair of choices and optional feedback. A counter below the field shows progress. The Hub and versioned PWA present the same game in Traditional Chinese or English. The characters stay the same in either language.

## Detailed Design

| Setting | Range or choices | Default |
| --- | --- | --- |
| Hint level | 1 red, 2 triple width, 3 double width, 4 plain | 1 |
| Character size | 120 to 400 px, step 10 | 240 px |
| Choice spacing | 24 to 320 px, step 8 | 128 px |
| Questions | 4 to 30, step 1 | 10 |
| Shuffle pairs | On or off | On |
| Show answer feedback | On or off | On |

The bank contains 50 numbered pairs and 84 distinct glyphs. It preserves the archived characters, including 木／术 and 市／巿. With shuffle enabled, sample without replacement from a Fisher–Yates permutation. Otherwise, use the first N bank entries. Draw the target and its left/right position independently with equal probability even in fixed order.

Render each stroke as an SVG path in a 1024 by 1024 view box. Translate vertically by 900 and invert the y axis. The cue always uses plain strokes. In the choices, the one-based hint indices select which paths to color red at level 1 or outline with round joins at widths 92 and 44 at levels 2 and 3. Level 4 treats every stroke equally. Empty hint lists leave all strokes plain. The cue width caps at 60vw. Choice width caps at 50vw minus 2.5rem. The gap caps at 5vw.

There is no timed exposure or answer deadline. Next step reveals the pair and starts the reaction clock. Each question accepts one answer. With feedback on, mark the target and chosen option, show the verdict, and wait for Next question or View results. With feedback off, advance on selection. The settings button allows live display and feedback changes. Restart discards the current answers and applies the new count and order.

Accuracy is 100 times correct answers divided by all answers, rounded to a whole percent. Mean reaction time includes correct and incorrect responses. Display mean and individual times in seconds to two decimals. The chart switches between reaction time and correctness and shares the table’s page. Each table row shows the question number, glyph pair, answer, choice, time and result. The bridge sends numeric code points, pair ID, correctness, reaction seconds and the display settings in effect at the answer.

## Edge Cases

- Changing count or shuffle during play leaves the current question list intact until restart. Closing settings after switching off feedback for an already answered question advances it once.
- A short screen or large glyph setting limits the rendered width. Both choices remain reachable by Tab and touch. The settings body scrolls independently of its actions.
- Explicit pause excludes paused time from an open question. Opening live settings during the choice phase retains the archive’s elapsed-time origin.
- An incomplete or interrupted session does not submit a score. A failed Hub save retains results and permits retry using the original session. The PWA returns to its entry and the Hub returns to the lobby.
- Unknown stored settings keys are ignored. Invalid known values restore defaults. In a results chart an absent value is shown as 無 or N/A, while a measured zero remains zero.

## Dependencies

The local React/Vite workspace owns the stroke data, rules, jsPsych external lifecycle, private MessageChannel bridge, device-settings validation and Tone audio adapter. The archived exercise has no soundtrack. No font download is required.

The outlines come from Make Me a Hanzi and its source fonts Arphic PL KaitiM GB and Arphic PL UKai. The game ships the Arphic Public License, attribution and a dated notice for the 84-glyph subset. [Upstream graphics and sources](https://github.com/skishore/makemeahanzi) · [Graphics license notice](https://github.com/skishore/makemeahanzi/blob/master/COPYING)

## Acceptance Criteria

- Restore valid stored settings and confirm all six settings. On returning from the tutorial, retain the selections. Start only from final confirmation. Settings and tutorial remain windowed.
- In both languages the spotlight identifies the cue, choice and counter. It supports advancing, skipping and returning to settings without recording a trial.
- Complete four questions in fixed order and verify the first four pair IDs. Keep the cue visible until Next step, lock repeated answers, apply live hint changes, and advance correctly with feedback on and off.
- Get three of four correct. Show 75%, 3 / 4, the mean of all four reaction times, a keyboard-readable chart and four detail rows. Preserve the incorrect choice in the table.
- Exercise Hub save failure and retry on the same result, then return to the lobby. In standalone mode complete the same activity and return to its entry.
- Operate settings, tutorial, choices, pause, results and return by keyboard on desktop and by touch in 390 by 844 and 820 by 1180 viewports. Check the largest glyph and gap, focus visibility, scrolling and cleanup on exit.
