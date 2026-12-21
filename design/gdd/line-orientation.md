# 斜線方向辨識訓練 · Line Orientation Matching

## Summary

Compare one oblique line with two or three candidate lines. Each question has one matching orientation. The session records the first answer and shows accuracy across answered questions.

## Overview

The player looks from the upper reference to the lower row and selects a match by touch, pointer or keyboard. There is no response deadline. The preview demonstrates the selected contrast, angle difference and number of choices before the run. The task requires visual comparison and positional response selection. Screen size, viewing angle, and the input method can affect the session record.

## Detailed Design

| Setting | Values | Default |
| --- | --- | --- |
| Contrast | Light line on dark field or dark line on light field | Dark field |
| Choices | 2 or 3 | 2 |
| Angle difference | 5° through 90°, every 5° | 25° |
| Questions | 10, 20, 30 | 20 |

The time estimate rounds five seconds per planned question up to whole minutes. The difficulty labels change above 15°, 35° and 60°. Settings remain fixed after the session starts. There is no adaptive staircase.

Generate the entire question sequence at start. Sample integer targets from 20° to 70°. Prefer targets at least 8° from the previous target. Wrap orientations modulo 180°. Exclude distractors closer than 12° to a horizontal or vertical axis. Two-choice questions take one eligible signed offset. Three-choice questions use both signed offsets. If they almost coincide, move the second distractor by 12° and validate again. Shuffle candidates with Fisher-Yates. The preview uses a stable example with the answer second.

The number keys select the corresponding visible choice. Left and right arrows choose the outermost candidates in both layouts. Each answer locks input, marks the chosen and correct lines and plays a synthesized cue. Advance after 720 ms for a match or 1,350 ms for a miss. The player can pause between responses and continue the same question. Deliberately ending a partial run includes all answered questions.

Accuracy is the rounded percentage of answered questions whose selected position equals the correct position. The summary distinguishes planned questions, answered questions and correct answers. The four feedback bands begin at 0%, 50%, 75% and 90%. The result includes a correctness ring, an outcome for each question and a chart and table of numeric round data. Positions in the table are numbered from one. A missing value displays as 無 or N/A.

## Edge Cases

After 120 unsuccessful draws preserve the archive's fallback target of 45°. If that target cannot produce the requested set, show the target and one wrapped offset. Label the actual number of candidates and store it per trial. The fallback may repeat a target or include an axis-aligned distractor. Never generate a third identical answer.

Ending before answering returns to settings without a result. Ignore extra answers during feedback. Escape follows the platform pause, confirmation and exit sequence. Leaving fullscreen or hiding the document suspends active play. A failed save keeps the results and Retry available. A Hub launch accepts one result. The standalone launcher resets the private session before replay.

## Dependencies

Use a self-contained React and TypeScript Vite build, jsPsych external lifecycle and a game-owned Tone.js timeout clock. Render the line stimuli locally. The container negotiates keyboard, pointer, touch, fullscreen, audio and settings storage. Confirmed settings and numeric results use the private MessagePort. The Hub handles record storage.

## Acceptance Criteria

- Verify default values, all control stops, stable live preview, reset and restoration of validated settings.
- Verify the Chinese and English spotlight on the actual reference, candidates, progress and stop control. Check skip, completion, Back, final parameter confirmation and Start.
- At 390 × 844 and 820 × 1180, operate both candidate layouts by touch and reach every settings, pause and result control. At desktop size answer with number and arrow keys.
- Verify correct and incorrect feedback, duplicate input rejection, uninterrupted advancement, paused question retention, early completion and a full run.
- Verify the correct/answered denominator, planned count, display mode, angle, early-end flag, chart, table, save failure and successful retry without duplicate records.
- Verify the Hub return action closes the overlay. Standalone return restores settings. Replay preserves parameters. Verify audio, pending input, timers, tour overlays and fullscreen are cleaned up.
