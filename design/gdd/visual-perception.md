# 視覺知覺訓練 / Peripheral Target Perception

## Summary

Look at the red dot, observe a brief peripheral target, then pick the matching symbol from two choices. The activity records this session's identifications and stimulus parameters.

## Overview

A vision activity for pointer, touch or keyboard operation in the Hub or standalone launcher. The source is the owner's archived 視覺知覺 web app. It contains a settings card, a light 760 × 640 stimulus field, and a summary of correct answers, errors and accuracy. It has no history list or soundtrack. The training panel uses the repository font stack, dark ink, a red fixation point and locally drawn symbols.

## Detailed Design

- Choose a rotated E, digit (2 through 9), geometric shape (circle, square, triangle, heart, diamond), or vehicle. Vehicles pair car/truck, airplane/helicopter, train/bus and boat/speedboat. Only the first of each pair appears as the target.
- Fixation and target exposures each default to 500 ms and accept 100 through 3000 ms. The 16 px dot disappears when the target appears. Six equally likely locations lie on a hexagon with two horizontal positions. The symbol vanishes before the two response tiles appear. Choices are randomly ordered, fixed at 80 px and have no deadline.
- Select exactly one adaptive dimension. Size starts at 60 px with a 5 px step, minimum 20 and maximum 150. Distance starts at 150 px with a 15 px step, minimum 60 and maximum 320. Selecting another dimension restores its preset. The inactive dimension remains 60 px or 150 px. Three consecutive matches make the target smaller or farther away. Any error resets the streak and makes the next target larger or closer. Clamp after each step.
- The session defaults to 40 questions, configurable from 5 to 200. After an answer, show correct or incorrect for 700 ms. Ending during response or feedback shows the answers recorded so far. In the source, nonvehicle distractors retry a duplicate draw up to ten times. Either tile matches when the final draw is still a duplicate.
- Flow runs from settings to a bilingual spotlight, final settings confirmation, practice, then results. Fullscreen is a preference applied at the final start gesture and can be toggled during response or feedback. The results include counts, rounded accuracy, chart and a paginated trial table. Return follows the launcher source.

## Edge Cases

Keep the target within the visible field on small devices. Apply the same scale to the size and eccentricity when necessary and record both the requested and displayed values. Validate settings before storing or starting. Record an answer once, including when finishing during feedback. An unanswered trial contributes nothing, and zero answers gives 0% as in the archive. Pause on interruption, replay an interrupted exposure, and preserve an already counted answer. Cancel pending timers and audio when leaving. A failed save can be retried without replaying.

## Dependencies

Self-contained React/TypeScript Vite workspace with a private official R2 MessageChannel, jsPsych session lifecycle and local Tone audio module. Device settings and Hub results go through the launcher. No network assets, device capture or game-owned persistent storage. Catalog metadata is in public/game.json. The preview must come from a real gameplay capture.

## Acceptance Criteria

- Settings restore in both launchers, enforce the numeric ranges and reset the four adaptive fields when changing dimension. Revisiting settings preserves the current draft.
- Tour the fixation, peripheral target and two choices in Traditional Chinese and English. Complete or skip the tutorial, review all parameters, then start from the final confirmation.
- Observe the configured exposures and six possible positions. Answer by tapping, clicking, or focusing a choice and activating it. Check both step directions, streak reset, limits, feedback timing and early finish.
- At completion, counts, rounded accuracy, chart and rows match the captured responses, including the size and distance that were shown. Browse 200 rows with the chart and table on the same page.
- Retry a failed Hub save without sending a second result. Use the single source-appropriate return action. Standalone can start again from settings.
- On 390 × 844 and 820 × 1180 viewports, controls and all six target positions remain accessible. Check keyboard focus, simulated touch, fullscreen interruption, pause, resume, cancellation and cleanup in the lobby and standalone launcher.
