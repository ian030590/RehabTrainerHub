# UI and UX decision ledger

Inventory through `7d98a009` covers 612 reachable commits. 375 are cited as decision sources and 237 appear in the review appendix. The ledger has 938 product decisions, with 763 active (760 automated, 3 manual) and 175 superseded. UX-000 is the maintenance guard.

Dates are Git author dates. Sources include the implementation and later tests that codified it. For a retired portal, a replacement commit can identify the removal of its entire screen rather than a one-for-one restyling. CSS values document an observable choice in that revision; a change of implementation alone does not establish a separate owner instruction. A named game case may belong to a parameterized suite.

Any commit changing `apps/rehabtrainerhub/app/globals.css` or `DESIGN.md` must update `docs/uiux-decisions.md` in the same commit. Run the ledger guard with `node --test scripts/check-uiux-ledger.test.mjs`.

## Activity sources and lobby history

The 2026-12-23 decisions extend the shared cards, native disclosures, filter sheet and activity order in the cited revisions.

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-869 | Activity cards | Name the published template in one text button on official cards in the lobby and Progress. The 2026-12-24 update moved the background label to the explanation and removed brackets from every name. | d6aa8d84 2026-12-04 | active | `scripts/check-activity-sources.test.mjs` UX-869 official cards name only the template in one quiet line and exclude same-slug submissions |
| UX-870 | Activity explanation | Keep limits and scope visible before any section is opened, and let readers expand the numbered steps and studies separately. Use equal styling for all studies. | f30f90f8 2026-12-03 | active | `scripts/check-activity-sources.test.mjs` UX-870 the explanation keeps scope visible through loading and retry, then shows limits before studies |
| UX-871 | Activity explanation | Present the sheet as a modal on desktop while keeping the desktop filter sidebar inline. | f8a93b7d 2026-10-12 | active | `scripts/check-activity-sources.test.mjs` UX-871 desktop sheets opt into modal opening while filters remain inline |
| UX-872 | Lobby filters | Offer a removable filter for activities that require neither a camera nor a microphone. | 7ef7d556 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` UX-872 the device filter accepts optional cameras and can be removed or cleared |
| UX-873 | Lobby history | Show the last practice date directly below the name of played activities in the ordered catalog. Name the last six days in words and use the full date for older ones. | 7d98a009 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` UX-873 only previously played lobby cards show the localized date |
| UX-874 | Activity cards | Place Share after Start and the source button after both, in reading and Tab order, and the internet label last in the tag row. | d6aa8d84 2026-12-04, d4dbd9a9 2026-12-21, 9596b3b5 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-874 cards put the source after the actions and the internet label in the tag row |
| UX-875 | Lobby cards | Let card tags wrap at every width. On phones, use title size for the results heading and tighter card spacing so the first Start button is reached sooner. | 7d98a009 2026-12-03 | active | `scripts/check-hub-spacing.test.mjs` UX-875 phone cards and the results heading use less height, and card tags can wrap |
| UX-876 | Lobby filters | Name the phone and tablet filter button, its panel and the site tour step 選活動類別 / Choose a type. | 7ef7d556 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` UX-876 the filter button and its panel share a name that says what it does |
| UX-877 | Lobby filters | Put the no camera or microphone option before the activity categories at every width. | 7ef7d556 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` UX-877 the device option comes before the activity categories |
| UX-878 | Lobby cards | Load the first card preview eagerly with high priority and keep the others lazy. | 7d98a009 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` UX-878 only the first card preview loads eagerly with high priority |
| UX-879 | Typography | Load the Noto Sans TC web font from 1024px. Phones and tablets use their system Chinese font. | e9fbe33d 2026-08-05 | active | `scripts/check-hub-presentation.test.mjs` UX-879 phones and tablets use system Chinese fonts while desktops load the web font |
| UX-880 | Lobby filters | Hide purposes the whole catalog lacks and show a category with one purpose as a single row. A search never hides a listed purpose. | 7ef7d556 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` UX-880 a category with one purpose in the catalog is a single row that still filters and clears |
| UX-881 | Lobby filters | Open the phone and tablet filter sheet at full height. Other sheets still open at half height. | f8a93b7d 2026-10-12 | active | `scripts/check-activity-sources.test.mjs` UX-881 the filter sheet opens at full height while other sheets open at half height |
| UX-882 | Activity explanation | Say how the activity works first, then offer one Start button with its camera or microphone need. Start closes the window and uses the card's own Start. The row stays at the top of a full-height or desktop window while reading, but not in windows 480px high or less. | e9e126a2 2026-12-23 | active | `scripts/check-activity-sources.test.mjs` UX-882 the explanation says how the activity works, then offers one Start that uses the card after closing |
| UX-883 | Lobby history | Say below the results heading that practised activities come first and whether the order uses this browser or the account. | 7d98a009 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` UX-883 the lobby says why practised activities come first and names recent days |
| UX-884 | Lobby history | Let guests clear the list in this browser from the lobby after a question that starts on Cancel. Clear only that list, and update other tabs. | 7d98a009 2026-12-03 | active | `scripts/check-lobby-recommendations.test.mjs` UX-884 clearing guest history removes only that list, and asks first |
| UX-885 | Lobby cards | From two columns, share the height of each line across a row of cards so the Start buttons line up however far a label wraps. | e9e126a2 2026-12-23 | active | `scripts/check-hub-spacing.test.mjs` UX-885 cards in one row share their row heights so the Start buttons line up |
| UX-886 | Lobby filters | Tint the whole category block, including the row with its name. | e9e126a2 2026-12-23 | active | `scripts/check-hub-spacing.test.mjs` UX-886 the category tint covers the whole row, including the category name |
| UX-887 | Guest progress | Show guests the day streak, session count and daily tasks from the list in this browser, counted by the server's rules. Leave out recent activities and achievements. A full list of 200 shows a plus sign, and an unreadable list is not shown as zero. | 7d98a009 2026-12-03 | active | `scripts/check-progress-feedback.test.mjs` UX-887 guests see the totals of this browser and nothing that belongs to an account |
| UX-888 | Progress states | Keep guest, loading, failed and empty apart. Show no numbers while the session is unknown, and offer a retry when it or the account data cannot be read. | 7d98a009 2026-12-03 | active | `scripts/check-progress-feedback.test.mjs` UX-888 Progress never shows guest totals while the session is unknown, and offers a retry when it cannot be read |
| UX-889 | Game window | Tell guests that a session is listed only in this browser, only after it is saved. Members and settings capture never see it. | 7d98a009 2026-12-03 | active | `scripts/check-r2-leave-guard.test.mjs` UX-889 the container tells only guests where a session is kept, and only after it is saved |
| UX-890 | Game window | Before the first practice in a browser, say below the game what it will keep. Hide the line during play, and offer clearing beside the result line. | 7d98a009 2026-12-03 | active | `scripts/check-r2-leave-guard.test.mjs` UX-890 the guest notice warns before the first practice, hides during play and offers clearing afterwards |
| UX-891 | Privacy text | Say in the lobby, about and privacy texts that Progress uses the list in this browser for guests, and that signing in moves no old records. | 7d98a009 2026-12-03 | active | `scripts/check-raw-data-ui.test.mjs` UX-891 privacy, guide and about texts say where guest records are kept and that signing in moves nothing |
| UX-892 | Shared frame | Let the header links, the footer statement and the footer links wrap when text is enlarged to 200%, so nothing runs off the page. | 7d98a009 2026-12-03 | active | `scripts/check-hub-spacing.test.mjs` UX-892 the header and footer wrap instead of overflowing when text is enlarged |
| UX-893 | Shared controls | Make buttons shared by the Hub pages at least 44px high. In windows 480px high or less, the guest line under a game has no padding above or below, so the result keeps more height. | 7d98a009 2026-12-03 | active | `scripts/check-hub-spacing.test.mjs` UX-893 shared buttons are 44px high, and the guest line takes no extra height in a short window |
| UX-894 | Activity cards and explanation | Few people open the source, so the card line is the smallest, lightest text on the card, with no brackets. In the explanation, step down from the title to the lead text, Start, section headings and body text. Citations come last. Keep the title and close button in view, and use one full divider between what to do and the background. | 7d98a009 2026-12-03 | active | `scripts/check-hub-spacing.test.mjs` UX-894 the source line and its window step down from title to citation |
| UX-895 | Lobby cards | In dark mode, lay a warm tint over activity previews so white backgrounds do not glare. Keep the full 16:9 picture, and leave light mode unchanged. | 7d98a009 2026-12-03 | active | `scripts/check-hub-spacing.test.mjs` UX-895 dark mode covers bright previews with a warm tint and changes nothing else about them |
| UX-896 | Practice record | Share a plain text of the record the page shows: what it covers, dates, days, sessions, and each activity with its count and last date, latest first. Leave out scores, account details and activity IDs. | 7d98a009 2026-12-03 | active | `scripts/check-practice-record.test.mjs` UX-896 the shared text is the record the page shows, in both languages |
| UX-897 | Practice calendar | Make a weekly calendar event at the local time, 30 minutes long, with a link to the lobby and a neutral title. | 7d98a009 2026-12-03 | active | `scripts/check-practice-calendar.test.mjs` UX-897 the calendar file repeats every week on the chosen days at the local time |
| UX-898 | Progress states | Offer sharing only when there are records, and the calendar also without records. Show neither while loading or after a failure. Close both windows when the account changes. | 7d98a009 2026-12-03 | active | `scripts/check-progress-feedback.test.mjs` UX-898 Progress offers sharing and a calendar time only in the states that can use them |
| UX-899 | Practice calendar | Choose no day or time in advance, because a default can read as advice. Name each missing choice next to its field. | 7d98a009 2026-12-03 | active | `scripts/check-progress-feedback.test.mjs` UX-899 the calendar form starts empty, names what is missing and then makes a new file |
| UX-900 | Lobby heading | From 1024px, keep Site Tour beside the safety note and let the note wrap by itself, so the description stays near the title. In English the right column may be 832px wide. | 7d98a009 2026-12-03 | superseded by UX-917 at 963668a3 |  |
| UX-901 | Progress layout | Show guests the totals under the browser heading before any explanation. Under the totals, lead with one primary button back to the activities, for guests and members, and hide that row while loading or after a failure. Daily tasks follow that row, then the storage facts, sign-in and clearing. Keep the storage facts short, with the account fact beside the sign-in button. | 4f990671 2026-12-24 | active | `scripts/check-progress-feedback.test.mjs` UX-901 guests read the totals, the next step and the daily tasks before the explanation |
| UX-902 | Education page | Name the page as the navigation does and put the education blog first, as the primary button with its new-tab note. Keep the other sections and their text (approved by the owner on 2026-12-24). | a2ccbc01 2026-12-24 | active | `scripts/check-uiux-decisions.test.mjs` UX-902 the Education page opens with the blog as its primary button, under the navigation name |
| UX-903 | Activity addresses | Address an activity as /train/?activity=name. Five activities use a descriptive name, the others their code. Old ?module= links keep working and move to the new address without a history entry. Submissions cannot take those names (approved by the owner on 2026-12-24). | a2ccbc01 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-903 five activities have descriptive public names that collide with no game code |
| UX-904 | Explanation window | In the Start row, offer a secondary button that shares the activity name and its public address, or copies them. Stay silent on cancel, and show the address when it fails (approved by the owner on 2026-12-24). | a2ccbc01 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-904 the explanation window shares only the activity name and its public address |
| UX-905 | Activity cards | Offer one Share on every official card, at the end of the action row, with text, an icon and the activity name in its accessible name. Submitted games have no public address to share. | 9596b3b5 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-905 official cards offer one Share at the end of the actions, and submissions do not |
| UX-906 | Shared addresses | Add openExternalBrowser=1 to every address the Hub offers for sharing, so LINE opens it in the phone browser. | 9596b3b5 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-906 shared addresses ask LINE to open them in the phone browser |
| UX-907 | Shared addresses | Remove openExternalBrowser from the address bar after loading, without a new history entry. | 9596b3b5 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-907 the LINE parameter leaves the address bar without a new history entry |
| UX-908 | LINE browser | Before an activity that needs the camera or microphone, say that the browser inside LINE cannot use the camera (may not, for the untested microphone), with a primary link to the same activity in the phone browser, a way to stay and what to do when the link does nothing. On phones the sheet is as tall as its text. Leave other activities alone and promise nothing about other browsers. | 9596b3b5 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-908 LINE is told before an activity that needs the camera or microphone, and no other activity changes |
| UX-910 | Game panels | In drawing-defense, memory-match, ufov, attention-network-task, attentional-blink, continuous-performance, digit-span, divided-attention, flanker, hex-schulte, letter-memory, n-back, number-letter, plus-minus, sart, schulte-grid, time-perception, antisaccade, card-sorting, go-nogo, keep-track, pattern-memory, reaction-time, simon-says, simon-task, spatial-span, stop-signal, stroop, tower-of-london, whack-a-mole, connect4, dots-and-boxes, hex, tic-tac-toe, lights-out, maze, minesweeper, sliding-puzzle, sudoku, complex-search, conjunction-search, popout-search, brake-reaction, every-ball-response, exploratory-saccade, gabor-patching, hart-chart, moving-card, reading-training, asteroid-shield, driving-rehab, gesture-battler, motor-cortex-rehab, oculomotor-training, seagull-flight, tongue-catch, digit-search, glyph-discrimination, line-orientation and visual-perception, the settings, tutorial, confirmation, pause, exit question and results panels, and the cards shown between rounds or parts, use the Hub's warm low-glare colors and have a dark version. The play screen keeps its colors. Updated by UX-934. | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-910 the panels use a warm low-glare palette with a readable dark mode |
| UX-911 | Activity names | Call drawing-defense 畫圖守城 and memory-match 翻牌配對 (approved by the owner on 2026-12-24). | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-911 the two activities carry their descriptive Chinese names everywhere players see them |
| UX-912 | Game tutorial | In windows 480px high or less and at least 640px wide, widen the ufov instruction panel so it fits beside the answers without covering them. | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-912 a short window gets a wider instruction panel so it clears the ufov answers |
| UX-913 | Explanation window | Put Start and Share in one row that wraps only when they do not fit, with the device requirement and then any sharing message below it (owner, 2026-12-24). | 963668a3 2026-12-24 | active | `scripts/check-activity-sources.test.mjs` UX-913 Start and Share sit in one wrapping row, with the requirement below it |
| UX-914 | Activity cards | Replace the card install link with Share game, a button that looks like a quiet text link. A message takes its own line below the actions and no room when empty (owner, 2026-12-24). | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-914 card Share is an underlined neutral link beside a wider primary start button |
| UX-915 | Progress and dialogs | On phones, let the two secondary progress buttons share a row under the full-width main button, or both buttons when there is no record. Dialog buttons sit side by side with equal shares and wrap only when a label does not fit (owner, 2026-12-24). | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-915 phone progress buttons share a row and only the main one of three takes it whole |
| UX-916 | Download page | Offer one install button, at the top of the page, and have the Android instructions point to it. | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-916 the download page offers one install button |
| UX-917 | Lobby heading | Put Site Tour on the title row, at its end on phones and beside the title from 1024px, and give the safety note its own line. Replaces UX-864 and UX-900. | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-917 Site Tour sits at the end of the title row and the safety note takes its own line |
| UX-918 | About page | Let the two GitHub links wrap as whole links, with a gap and no separator. | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-918 the two About links wrap as whole links |
| UX-919 | Reading pages | Limit paragraphs on the About, Education and Privacy pages to 40em, not the column or the card (WCAG 1.4.8: at most 40 CJK or 80 Latin characters a line). From 1024px, set the About cards in two equal-height columns across the page width, in reading order. The 2026-12-27 update stacks the Education cards at every width again, at the owner's request. | 963668a3 2026-12-24 | active | `scripts/check-hub-presentation.test.mjs` UX-919 long reading pages keep each line to 40 Chinese characters |
| UX-930 | Game panels | On phones, keep each button group of the drawing-defense, memory-match, ufov, attention-network-task, attentional-blink, continuous-performance, digit-span, divided-attention, flanker, hex-schulte, letter-memory, n-back, number-letter, plus-minus, sart, schulte-grid, time-perception, antisaccade, card-sorting, go-nogo, keep-track, pattern-memory, reaction-time, simon-says, simon-task, spatial-span, stop-signal, stroop, tower-of-london, whack-a-mole, connect4, dots-and-boxes, hex, tic-tac-toe, lights-out, maze, minesweeper, sliding-puzzle, sudoku, complex-search, conjunction-search, popout-search, brake-reaction, every-ball-response, exploratory-saccade, gabor-patching, hart-chart, moving-card, reading-training, asteroid-shield, driving-rehab, gesture-battler, motor-cortex-rehab, oculomotor-training, seagull-flight, tongue-catch, digit-search, glyph-discrimination, line-orientation and visual-perception panels on one line with equal widths, and wrap only when a label cannot fit (owner's rule). In every activity listed after ufov, the phone tutorial card has 16px padding so its three Chinese buttons share a line. | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-930 phone panels keep a button group on one line and wrap only when it cannot fit |
| UX-931 | Game panels | On phones, list the three ufov activity cards one per line. | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-931 the ufov settings show one activity card per line on a phone |
| UX-932 | Game panels | Ring the focused ufov settings scroll area in the panel's brown instead of the browser's blue. | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-932 the ufov settings scroll area shows a brown ring, and only for focus |
| UX-933 | Game panels | Open the ufov settings window with focus on its title and no ring, so the scroll area shows its ring only after Tab reaches it (W3C APG dialog pattern). | 9596b3b5 2026-12-24 | active | `scripts/check-game-panel-theme.test.mjs` UX-933 the ufov settings window opens on its title, which draws no ring |
| UX-934 | Game panels | Opened in the Hub, a game uses the Hub's light or dark choice, sent with the language in the start message. Opened on its own, it follows the device (owner's direction on 2026-12-25). Applies to drawing-defense, memory-match, ufov, errands-along-the-way, find-the-word, daily-machines, hear-read, remember-name, story-recall, attention-network-task, attentional-blink, continuous-performance, digit-span, divided-attention, flanker, hex-schulte, letter-memory, n-back, number-letter, plus-minus, sart, schulte-grid, time-perception, antisaccade, card-sorting, go-nogo, keep-track, pattern-memory, reaction-time, simon-says, simon-task, spatial-span, stop-signal, stroop, tower-of-london, whack-a-mole, connect4, dots-and-boxes, hex, tic-tac-toe, lights-out, maze, minesweeper, sliding-puzzle, sudoku, complex-search, conjunction-search, popout-search, brake-reaction, every-ball-response, exploratory-saccade, gabor-patching, hart-chart, moving-card, reading-training, asteroid-shield, driving-rehab, gesture-battler, motor-cortex-rehab, oculomotor-training, seagull-flight, tongue-catch, digit-search, glyph-discrimination, line-orientation and visual-perception. | 17d7e147 2026-12-25 | active | `scripts/check-game-panel-theme.test.mjs` UX-934 a game takes the Hub theme and follows the device when opened on its own |
| UX-940 | Progress | Show days with practice and days this week, counted from Monday, before the streak and total sessions, four in a row from 768px and two by two below. A full guest list marks what it may have dropped with a plus sign (team decision). | a5ba038f 2026-12-25 | active | `scripts/check-uiux-decisions.test.mjs` UX-940 Progress presents days in total and this week before the streak and sessions |
| UX-941 | Progress | Judge achievements by the longest streak in the history, so an earned one stays earned after a break. Days still to go count from the current streak (team decision). | a5ba038f 2026-12-25 | active | `apps/rehabtrainerhub/functions/api/progress.test.mjs` UX-941 an achievement stays earned after the streak breaks |
| UX-942 | Progress | Set a streak of zero in body size, after the days with practice, so a break is stated without emphasis (team decision). | a5ba038f 2026-12-25 | active | `scripts/check-progress-feedback.test.mjs` UX-942 a broken streak is not the first or a large number |
| UX-943 | Practice calendar | Offer an optional line for the routine the practice follows. It goes into the event description, never the title, is not stored, and the field says who can read it (team decision). | a5ba038f 2026-12-25 | active | `scripts/check-practice-calendar.test.mjs` UX-943 an optional routine to practise after is written into the event description |
| UX-950 | Game tutorials | On small phones the tutorial card of moving-card, gabor-patching, gesture-battler, motor-cortex-rehab and simon-says stays off the part it points at. | a5ba038f 2026-12-25 | active | `scripts/check-game-spotlight-tour.test.mjs` a tall tutorial card on a small phone leaves its target visible |
| UX-951 | Game tutorials | When that card does not fit, only its explanation scrolls, the title and buttons stay in view and scrolling inside the card keeps its place (WCAG 2.1.1: the explanation takes keyboard focus). | a5ba038f 2026-12-25 | active | `scripts/check-game-spotlight-tour.test.mjs` a card that does not fit scrolls only its explanation, and reading it does not reset the position |
| UX-952 | Game tutorials | On a wide screen the asteroid-shield card for the shield sits beside it instead of covering the asteroid row. | a5ba038f 2026-12-25 | active | `scripts/check-game-spotlight-tour.test.mjs` the asteroid tutorial card moves aside instead of covering the asteroid row |
| UX-953 | Game tutorials | The second moving-card step highlights the card that carries the target letters, not the whole field. | a5ba038f 2026-12-25 | active | `scripts/check-moving-card-tutorial.test.mjs` moving card tutorials explain target, moving options, retries and rounds in both languages |
| UX-954 | Game tutorials | The first simon-says step highlights the whole board, which sits at the top of the tutorial scene and is smaller on phones, so the card goes below it. | a5ba038f 2026-12-25 | active | `scripts/check-simon-says-game.test.mjs` the first tutorial step points at the whole board, so its card never sits on the lower pads |
| UX-955 | Game layout | line-orientation never grows wider than a 320px phone; long choices wrap. | a5ba038f 2026-12-25 | active | `apps/rehabtrainerhub/games/line-orientation/orientation.test.mjs` the settings dialog never grows wider than a small phone |
| UX-956 | Game layout | moving-card settings do not scroll sideways on a phone. The calibration bar stays 280px and the English arrangement names are shorter. | a5ba038f 2026-12-25 | active | `scripts/check-moving-card-tutorial.test.mjs` small phones get no sideways scroll while the calibration bar keeps its 280 pixels |
| UX-957 | Game layout | The conjunction-search level list names the target only and lists the other letters below it, so the closed list is not cut off. | a5ba038f 2026-12-25 | active | `scripts/check-conjunction-search-game.test.mjs` the level list uses short names and spells the other letters out below it |
| UX-958 | Game results | A time and its unit stay on one line in tower-of-london result statistics. | a5ba038f 2026-12-25 | active | `scripts/check-tower-of-london-game.test.mjs` a time and its unit stay on one line in the result statistics |
| UX-959 | Game layout | On a phone the digit-search field grows while the round card shows, so both buttons are visible without scrolling. | a5ba038f 2026-12-25 | active | `apps/rehabtrainerhub/games/digit-search/digit-search.test.mjs` on a phone the field grows while the round card shows, so its buttons need no scrolling |
| UX-960 | Game results | A difference that rounds to zero shows no sign in plus-minus and brake-reaction. | a5ba038f 2026-12-25 | active | `scripts/check-plus-minus-game.test.mjs` seconds that round to zero never show a minus or plus sign |
| UX-961 | Game tutorials | In every activity, scrolling inside the tutorial card does not lay it out again, so the card keeps its place. | a5ba038f 2026-12-25 | active | `scripts/check-game-spotlight-tour.test.mjs` scrolling inside the tutorial card never lays it out again, in any game |
| UX-962 | Game controls | On a touch screen, the tap that brakes in brake-reaction does not also click the result card that opens under the finger, so focus stays on Continue. | a5ba038f 2026-12-25 | active | `apps/rehabtrainerhub/games/brake-reaction/brake.test.mjs` a touch that brakes never also clicks the card that opens under the finger |
| UX-963 | Game controls | On a touch screen, the tap that answers in attention-network-task, n-back, reaction-time, stop-signal and stroop does not also press a button on the rest or result screen that opens under the finger. | a5ba038f 2026-12-25 | active | `scripts/check-game-tap-through.test.mjs` a touch that answers never also clicks the screen that opens under the finger |
| UX-964 | Account data | Signing in never opens the optional profile. Account data in the account menu asks only for age group and gender, and both can stay blank. | 96d8f1dd 2026-12-28 | active | `scripts/check-auth-dialog.test.mjs` signing in never opens the optional profile, which asks only for age and gender |
| UX-965 | Account data | Show saved answers again whenever Account data opens, and let people clear them. | 96d8f1dd 2026-12-28 | active | `scripts/check-auth-dialog.test.mjs` saved answers are shown again and can be cleared |
| UX-966 | Account data | Deleting an account takes a second press after a warning, then signs out. A failure keeps the person signed in and says why. | 96d8f1dd 2026-12-28 | active | `scripts/check-auth-dialog.test.mjs` deleting the account takes a second confirmation and then signs out |
| UX-967 | Privacy page | Name who sees the data, what is never collected, where it is stored and how to view, change or delete it. Call the identifier random, not anonymous. | 96d8f1dd 2026-12-28 | active | `scripts/check-raw-data-ui.test.mjs` privacy names who sees the data, what is never collected and how to view, change or delete it |
| UX-968 | Contact | About has a private contact form with a topic, an email and a message only. It keeps the text when sending fails, and Privacy links to it. | e66e3d26 2026-12-28 | active | `scripts/check-raw-data-ui.test.mjs` UX-968 the contact form asks for little, keeps text on failure and is linked from Privacy |
| UX-969 | Guest notice | Before a guest's first session, say that the result is sent to the site under a random identifier and link to Privacy. | e66e3d26 2026-12-28 | active | `scripts/check-raw-data-ui.test.mjs` UX-969 a guest is told before the first session that the result is sent to the site |
| UX-970 | Sign-in prompt | After a guest finishes a session and returns to the lobby, a window says what an account adds and that old results stay out (owner, 2026-12-28). It never opens on arrival or for an unknown session, and rests for seven days. | 4419c4ec 2026-12-28 | active | `scripts/check-play-events.test.mjs` UX-970 the sign-in window waits for a finished guest session and then rests for seven days |
| UX-971 | Game results | Between a result and the lobby, ask about difficulty and then playing again, one at a time, each with a skip. Games can stay fullscreen on the result, so the questions wait until the game closes. Ask at most once every seven days in each activity. When the sign-in window is due, such as after a guest's first session, only that window appears (owner, 2026-12-28). | 4419c4ec 2026-12-28 | active | `scripts/check-play-events.test.mjs` UX-971 one question shows at a time, each answer is sent at once and skipping ends it |
| UX-972 | Privacy text | Privacy names unfinished sessions and both answers, and the guest notice says sending begins at the start. | 4419c4ec 2026-12-28 | active | `scripts/check-play-events.test.mjs` UX-972 privacy names unfinished sessions and the two questions in both languages |
| UX-973 | Sign-in prompt text | The title says what signing in does. The text thanks the person and names what an account keeps: days and sessions. No text on the site ties records to medical visits (owner, 2026-12-28). Never promise progress, because the site shows none; stroke survivors describe losing heart when they see no progress (PMC12900740, PMC8363348). | 040d30dc 2026-12-28 | active | `scripts/check-play-events.test.mjs` UX-973 the sign-in title says what signing in does and the text promises only what the site shows |

## Shared frame, progress and guide

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-001 | Shared frame, progress and guide | Non-training pages share a centered 1440px frame and aligned headings | 7ef7d556 2026-11-02, f30f90f8 2026-12-03 | active | `scripts/check-uiux-decisions.test.mjs` UX-001 Non-training pages share a centered 1440px frame and aligned headings |
| UX-002 | Shared frame, progress and guide | Progress presents streak and total sessions as two text-only statistics | 7d98a009 2026-12-03 | superseded by UX-940 at a5ba038f |  |
| UX-003 | Shared frame, progress and guide | Lobby ends with six initially closed native guide disclosures | f30f90f8 2026-12-03, 1ff30046 2026-08-27 | active | `scripts/check-uiux-decisions.test.mjs` UX-003 Lobby ends with six initially closed native guide disclosures |
| UX-004 | Shared frame, progress and guide | FAQ and education copy match the restored bilingual content, except the page title: it is 衛教資訊 / Education, the word the navigation uses, because the page holds no questions and answers (approved by the owner on 2026-12-24). | a2ccbc01 2026-12-24, 7d98a009 2026-12-03, e2551e5b 2026-07-27, 8e7d22db 2026-08-24 | active | `scripts/check-uiux-decisions.test.mjs` UX-004 FAQ and education copy match the restored bilingual content |

## hub-presentation

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-005 | hub-presentation | every site text size uses a type role while verified glyph selectors keep their sizes | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` every site text size uses a type role while verified glyph selectors keep their sizes |
| UX-006 | hub-presentation | Hub page headings and install instructions omit eyebrow labels and their obsolete styles | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` Hub page headings and install instructions omit eyebrow labels and their obsolete styles |
| UX-007 | hub-presentation | Hub notices and metrics use full borders instead of decorative side stripes | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` Hub notices and metrics use full borders instead of decorative side stripes |
| UX-008 | hub-presentation | fixed width checkboxes in flex labels retain their width | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` fixed width checkboxes in flex labels retain their width |
| UX-009 | hub-presentation | admin release sections and findings use dividers instead of nested boxes | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` admin release sections and findings use dividers instead of nested boxes |
| UX-010 | hub-presentation | monospace is reserved for actual code while numbered developer labels use body type | b769fecc 2026-11-19, 70edaa2e 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` monospace is reserved for actual code while numbered developer labels use body type |
| UX-011 | hub-presentation | progress and install cards rest flat while achieved status remains visible in text | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` progress and install cards rest flat while achieved status remains visible in text |
| UX-012 | hub-presentation | browser theme metadata matches the Hub surface and background palette | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` browser theme metadata matches the Hub surface and background palette |
| UX-013 | hub-presentation | removed heading labels leave no unused copy keys | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` removed heading labels leave no unused copy keys |
| UX-014 | hub-presentation | the progress H1 matches its navigation label and keeps the daily tasks feature name in both languages | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` the progress H1 matches its navigation label and keeps the daily tasks feature name in both languages |
| UX-015 | hub-presentation | developer headings use their topics without sidebar label prefixes in both languages | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` developer headings use their topics without sidebar label prefixes in both languages |
| UX-016 | hub-presentation | installation introductions explain adding the app in plain language | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` installation introductions explain adding the app in plain language |
| UX-017 | hub-presentation | the author section separates its topic heading from the name and preserves its anchor and links | b769fecc 2026-11-19, 66be0179 2026-08-27 | active | `scripts/check-hub-presentation.test.mjs` the author section separates its topic heading from the name and preserves its anchor and links |
| UX-018 | hub-presentation | version identifiers follow their headings and the missing page starts directly with its H1 | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` version identifiers follow their headings and the missing page starts directly with its H1 |
| UX-019 | hub-presentation | Keep floating header shadows and an icon-only 53px mobile bottom bar plus safe-area inset. | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` the Hub header and fixed mobile navigation use theme shadows |
| UX-020 | hub-presentation | shared elevation shadows only mark floating layers and the phone filter sheet | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` shared elevation shadows only mark floating layers and the phone filter sheet |
| UX-021 | hub-presentation | admin panels place their content directly on the page without an outer card | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` admin panels place their content directly on the page without an outer card |
| UX-022 | hub-presentation | every rendered Hub icon is present in the documented local font subset | b769fecc 2026-11-19 | active | `scripts/check-hub-presentation.test.mjs` every rendered Hub icon is present in the documented local font subset |
| UX-023 | hub-presentation | admin KPI units declare the label role instead of inheriting the browser smaller size | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` admin KPI units declare the label role instead of inheriting the browser smaller size |
| UX-024 | hub-presentation | display type is reserved for page H1s at every width | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` display type is reserved for page H1s at every width |
| UX-025 | hub-presentation | developer section headings, running text and the link arrow retain their semantic type roles | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` developer section headings, running text and the link arrow retain their semantic type roles |
| UX-026 | hub-presentation | phone developer grids can shrink below long paths and route descriptions wrap those paths | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` phone developer grids can shrink below long paths and route descriptions wrap those paths |
| UX-027 | hub-presentation | site colors use shared tokens outside the two root palettes | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` site colors use shared tokens outside the two root palettes |
| UX-028 | hub-presentation | the Hub declares its type roles in its first root block and reuses them for lobby text | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` the Hub declares its type roles in its first root block and reuses them for lobby text |
| UX-029 | hub-presentation | every lobby text size uses a type role while icon glyphs retain their own sizes | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` every lobby text size uses a type role while icon glyphs retain their own sizes |
| UX-030 | hub-presentation | lobby corners use the radius scale instead of literal pixel radii | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby corners use the radius scale instead of literal pixel radii |
| UX-031 | hub-presentation | lobby colors and shadows use Hub tokens outside the palette declarations | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby colors and shadows use Hub tokens outside the palette declarations |
| UX-032 | hub-presentation | lobby help, install, retry and result focus use the same visible site ring | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby help, install, retry and result focus use the same visible site ring |
| UX-033 | hub-presentation | disabled lobby filters stay muted without hover tint and use an unavailable cursor | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` disabled lobby filters stay muted without hover tint and use an unavailable cursor |
| UX-034 | hub-presentation | Hub headings, body, secondary text and ordinary links use neutral dark colors | b05c70f7 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` Hub headings, body, secondary text and ordinary links use neutral dark colors |
| UX-035 | hub-presentation | Full-width guide answers and Hub descriptions use the available column width. | b05c70f7 2026-11-02, f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` Hub descriptions and guide content can use their available column width |
| UX-036 | hub-presentation | Hub headings wrap at the available edge instead of balancing into short lines | b05c70f7 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` Hub headings wrap at the available edge instead of balancing into short lines |
| UX-037 | hub-presentation | filled category labels use the category text token and neutral controls retain readable text | acee2fb3 2026-12-02 | active | `scripts/check-hub-presentation.test.mjs` filled category labels use the category text token and neutral controls retain readable text |
| UX-038 | hub-presentation | navigation icons keep one glyph of space while the webfont loads | b05c70f7 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` navigation icons keep one glyph of space while the webfont loads |
| UX-039 | hub-presentation | zh-TW catalog loading is announced below the grid while official activities remain available | 63ba9b0b 2026-11-16, 833331f1 2026-10-08 | active | `scripts/check-hub-presentation.test.mjs` zh-TW catalog loading is announced below the grid while official activities remain available |
| UX-040 | hub-presentation | zh-TW catalog errors expose a retry that aborts the old request and preserves notice focus while loading | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` zh-TW catalog errors expose a retry that aborts the old request and preserves notice focus while loading |
| UX-041 | hub-presentation | catalog failures use a neutral surface and a 44px retry without side stripes or gold fill | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` catalog failures use a neutral surface and a 44px retry without side stripes or gold fill |
| UX-042 | hub-presentation | catalog notices sit a grid gap below the cards and keep loading to one quiet line | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` catalog notices sit a grid gap below the cards and keep loading to one quiet line |
| UX-043 | hub-presentation | the developer catalog notice follows every grid card and precedes pagination inside the results section | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` the developer catalog notice follows every grid card and precedes pagination inside the results section |
| UX-044 | hub-presentation | the search column includes the complete safety note under the search field on every visit | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` the search column includes the complete safety note under the search field on every visit |
| UX-045 | hub-presentation | zh-TW lobby link labels carry their underline separately from the icons | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` zh-TW lobby link labels carry their underline separately from the icons |
| UX-046 | hub-presentation | zh-TW first visit omits duplicate tour and guide controls with the safety note visible | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` zh-TW first visit omits duplicate tour and guide controls with the safety note visible |
| UX-047 | hub-presentation | Show required and optional equipment labels. Omit the no-camera line. From 2026-12-21, pair the labels with the local Material Symbols `videocam` and `mic` as applicable. Keep the symbols decorative and express the requirement in the visible text. | f30f90f8 2026-12-03, d4dbd9a9 2026-12-21 | active | `scripts/check-hub-presentation.test.mjs` zh-TW cards show equipment and keep developer attribution only on developer cards |
| UX-867 | hub-presentation | Show 需要網路 / Requires internet before the card actions unless the current release declares offline play. The 2026-12-20 owner decision extends the shared lobby and recently played card introduced in the cited commit. | e4b2609e 2026-12-04, d4dbd9a9 2026-12-21 | active | `scripts/check-hub-presentation.test.mjs` UX-867 game cards show the localized internet requirement unless the game declares offline play |
| UX-048 | hub-presentation | zh-TW search updates facets without using the purpose selection and disables empty options | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` zh-TW search updates facets without using the purpose selection and disables empty options |
| UX-049 | hub-presentation | search facets match descriptions and visible developer authors as well as titles | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` search facets match descriptions and visible developer authors as well as titles |
| UX-050 | hub-presentation | lobby search excludes hidden official authors while developer authors still update results and facets | 63ba9b0b 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby search excludes hidden official authors while developer authors still update results and facets |
| UX-051 | hub-presentation | search counts exclude nonmatching activities while ignoring the selected purpose | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` search counts exclude nonmatching activities while ignoring the selected purpose |
| UX-052 | hub-presentation | official cards omit author and version while developer cards retain both | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` official cards omit author and version while developer cards retain both |
| UX-053 | hub-presentation | preview alternatives identify the activity without repeating its description | 2894fe82 2026-11-16, 971cc084 2026-09-13 | active | `scripts/check-hub-presentation.test.mjs` preview alternatives identify the activity without repeating its description |
| UX-054 | hub-presentation | catalog omits redundant category logos | acee2fb3 2026-12-02 | active | `scripts/check-hub-presentation.test.mjs` catalog omits redundant category logos |
| UX-055 | hub-presentation | lobby and guide headings omit the repeated visible eyebrow | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby and guide headings omit the repeated visible eyebrow |
| UX-056 | hub-presentation | category selection does not turn on empty disabled purposes | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` category selection does not turn on empty disabled purposes |
| UX-057 | hub-presentation | lobby dictionaries describe activities in search, results and pagination | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` lobby dictionaries describe activities in search, results and pagination |
| UX-058 | hub-presentation | desktop lobby description, safety note share their last baseline | f30f90f8 2026-12-03, 2d21205a 2026-12-02 | active | `scripts/check-hub-presentation.test.mjs` desktop lobby description, safety note share their last baseline |
| UX-059 | hub-presentation | the first view compacts spacing while preserving readable text and compact controls | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` the first view compacts spacing while preserving readable text and compact controls |
| UX-060 | hub-presentation | the lobby heading and results share the responsive page gutter | cfce31ff 2026-11-21 | superseded by UX-862 at e130ee4f |  |
| UX-862 | Shared frame and forms | Use 40px page insets (16px on phones), 24px group and helper-to-submit gaps, 20px between fields, 4px before helper text and 8px between headings and captions, labels and inputs, or adjacent buttons. | e130ee4f 2026-12-04 | active | `scripts/check-hub-spacing.test.mjs` UX-862 Hub pages use responsive inset and semantic spacing tokens |
| UX-866 | Shared frame and forms | Round nested surfaces, form sections and buttons concentrically: inner radius = outer radius - padding - border, never below half the outer radius; independent once padding reaches twice the outer radius. | 5f243831 2026-12-05 | active | `scripts/check-hub-concentric-radius.test.mjs` nested Hub and shared controls derive their corner radii from their containers |
| UX-863 | Lobby | On phones, use the existing header margin as the single gap before page content and fit the search field and its clear control into a 44px row. | e130ee4f 2026-12-04 | active | `scripts/check-hub-spacing.test.mjs` UX-863 Phone lobby keeps the full search target and a single gap below the header |
| UX-061 | hub-presentation | install is an underlined neutral link beside a wider primary start button | 2894fe82 2026-11-16 | superseded by UX-914 at 963668a3 |  |
| UX-062 | hub-presentation | filters use tinted selections and bold neutral labels without colored side stripes | 2894fe82 2026-11-16 | active | `scripts/check-hub-presentation.test.mjs` filters use tinted selections and bold neutral labels without colored side stripes |
| UX-063 | hub-presentation | clearing a search returns focus to the field while keeping selected categories | 7ef7d556 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` clearing a search returns focus to the field while keeping selected categories |
| UX-064 | hub-presentation | the lobby keeps its guide section and preserves accessible search and heading | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` the lobby keeps its guide section and preserves accessible search and heading |
| UX-065 | hub-presentation | zh-TW guide keeps the definition visible above optional details | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` zh-TW guide keeps the definition visible above optional details |
| UX-066 | hub-presentation | zh-TW guide keeps login, privacy and review answers in native disclosures without duplicate links | f30f90f8 2026-12-03 | active | `scripts/check-hub-presentation.test.mjs` zh-TW guide keeps login, privacy and review answers in native disclosures without duplicate links |
| UX-067 | hub-presentation | homepage FAQ structured data matches every rendered guide heading and answer | c8ad2b10 2026-11-02 | active | `scripts/check-hub-presentation.test.mjs` homepage FAQ structured data matches every rendered guide heading and answer |
| UX-068 | hub-presentation | lobby cards omit retired activity detail links | 986093ec 2026-12-02 | active | `scripts/check-hub-presentation.test.mjs` lobby cards omit retired activity detail links |
| UX-069 | hub-presentation | game actions offer Share and open and close the original overlay | 7ef7d556 2026-11-02, fe567bd5 2026-07-28, 8c101686 2026-08-26 | active | `scripts/check-hub-presentation.test.mjs` game actions offer Share and open and close the original overlay |
| UX-070 | hub-presentation | lobby catalog fits one, two and three columns | acee2fb3 2026-12-02 | active | `scripts/check-hub-presentation.test.mjs` lobby catalog fits one, two and three columns |

## hub-visual-contract

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-071 | hub-visual-contract | the Hub can render its existing navigation and search symbols without Google Fonts | ad16316e 2026-11-10 | active | `scripts/check-hub-visual-contract.test.mjs` the Hub can render its existing navigation and search symbols without Google Fonts |
| UX-072 | hub-visual-contract | Use the secondary text token --text-subtle with at least AA text contrast in both palettes. | f30f90f8 2026-12-03 | active | `scripts/check-hub-visual-contract.test.mjs` Hub beige and dark palettes cover the same roles and meet contrast thresholds |
| UX-073 | hub-visual-contract | Hub styles exclude pure white surfaces | 986093ec 2026-12-02 | active | `scripts/check-hub-visual-contract.test.mjs` Hub styles exclude pure white surfaces |
| UX-074 | hub-visual-contract | standalone guide and prompt-copy buttons offer at least a 44px touch height | ad16316e 2026-11-10 | active | `scripts/check-hub-visual-contract.test.mjs` standalone guide and prompt-copy buttons offer at least a 44px touch height |
| UX-075 | hub-visual-contract | Chinese developer headings use readable multi-line leading and moderate tracking | ad16316e 2026-11-10 | active | `scripts/check-hub-visual-contract.test.mjs` Chinese developer headings use readable multi-line leading and moderate tracking |
| UX-076 | hub-visual-contract | the header cycles device themes and the head applies the saved choice before paint | 986093ec 2026-12-02 | active | `scripts/check-hub-visual-contract.test.mjs` the header cycles device themes and the head applies the saved choice before paint |
| UX-077 | hub-visual-contract | category labels and filled controls retain contrast in both Hub palettes | 986093ec 2026-12-02 | active | `scripts/check-hub-visual-contract.test.mjs` category labels and filled controls retain contrast in both Hub palettes |
| UX-078 | hub-visual-contract | light Hub surfaces use low-glare cream and match the install and browser colors | dde767b7 2026-12-02 | active | `scripts/check-hub-visual-contract.test.mjs` light Hub surfaces use low-glare cream and match the install and browser colors |
| UX-079 | hub-visual-contract | desktop filter labels wrap between words and the panel scrolls inside the viewport | dde767b7 2026-12-02 | active | `scripts/check-hub-visual-contract.test.mjs` desktop filter labels wrap between words and the panel scrolls inside the viewport |
| UX-080 | hub-visual-contract | phone tabs have a local filled glyph for the active route | f30f90f8 2026-12-03 | active | `scripts/check-hub-visual-contract.test.mjs` phone tabs have a local filled glyph for the active route |

## hub-motion

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-081 | hub-motion | open game overlays release the stable lobby gutter and lock root scrolling | 79e38284 2026-11-14, c36bc629 2026-10-10 | active | `scripts/check-hub-motion.test.mjs` open game overlays release the stable lobby gutter and lock root scrolling |
| UX-082 | hub-motion | horizontal scroll fades indicate hidden content and leave inactive or focused rows unmasked | 73659e13 2026-11-19 | active | `scripts/check-hub-motion.test.mjs` horizontal scroll fades indicate hidden content and leave inactive or focused rows unmasked |
| UX-083 | hub-motion | Use 26.25px mobile navigation glyphs and transition the active icon. | f30f90f8 2026-12-03 | active | `scripts/check-hub-motion.test.mjs` the mobile navigation icon transitions its fill when the current page changes |
| UX-084 | hub-motion | the account popover enters from its trigger and snaps open with reduced motion | 73659e13 2026-11-19 | active | `scripts/check-hub-motion.test.mjs` the account popover enters from its trigger and snaps open with reduced motion |
| UX-085 | hub-motion | card stagger animates only newly visible results and keeps every action available | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` card stagger animates only newly visible results and keeps every action available |
| UX-086 | hub-motion | reduced motion and unsupported animation APIs leave cards immediately usable | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` reduced motion and unsupported animation APIs leave cards immediately usable |
| UX-087 | hub-motion | shared surface transitions from the selected card to the dialog and cleans up | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` shared surface transitions from the selected card to the dialog and cleans up |
| UX-088 | hub-motion | superseding a transition cancels motion and prevents a stale dialog from opening | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` superseding a transition cancels motion and prevents a stale dialog from opening |
| UX-089 | hub-motion | shared transitions fall back to immediate navigation with reduced motion or unsupported browsers | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` shared transitions fall back to immediate navigation with reduced motion or unsupported browsers |
| UX-090 | hub-motion | tour respects reduced motion when scrolling to a step | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` tour respects reduced motion when scrolling to a step |
| UX-091 | hub-motion | tour cancels superseded and dismissed step scrolls | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` tour cancels superseded and dismissed step scrolls |
| UX-092 | hub-motion | lobby actions expose game titles and connect the card to an isolated dialog surface | ad16316e 2026-11-10 | active | `scripts/check-hub-motion.test.mjs` lobby actions expose game titles and connect the card to an isolated dialog surface |
| UX-093 | hub-motion | header floats with a theme shadow and no divider, keeps a shared content gap and symmetric desktop padding | fb97949f 2026-12-02, 629d86b2 2026-12-02 | active | `scripts/check-hub-motion.test.mjs` header floats with a theme shadow and no divider, keeps a shared content gap and symmetric desktop padding |
| UX-094 | hub-motion | enabled Hub controls share a press cue with a stationary reduced-motion alternative | 8394edb6 2026-12-02 | active | `scripts/check-hub-motion.test.mjs` enabled Hub controls share a press cue with a stationary reduced-motion alternative |

## hub-navigation

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-095 | hub-navigation | Hub has one four-route navigation map with an accessible current page | 986093ec 2026-12-02, fc5c1cfe 2026-08-17, 3b2f2a0f 2026-07-11, 84d7bb9c 2026-07-23 | active | `scripts/check-hub-navigation.test.mjs` Hub has one four-route navigation map with an accessible current page |

## tour

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-096 | tour | Escape, skip and the final Next button all return focus to the tour opener | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` Escape, skip and the final Next button all return focus to the tour opener |
| UX-097 | tour | a tour with no previous focus closes without attempting to focus any element | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` a tour with no previous focus closes without attempting to focus any element |
| UX-098 | tour | both fresh and saved ResumeTour paths restore the previously focused control | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` both fresh and saved ResumeTour paths restore the previously focused control |
| UX-099 | tour | restarting from inside a tour retains its external opener instead of a hidden tour control | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` restarting from inside a tour retains its external opener instead of a hidden tour control |
| UX-100 | tour | restarting from a different external control returns focus to that new opener | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` restarting from a different external control returns focus to that new opener |
| UX-101 | tour | closing skips openers that are detached, disabled, hidden, inert or no longer focusable | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` closing skips openers that are detached, disabled, hidden, inert or no longer focusable |
| UX-102 | tour | a first lobby visit with empty storage leaves the tour closed | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` a first lobby visit with empty storage leaves the tour closed |
| UX-103 | tour | the opt-in tour follows search, filters, activity, navigation and help in that order | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` the opt-in tour follows search, filters, activity, navigation and help in that order |
| UX-104 | tour | manual tours retain force, resume and completion storage options | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` manual tours retain force, resume and completion storage options |
| UX-105 | tour | the navigation tour identifies the phone icons in destination order | f30f90f8 2026-12-03 | active | `scripts/check-tour.test.mjs` the navigation tour identifies the phone icons in destination order |
| UX-106 | tour | tour activity instructions explain the camera label and Share | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` tour activity instructions explain the camera label and Share |
| UX-107 | tour | Hub navigation guide button in globals.css contains NO gradients or neon effects | fabfca9b 2026-09-07 | superseded by UX-861 at 9d2ff234 |  |
| UX-861 | Lobby | Show Site Tour as small underlined text below the search box on desktop and inline after the safety note on narrow layouts. | 9d2ff234 2026-12-03 | superseded by UX-864 at 8017e62e |  |
| UX-864 | Lobby | Show Site Tour right of the safety note on the same row; when the note fills the row, wrap the link to the next row aligned to the end. | 8017e62e 2026-12-04 | superseded by UX-917 at 963668a3 |  |
| UX-108 | tour | tour colors and corners resolve through Hub tokens with independent fallbacks | 2894fe82 2026-11-16 | active | `scripts/check-tour.test.mjs` tour colors and corners resolve through Hub tokens with independent fallbacks |

## auth-dialog

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-109 | auth-dialog | opening sign-in immediately shows a modal and announces the pending session check | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` opening sign-in immediately shows a modal and announces the pending session check |
| UX-110 | auth-dialog | repeat sign-in clicks share one pending check; cancelling aborts it and keeps the dialog closed | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` repeat sign-in clicks share one pending check; cancelling aborts it and keeps the dialog closed |
| UX-111 | auth-dialog | Escape cancels the native modal without closing its parent account menu | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` Escape cancels the native modal without closing its parent account menu |
| UX-112 | auth-dialog | a cancelled check cannot finish a newer sign-in attempt | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` a cancelled check cannot finish a newer sign-in attempt |
| UX-113 | auth-dialog | a storage session refresh supersedes the open check without leaving sign-in loading forever | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` a storage session refresh supersedes the open check without leaving sign-in loading forever |
| UX-114 | auth-dialog | the profile modal is portalled outside its potentially hidden account panel | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` the profile modal is portalled outside its potentially hidden account panel |
| UX-115 | auth-dialog | Tab and Shift+Tab wrap at the modal control boundaries | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` Tab and Shift+Tab wrap at the modal control boundaries |
| UX-116 | auth-dialog | clicking the native backdrop closes sign-in while clicking its padding keeps it open | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` clicking the native backdrop closes sign-in while clicking its padding keeps it open |
| UX-117 | auth-dialog | privacy is disclosed in full and password sign-in still requires explicit consent | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` privacy is disclosed in full and password sign-in still requires explicit consent |
| UX-118 | auth-dialog | invalid profile save announces the error inside its modal | ad16316e 2026-11-10 | superseded by UX-964 at 96d8f1dd |  |
| UX-119 | auth-dialog | a profile request failure stays inside the dialog and returns focus to its error | ad16316e 2026-11-10 | active | `scripts/check-auth-dialog.test.mjs` a profile request failure stays inside the dialog and returns focus to its error |

## progress-feedback

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-120 | progress-feedback | zh-TW: an empty CSV list omits the storage and archival notice | 0976afc1 2026-11-13 | active | `scripts/check-progress-feedback.test.mjs` zh-TW: an empty CSV list omits the storage and archival notice |
| UX-121 | progress-feedback | zh-TW: confirmed progress omits the server verification note and retains the date | 0976afc1 2026-11-13 | active | `scripts/check-progress-feedback.test.mjs` zh-TW: confirmed progress omits the server verification note and retains the date |
| UX-122 | progress-feedback | zh-TW: progress failure shows unavailable data and retry instead of zero results | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` zh-TW: progress failure shows unavailable data and retry instead of zero results |
| UX-123 | progress-feedback | zh-TW: CSV initial failure has a retry that restores the records | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` zh-TW: CSV initial failure has a retry that restores the records |
| UX-124 | progress-feedback | a failed progress refresh preserves the previous confirmed metrics and hides them after identity changes | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` a failed progress refresh preserves the previous confirmed metrics and hides them after identity changes |
| UX-125 | progress-feedback | a CSV download error keeps the confirmed list while retrying that download | ad16316e 2026-11-10, ac90ab61 2026-09-25 | active | `scripts/check-progress-feedback.test.mjs` a CSV download error keeps the confirmed list while retrying that download |
| UX-126 | progress-feedback | a failed CSV next-page request retries the same page and preserves the existing rows | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` a failed CSV next-page request retries the same page and preserves the existing rows |
| UX-127 | progress-feedback | a successful empty progress response still displays genuine zeros and empty history | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` a successful empty progress response still displays genuine zeros and empty history |
| UX-128 | progress-feedback | the patient plan renders nothing while loading and when no plan exists | f30f90f8 2026-12-03 | active | `scripts/check-progress-feedback.test.mjs` the patient plan renders nothing while loading and when no plan exists |
| UX-129 | progress-feedback | a delayed assigned plan stays collapsed until requested and a failed refresh retains its details | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` a delayed assigned plan stays collapsed until requested and a failed refresh retains its details |
| UX-130 | progress-feedback | an assigned list refresh announces loading outside its collapsed details without interactive summary controls | 2894fe82 2026-11-16 | active | `scripts/check-progress-feedback.test.mjs` an assigned list refresh announces loading outside its collapsed details without interactive summary controls |
| UX-131 | progress-feedback | a failed assigned-list lookup stays in the same row and retries without guessing that no plan exists | ad16316e 2026-11-10 | active | `scripts/check-progress-feedback.test.mjs` a failed assigned-list lookup stays in the same row and retries without guessing that no plan exists |

## practice-plans

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-132 | practice-plans | plan launch binds its item, uses server settings, and never overwrites device memory | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` plan launch binds its item, uses server settings, and never overwrites device memory |
| UX-133 | practice-plans | plan progress uses the last confirmed settings and does not substitute result config | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` plan progress uses the last confirmed settings and does not substitute result config |
| UX-134 | practice-plans | a list without custom settings uses device memory and counts completion | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` a list without custom settings uses device memory and counts completion |
| UX-135 | practice-plans | capture returns only validated settings, closes, and never saves results or memory | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` capture returns only validated settings, closes, and never saves results or memory |
| UX-136 | practice-plans | normal launches retain memory, result saving and retry acknowledgements without plan fields | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` normal launches retain memory, result saving and retry acknowledgements without plan fields |
| UX-137 | practice-plans | normal overlay keeps private channel validation, sensor proxies, CSV and result files | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` normal overlay keeps private channel validation, sensor proxies, CSV and result files |
| UX-138 | practice-plans | player section is immediately after the heading; existing filters and pagination stay connected | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` player section is immediately after the heading; existing filters and pagination stay connected |
| UX-139 | practice-plans | staff exposes the tab to both staff roles, replaces disabled tab with notice, and uses the patient list | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` staff exposes the tab to both staff roles, replaces disabled tab with notice, and uses the patient list |
| UX-140 | practice-plans | player API hides guests, disabled feature and missing lists; other errors remain retryable | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` player API hides guests, disabled feature and missing lists; other errors remain retryable |
| UX-141 | practice-plans | staff API probes once per call and preserves credentials, validation errors and exact request bodies | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` staff API probes once per call and preserves credentials, validation errors and exact request bodies |
| UX-142 | practice-plans | staff dashboard omits the tab when disabled and exposes it to admin and therapist when enabled | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` staff dashboard omits the tab when disabled and exposes it to admin and therapist when enabled |
| UX-143 | practice-plans | switching staff accounts reloads the player picker from the current account overview | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` switching staff accounts reloads the player picker from the current account overview |
| UX-144 | practice-plans | staff editor captures and resets parameters, validates, creates a replacement, and confirms archive | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` staff editor captures and resets parameters, validates, creates a replacement, and confirms archive |
| UX-145 | practice-plans | staff with no players sees the assignment explanation, and player details show API progress and earned title | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` staff with no players sees the assignment explanation, and player details show API progress and earned title |
| UX-146 | practice-plans | player section is absent for guests and staff, and refreshing a saved result keeps its overlay mounted | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` player section is absent for guests and staff, and refreshing a saved result keeps its overlay mounted |
| UX-147 | practice-plans | new copy has both languages, parameter placeholders match and narrow layouts have accessible controls | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` new copy has both languages, parameter placeholders match and narrow layouts have accessible controls |
| UX-148 | practice-plans | any 404, including a non-JSON one, means no assigned list instead of showing an error | ad16316e 2026-11-10 | active | `scripts/check-practice-plans.test.mjs` any 404, including a non-JSON one, means no assigned list instead of showing an error |
| UX-149 | practice-plans | the first lobby load omits the list while waiting | f30f90f8 2026-12-03 | active | `scripts/check-practice-plans.test.mjs` the first lobby load omits the list while waiting |
| UX-150 | practice-plans | the week line reads as a localized date range, not as progress with ISO dates | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` the week line reads as a localized date range, not as progress with ISO dates |
| UX-151 | practice-plans | on phones every list item stacks its start button under the title, whatever the title length | 37b5c6ea 2026-10-29 | active | `scripts/check-practice-plans.test.mjs` on phones every list item stacks its start button under the title, whatever the title length |
| UX-152 | practice-plans | dynamic official deep links render the R2 overlay with or without a local catalog entry | ec747e84 2026-12-01 | active | `scripts/check-practice-plans.test.mjs` dynamic official deep links render the R2 overlay with or without a local catalog entry |
| UX-153 | practice-plans | phone assigned-plan headings keep their width and long action labels truncate on one line | ad0ccd95 2026-12-02 | active | `scripts/check-practice-plans.test.mjs` phone assigned-plan headings keep their width and long action labels truncate on one line |

## mobile-filter-sheet

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-154 | mobile-filter-sheet | phones and tablets share a modal filter sheet so the activity grid retains its width | 7ef7d556 2026-11-02 | active | `scripts/check-mobile-filter-sheet.test.mjs` phones and tablets share a modal filter sheet so the activity grid retains its width |
| UX-155 | mobile-filter-sheet | TrainingLobby implements accessible mobile bottom sheet filter interaction | 5a311b84 2026-10-07 | active | `scripts/check-mobile-filter-sheet.test.mjs` TrainingLobby implements accessible mobile bottom sheet filter interaction |
| UX-156 | mobile-filter-sheet | short drags return to the current detent; intentional drags expand, collapse or dismiss | f8a93b7d 2026-10-12 | active | `scripts/check-mobile-filter-sheet.test.mjs` short drags return to the current detent; intentional drags expand, collapse or dismiss |
| UX-157 | mobile-filter-sheet | short landscape viewports keep the filter actions reachable | f8a93b7d 2026-10-12 | active | `scripts/check-mobile-filter-sheet.test.mjs` short landscape viewports keep the filter actions reachable |
| UX-158 | mobile-filter-sheet | spring settles exactly at the selected height after opening, dismissal and a fling | f8a93b7d 2026-10-12 | active | `scripts/check-mobile-filter-sheet.test.mjs` spring settles exactly at the selected height after opening, dismissal and a fling |
| UX-159 | mobile-filter-sheet | spring motion has the same timing on 30, 60 and 120 Hz displays | f8a93b7d 2026-10-12 | active | `scripts/check-mobile-filter-sheet.test.mjs` spring motion has the same timing on 30, 60 and 120 Hz displays |
| UX-160 | mobile-filter-sheet | globals.css provides high-taste bottom sheet layout and touch-ergonomic targets | 5a311b84 2026-10-07 | active | `scripts/check-mobile-filter-sheet.test.mjs` globals.css provides high-taste bottom sheet layout and touch-ergonomic targets |
| UX-161 | mobile-filter-sheet | Lobby i18n dictionaries provide bottom sheet keys with exact parity and no emojis | 5a311b84 2026-10-07 | active | `scripts/check-mobile-filter-sheet.test.mjs` Lobby i18n dictionaries provide bottom sheet keys with exact parity and no emojis |

## lobby-filters-pagination

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-162 | lobby-filters-pagination | search ignores hidden authors for official and other non-package activities | 63ba9b0b 2026-11-16 | active | `scripts/check-lobby-filters-pagination.test.mjs` search ignores hidden authors for official and other non-package activities |
| UX-163 | lobby-filters-pagination | official activity search still matches visible titles and summaries with locale normalization | 63ba9b0b 2026-11-16 | active | `scripts/check-lobby-filters-pagination.test.mjs` official activity search still matches visible titles and summaries with locale normalization |
| UX-164 | lobby-filters-pagination | developer activity search matches its visible author case-insensitively | 63ba9b0b 2026-11-16 | active | `scripts/check-lobby-filters-pagination.test.mjs` developer activity search matches its visible author case-insensitively |
| UX-165 | lobby-filters-pagination | empty and whitespace-only activity searches retain all games without mutating them | 63ba9b0b 2026-11-16 | active | `scripts/check-lobby-filters-pagination.test.mjs` empty and whitespace-only activity searches retain all games without mutating them |
| UX-166 | lobby-filters-pagination | active filters omit empty selections and whitespace-only search | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` active filters omit empty selections and whitespace-only search |
| UX-167 | lobby-filters-pagination | selecting every purpose collapses a category into one removable chip | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` selecting every purpose collapses a category into one removable chip |
| UX-168 | lobby-filters-pagination | partial categories retain individual purposes; search is trimmed and keeps its case | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` partial categories retain individual purposes; search is trimmed and keeps its case |
| UX-169 | lobby-filters-pagination | pagination shows twelve modules per page and a shorter last page without losing items | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` pagination shows twelve modules per page and a shorter last page without losing items |
| UX-170 | lobby-filters-pagination | pagination clamps stale pages after results shrink and handles empty and exact pages | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` pagination clamps stale pages after results shrink and handles empty and exact pages |
| UX-171 | lobby-filters-pagination | page-number windows keep first, last and adjacent pages with non-interactive gaps | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` page-number windows keep first, last and adjacent pages with non-interactive gaps |
| UX-172 | lobby-filters-pagination | lobby connects removable themed chips, clear-all and focus recovery above the grid | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` lobby connects removable themed chips, clear-all and focus recovery above the grid |
| UX-173 | lobby-filters-pagination | lobby renders a paginated slice, accessible controls, range and filter resets | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` lobby renders a paginated slice, accessible controls, range and filter resets |
| UX-174 | lobby-filters-pagination | lobby styles keep chip text and page controls within narrow screens using accessible tokens | 37b5c6ea 2026-10-29 | active | `scripts/check-lobby-filters-pagination.test.mjs` lobby styles keep chip text and page controls within narrow screens using accessible tokens |

## training-theme

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-175 | training-theme | card metadata keeps the text badge and omits the duplicate icon | acee2fb3 2026-12-02 | active | `scripts/check-training-theme.test.mjs` card metadata keeps the text badge and omits the duplicate icon |
| UX-176 | training-theme | Show recent activities as full preview cards in a keyboard-focusable horizontal scrolling row. | 7d98a009 2026-12-03, 22bc4e1b 2026-07-24 | superseded by UX-865 at d6aa8d84 |  |
| UX-865 | training-theme | Progress shows the full lobby card with category and subcategory tags, summary, applicable media requirement, start and install actions in a keyboard-focusable horizontal scrolling row. | d6aa8d84 2026-12-04 | active | `scripts/check-training-theme.test.mjs` recent games use full-size previews and retain their launch links |

## lobby-recommendations

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-177 | lobby-recommendations | cold start preserves the merged catalog byte for byte and ignores unknown history ids | cfce31ff 2026-11-21 | active | `scripts/check-lobby-recommendations.test.mjs` cold start preserves the merged catalog byte for byte and ignores unknown history ids |
| UX-178 | lobby-recommendations | played games sort by count then recency then catalog order and unplayed games keep catalog order | cfce31ff 2026-11-21 | active | `scripts/check-lobby-recommendations.test.mjs` played games sort by count then recency then catalog order and unplayed games keep catalog order |
| UX-179 | lobby-recommendations | similar games use the raw threshold and highest rank-weighted score with catalog order for ties | cfce31ff 2026-11-21 | active | `scripts/check-lobby-recommendations.test.mjs` similar games use the raw threshold and highest rank-weighted score with catalog order for ties |
| UX-180 | lobby-recommendations | lobby ordering dictionaries explain personal ordering without regulatory claims | ad0ccd95 2026-12-02 | active | `scripts/check-lobby-recommendations.test.mjs` lobby ordering dictionaries explain personal ordering without regulatory claims |
| UX-181 | lobby-recommendations | Keep previously played activities in the ordered catalog and omit a separate Continue section. | 7d98a009 2026-12-03 | active | `scripts/check-lobby-recommendations.test.mjs` lobby cards keep their personal order and launch action during search and purpose filtering |

## article-prerender

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-182 | article-prerender | education shows one blog link without article previews or loading states in either language before JavaScript | 330b7581 2026-10-29, a1d23ee3 2026-10-19 | active | `scripts/check-article-prerender.test.mjs` education shows one blog link without article previews or loading states in either language before JavaScript |
| UX-183 | article-prerender | the FAQ renders the blog and separate author website links without loading an article feed | 330b7581 2026-10-29 | active | `scripts/check-article-prerender.test.mjs` the FAQ renders the blog and separate author website links without loading an article feed |

## antislop

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-184 | antislop | Use native 16:9 lobby previews at full width without height caps or cropping. | 7d98a009 2026-12-03, bc41f257 2026-12-02, 1e346ee7 2026-08-26 | active | `scripts/check-antislop.test.mjs` Hub cards show the whole gameplay screenshot without cropping its controls |
| UX-185 | antislop | training-panel navigation buttons keep a visible keyboard focus ring in every game | e418196e 2026-10-18 | active | `scripts/check-antislop.test.mjs` training-panel navigation buttons keep a visible keyboard focus ring in every game |
| UX-186 | antislop | hart chart decoder handle and code inputs show a focus ring, not only a tinted border | e418196e 2026-10-18 | active | `scripts/check-antislop.test.mjs` hart chart decoder handle and code inputs show a focus ring, not only a tinted border |
| UX-187 | antislop | form control borders reach 3:1 against their surfaces in the Hub and every R2 game | e418196e 2026-10-18 | active | `scripts/check-antislop.test.mjs` form control borders reach 3:1 against their surfaces in the Hub and every R2 game |
| UX-188 | antislop | lobby card actions move to their own line when the labels do not fit side by side | f5e7b759 2026-10-18 | active | `scripts/check-antislop.test.mjs` lobby card actions move to their own line when the labels do not fit side by side |
| UX-189 | antislop | the site tour names the navigation and category labels the lobby actually shows | e418196e 2026-10-18 | active | `scripts/check-antislop.test.mjs` the site tour names the navigation and category labels the lobby actually shows |
| UX-190 | antislop | Hub pointer feedback preserves keyboard focus and removes navigation bars | ad0ccd95 2026-12-02 | active | `scripts/check-antislop.test.mjs` Hub pointer feedback preserves keyboard focus and removes navigation bars |

## recommendation-features

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-191 | recommendation-features | activity map keyboard moves to the nearest point in the chosen direction with catalog-order ties | 1195151b 2026-11-21 | active | `scripts/check-recommendation-features.test.mjs` activity map keyboard moves to the nearest point in the chosen direction with catalog-order ties |
| UX-192 | recommendation-features | admin activity map renders every catalog marker without a directory and has a fixed Traditional Chinese caption | 986093ec 2026-12-02 | active | `scripts/check-recommendation-features.test.mjs` admin activity map renders every catalog marker without a directory and has a fixed Traditional Chinese caption |
| UX-193 | recommendation-features | retired activities and map routes are absent from the sitemap and public pages | 986093ec 2026-12-02 | active | `scripts/check-recommendation-features.test.mjs` retired activities and map routes are absent from the sitemap and public pages |
| UX-194 | recommendation-features | admin review picker selects the first game and selecting a neighbor updates the picker and returns focus | 1bfb6023 2026-11-20 | active | `scripts/check-recommendation-features.test.mjs` admin review picker selects the first game and selecting a neighbor updates the picker and returns focus |
| UX-195 | recommendation-features | admin review shows validation errors and the no-neighbors state | 1bfb6023 2026-11-20 | active | `scripts/check-recommendation-features.test.mjs` admin review shows validation errors and the no-neighbors state |
| UX-196 | recommendation-features | the similarity tab and its panel are available only to administrators | 1bfb6023 2026-11-20 | active | `scripts/check-recommendation-features.test.mjs` the similarity tab and its panel are available only to administrators |

## r2-leave-guard

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-197 | r2-leave-guard | settings and tutorial have no leave guard before active | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` settings and tutorial have no leave guard before active |
| UX-198 | r2-leave-guard | an accepted active message guards page unload | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` an accepted active message guards page unload |
| UX-199 | r2-leave-guard | the leave guard stays installed while a result is saving | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` the leave guard stays installed while a result is saving |
| UX-200 | r2-leave-guard | a failed save keeps the leave guard until retry succeeds | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` a failed save keeps the leave guard until retry succeeds |
| UX-201 | r2-leave-guard | a successful save releases the leave guard | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` a successful save releases the leave guard |
| UX-202 | r2-leave-guard | exit releases the leave guard | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` exit releases the leave guard |
| UX-203 | r2-leave-guard | closing the overlay releases the leave guard | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` closing the overlay releases the leave guard |
| UX-204 | r2-leave-guard | captureSettings never installs a leave guard or saves a result | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` captureSettings never installs a leave guard or saves a result |
| UX-205 | r2-leave-guard | unmount removes the leave guard listener | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` unmount removes the leave guard listener |
| UX-206 | r2-leave-guard | error retry releases the leave guard until a new active message | f92fd359 2026-11-07 | active | `scripts/check-r2-leave-guard.test.mjs` error retry releases the leave guard until a new active message |

## package-settings-memory

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-207 | package-settings-memory | the settings form starts from this device's last submitted values | 00b894a1 2026-10-17 | active | `scripts/check-package-settings-memory.test.mjs` the settings form starts from this device's last submitted values |
| UX-208 | package-settings-memory | invalid or unreadable saved values fall back to the game's defaults | 00b894a1 2026-10-17 | active | `scripts/check-package-settings-memory.test.mjs` invalid or unreadable saved values fall back to the game's defaults |

## r2-game-results

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-209 | r2-game-results | every R2 results stylesheet supports tablet, phone and coarse pointer layouts | 523fb106 2026-11-26, 0af23c6e 2026-07-28 | active | `scripts/check-r2-game-results.test.mjs` every R2 results stylesheet supports tablet, phone and coarse pointer layouts |
| UX-210 | r2-game-results | gesture results retain gesture aggregates for saving and chart only individual casts | 34396067 2026-10-09 | active | `scripts/check-r2-game-results.test.mjs` gesture results retain gesture aggregates for saving and chart only individual casts |
| UX-211 | r2-game-results | registered result screens use spaced metrics and rounded controls | cb3f0887 2026-11-26 | active | `scripts/check-r2-game-results.test.mjs` registered result screens use spaced metrics and rounded controls |

## r2-game-fullscreen

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-212 | r2-game-fullscreen | motor camera consent and initialization finish in windowed mode before the final Start click | cd490d03 2026-10-10 | active | `scripts/check-r2-game-fullscreen.test.mjs` motor camera consent and initialization finish in windowed mode before the final Start click |
| UX-213 | r2-game-fullscreen | motor cancellation while camera permission is pending cannot enter fullscreen or start a timer | cd490d03 2026-10-10 | active | `scripts/check-r2-game-fullscreen.test.mjs` motor cancellation while camera permission is pending cannot enter fullscreen or start a timer |
| UX-214 | r2-game-fullscreen | gesture calibration requests fullscreen after camera readiness on desktop and mobile before capturing | cd490d03 2026-10-10 | active | `scripts/check-r2-game-fullscreen.test.mjs` gesture calibration requests fullscreen after camera readiness on desktop and mobile before capturing |
| UX-215 | r2-game-fullscreen | motor return during a pending fullscreen request cancels play and exits a late fullscreen transition | cd490d03 2026-10-10 | active | `scripts/check-r2-game-fullscreen.test.mjs` motor return during a pending fullscreen request cancels play and exits a late fullscreen transition |
| UX-216 | r2-game-fullscreen | gesture return during a pending fullscreen transition cannot leave its settings fullscreen | cd490d03 2026-10-10 | active | `scripts/check-r2-game-fullscreen.test.mjs` gesture return during a pending fullscreen transition cannot leave its settings fullscreen |
| UX-217 | r2-game-fullscreen | Hub closes every R2 game only after fullscreen and camera cleanup | cd490d03 2026-10-10, 211707b0 2026-07-15 | active | `scripts/check-r2-game-fullscreen.test.mjs` Hub closes every R2 game only after fullscreen and camera cleanup |

## game-chrome-contract

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-218 | game-chrome-contract | R2 results offer one return button with a label for the launch source | a1abf914 2026-11-22 | active | `scripts/check-game-chrome-contract.test.mjs` R2 results offer one return button with a label for the launch source |

## game-spotlight-tour

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-219 | game-spotlight-tour | every game workspace ships a bilingual spotlight tutorial | 85e29d6d 2026-11-19, 6fdf0a4c 2026-09-10, 886f6364 2026-09-11, e7f29bf5 2026-10-07, f2497270 2026-10-07 | active | `scripts/check-game-spotlight-tour.test.mjs` every game workspace ships a bilingual spotlight tutorial |

## antisaccade

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-220 | antisaccade | Antisaccade keeps the original arrow time, counted items and 22 practice items | 993c4248 2026-10-23 | active | `scripts/check-antisaccade-game.test.mjs` Antisaccade keeps the original arrow time, counted items and 22 practice items |
| UX-221 | antisaccade | each item shows the cross, the square, the arrow and the mask; answers stay open through the mask | 993c4248 2026-10-23 | active | `scripts/check-antisaccade-game.test.mjs` each item shows the cross, the square, the arrow and the mask; answers stay open through the mask |
| UX-222 | antisaccade | pause keeps completed items and restarts the interrupted arrow with a fresh clock | 55be7241 2026-11-16 | active | `scripts/check-antisaccade-game.test.mjs` pause keeps completed items and restarts the interrupted arrow with a fresh clock |

## asteroid-shield

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-223 | asteroid-shield | pausing freezes objects, elapsed time and pointer input until resumed | ef8ce53e 2026-11-16 | active | `scripts/check-asteroid-shield-migration.test.mjs` pausing freezes objects, elapsed time and pointer input until resumed |
| UX-224 | asteroid-shield | pause stops the renderer ticker and feedback immediately | ef8ce53e 2026-11-16 | active | `scripts/check-asteroid-shield-migration.test.mjs` pause stops the renderer ticker and feedback immediately |
| UX-225 | asteroid-shield | interceptions and ship damage emit positioned feedback without changing records or gameplay randomness | 357ff7b3 2026-11-02 | active | `scripts/check-asteroid-shield-migration.test.mjs` interceptions and ship damage emit positioned feedback without changing records or gameplay randomness |
| UX-226 | asteroid-shield | pixel feedback respects reduced motion at entry and immediately when the preference changes | 357ff7b3 2026-11-02 | active | `scripts/check-asteroid-shield-migration.test.mjs` pixel feedback respects reduced motion at entry and immediately when the preference changes |
| UX-227 | asteroid-shield | feedback is capped at eight, scales with asteroid size, protects targets and finishes within a second | 357ff7b3 2026-11-02 | active | `scripts/check-asteroid-shield-migration.test.mjs` feedback is capped at eight, scales with asteroid size, protects targets and finishes within a second |
| UX-228 | asteroid-shield | blur, hidden documents, pause, resize and disposal discard all feedback and prevent stale playback | 357ff7b3 2026-11-02 | active | `scripts/check-asteroid-shield-migration.test.mjs` blur, hidden documents, pause, resize and disposal discard all feedback and prevent stale playback |
| UX-229 | asteroid-shield | gameplay plays a falling cue once per newly spawned meteor and leaves energy rocks silent | 15181cbf 2026-10-13 | active | `scripts/check-asteroid-shield-migration.test.mjs` gameplay plays a falling cue once per newly spawned meteor and leaves energy rocks silent |
| UX-230 | asteroid-shield | live HUD reports damage, energy recovery and the same countdown used to finish training | 56bfc8c9 2026-10-13 | active | `scripts/check-asteroid-shield-migration.test.mjs` live HUD reports damage, energy recovery and the same countdown used to finish training |
| UX-231 | asteroid-shield | mouse and touch pointer X move the shield horizontally, ignoring Y and clamping both edges | 34396067 2026-10-09, 59f5486b 2026-07-20 | active | `scripts/check-asteroid-shield-migration.test.mjs` mouse and touch pointer X move the shield horizontally, ignoring Y and clamping both edges |
| UX-232 | asteroid-shield | asteroid settings preserve the old defaults, presets, boundaries and runtime conversion | ef19dbc1 2026-10-09 | active | `scripts/check-asteroid-shield-migration.test.mjs` asteroid settings preserve the old defaults, presets, boundaries and runtime conversion |
| UX-233 | asteroid-shield | mobile touch layout for asteroid-shield | 523fb106 2026-11-26 | active | `scripts/check-asteroid-shield-migration.test.mjs` mobile touch layout for asteroid-shield |
| UX-234 | asteroid-shield | spotlight panel clears asteroid images in a short desktop viewport | 250dbde4 2026-11-27 | active | `scripts/check-asteroid-shield-migration.test.mjs` spotlight panel clears asteroid images in a short desktop viewport |

## attention-network-task

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-235 | attention-network-task | ANT keeps the original window and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-attention-network-task-game.test.mjs` ANT keeps the original window and length, and practice can be turned off |
| UX-236 | attention-network-task | each block holds every cue, position, flanker type and direction once; practice keeps the original mix | fd6fd951 2026-10-22 | active | `scripts/check-attention-network-task-game.test.mjs` each block holds every cue, position, flanker type and direction once; practice keeps the original mix |
| UX-237 | attention-network-task | each item has a random 400 to 1599 ms fixation, a 100 ms cue and a 400 ms fixation, padded to 3.5 s | fd6fd951 2026-10-22 | active | `scripts/check-attention-network-task-game.test.mjs` each item has a random 400 to 1599 ms fixation, a 100 ms cue and a 400 ms fixation, padded to 3.5 s |
| UX-238 | attention-network-task | pause discards the active item and resumes with a fresh response clock | 193cb648 2026-11-16 | active | `scripts/check-attention-network-task-game.test.mjs` pause discards the active item and resumes with a fresh response clock |
| UX-239 | attention-network-task | the summary keeps the original fields and adds alerting, orienting and conflict differences from correct items | fd6fd951 2026-10-22 | active | `scripts/check-attention-network-task-game.test.mjs` the summary keeps the original fields and adds alerting, orienting and conflict differences from correct items |

## attentional-blink

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-240 | attentional-blink | attentional blink settings keep lags balanced and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-attentional-blink-game.test.mjs` attentional blink settings keep lags balanced and reject values outside each range |
| UX-241 | attentional-blink | the stream shows each item at its planned time without drift, then blanks and hands over to the answers | fd6fd951 2026-10-22 | active | `scripts/check-attentional-blink-game.test.mjs` the stream shows each item at its planned time without drift, then blanks and hands over to the answers |

## brake-reaction

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-242 | brake-reaction | spotlight follows layout changes and releases focus and listeners on every exit | 85e29d6d 2026-11-19 | active | `scripts/check-brake-reaction-tutorial.test.mjs` spotlight follows layout changes and releases focus and listeners on every exit |
| UX-243 | brake-reaction | both languages explain brake timing, controls, rounds and pausing at real scene targets | 85e29d6d 2026-11-19 | active | `scripts/check-brake-reaction-tutorial.test.mjs` both languages explain brake timing, controls, rounds and pausing at real scene targets |
| UX-244 | brake-reaction | Confirmation offers three actions, wraps focus in both directions, and exits to the launch entry on Escape. | 85e29d6d 2026-11-19, ef45f92d 2026-11-20, 5f92c905 2026-07-14 | active | `scripts/check-brake-reaction-tutorial.test.mjs` confirmation has three actions, wraps focus in both directions and returns on Escape |

## card-sorting

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-245 | card-sorting | resume restarts the unanswered card clock but preserves already recorded feedback | 662ca2ba 2026-11-16 | active | `scripts/check-card-sorting-game.test.mjs` resume restarts the unanswered card clock but preserves already recorded feedback |
| UX-246 | card-sorting | pausing freezes elapsed time and pending timers until resumed | 662ca2ba 2026-11-16 | active | `scripts/check-card-sorting-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-247 | card-sorting | card sorting settings default to six categories of six and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-card-sorting-game.test.mjs` card sorting settings default to six categories of six and reject values outside each range |

## complex-search

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-248 | complex-search | continuing during a break returns focus to its visible Stop button | 2fc661cd 2026-11-16 | active | `scripts/check-complex-search-game.test.mjs` continuing during a break returns focus to its visible Stop button |
| UX-249 | complex-search | pausing discards the active unanswered item and resumes with the same item and a fresh clock | 2fc661cd 2026-11-16 | active | `scripts/check-complex-search-game.test.mjs` pausing discards the active unanswered item and resumes with the same item and a fresh clock |
| UX-250 | complex-search | field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms | c0ab3d6b 2026-11-05 | active | `scripts/check-complex-search-game.test.mjs` field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms |
| UX-251 | complex-search | failed layout retries only on a size change for 1000 ms from the first failure | c0ab3d6b 2026-11-05 | active | `scripts/check-complex-search-game.test.mjs` failed layout retries only on a size change for 1000 ms from the first failure |
| UX-252 | complex-search | only trial one lead or target allows a silent block layout change | c0ab3d6b 2026-11-05 | active | `scripts/check-complex-search-game.test.mjs` only trial one lead or target allows a silent block layout change |
| UX-253 | complex-search | search settings use the published defaults and reject wrong types, off-step and out-of-range values | c6e5a219 2026-11-04 | active | `scripts/check-complex-search-game.test.mjs` search settings use the published defaults and reject wrong types, off-step and out-of-range values |
| UX-254 | complex-search | narrow fullscreen fields keep their edge grid cells when random placement needs a fallback | c6e5a219 2026-11-04 | active | `scripts/check-complex-search-game.test.mjs` narrow fullscreen fields keep their edge grid cells when random placement needs a fallback |
| UX-255 | complex-search | automatic next settings preserve size/count/distance in every pass and retry branch | c6e5a219 2026-11-04 | active | `scripts/check-complex-search-game.test.mjs` automatic next settings preserve size/count/distance in every pass and retry branch |
| UX-256 | complex-search | result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle | c6e5a219 2026-11-04 | active | `scripts/check-complex-search-game.test.mjs` result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle |

## conjunction-search

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-257 | conjunction-search | continuing during a break returns focus to its visible Stop button | 2fc661cd 2026-11-16 | active | `scripts/check-conjunction-search-game.test.mjs` continuing during a break returns focus to its visible Stop button |
| UX-258 | conjunction-search | pausing discards the active unanswered item and resumes with the same item and a fresh clock | 2fc661cd 2026-11-16 | active | `scripts/check-conjunction-search-game.test.mjs` pausing discards the active unanswered item and resumes with the same item and a fresh clock |
| UX-259 | conjunction-search | field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms | c0ab3d6b 2026-11-05 | active | `scripts/check-conjunction-search-game.test.mjs` field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms |
| UX-260 | conjunction-search | failed layout retries only on a size change for 1000 ms from the first failure | c0ab3d6b 2026-11-05 | active | `scripts/check-conjunction-search-game.test.mjs` failed layout retries only on a size change for 1000 ms from the first failure |
| UX-261 | conjunction-search | only trial one lead or target allows a silent block layout change | c0ab3d6b 2026-11-05 | active | `scripts/check-conjunction-search-game.test.mjs` only trial one lead or target allows a silent block layout change |
| UX-262 | conjunction-search | search settings use the published defaults and reject wrong types, off-step and out-of-range values | c6e5a219 2026-11-04 | active | `scripts/check-conjunction-search-game.test.mjs` search settings use the published defaults and reject wrong types, off-step and out-of-range values |
| UX-263 | conjunction-search | narrow fullscreen fields keep their edge grid cells when random placement needs a fallback | c6e5a219 2026-11-04 | active | `scripts/check-conjunction-search-game.test.mjs` narrow fullscreen fields keep their edge grid cells when random placement needs a fallback |
| UX-264 | conjunction-search | automatic next settings preserve size/count/distance in every pass and retry branch | c6e5a219 2026-11-04 | active | `scripts/check-conjunction-search-game.test.mjs` automatic next settings preserve size/count/distance in every pass and retry branch |
| UX-265 | conjunction-search | result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle | c6e5a219 2026-11-04 | active | `scripts/check-conjunction-search-game.test.mjs` result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle |
| UX-266 | conjunction-search | tutorial shows both distractor types and explains that colour and shape must match | c6e5a219 2026-11-04 | active | `scripts/check-conjunction-search-game.test.mjs` tutorial shows both distractor types and explains that colour and shape must match |

## connect4

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-267 | connect4 | pausing freezes elapsed time and pending timers until resumed | 5898373d 2026-11-16 | active | `scripts/check-connect4-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-268 | connect4 | Connect 4 keeps the original opponent choices and sound setting | 993c4248 2026-10-23 | active | `scripts/check-connect4-game.test.mjs` Connect 4 keeps the original opponent choices and sound setting |
| UX-269 | connect4 | the computer follows the original policy for each opponent setting | 993c4248 2026-10-23 | active | `scripts/check-connect4-game.test.mjs` the computer follows the original policy for each opponent setting |
| UX-270 | connect4 | the summary keeps the original fields and adds the draw flag and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-connect4-game.test.mjs` the summary keeps the original fields and adds the draw flag and the mean move time |

## continuous-performance

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-271 | continuous-performance | CPT settings default to the single-letter version and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-continuous-performance-game.test.mjs` CPT settings default to the single-letter version and reject values outside each range |
| UX-272 | continuous-performance | the X version shows the planned share of X letters and never two X in a row | fd6fd951 2026-10-22 | active | `scripts/check-continuous-performance-game.test.mjs` the X version shows the planned share of X letters and never two X in a row |
| UX-273 | continuous-performance | the run shows each letter for its display time and keeps the first press inside each letter window | fd6fd951 2026-10-22 | active | `scripts/check-continuous-performance-game.test.mjs` the run shows each letter for its display time and keeps the first press inside each letter window |
| UX-274 | continuous-performance | pause restarts the interrupted letter with a fresh clock and retains prior letters | 193cb648 2026-11-16 | active | `scripts/check-continuous-performance-game.test.mjs` pause restarts the interrupted letter with a fresh clock and retains prior letters |

## digit-span

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-275 | digit-span | pausing freezes digit presentation and excludes pause time from recall timing | 034ec586 2026-11-16 | active | `scripts/check-digit-span-game.test.mjs` pausing freezes digit presentation and excludes pause time from recall timing |
| UX-276 | digit-span | Digit span keeps the original digit time and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-digit-span-game.test.mjs` Digit span keeps the original digit time and length, and practice can be turned off |
| UX-277 | digit-span | each sequence shows its length for 1 s, a 1 s blank, then each digit for the set time with 200 ms between | fd6fd951 2026-10-22 | active | `scripts/check-digit-span-game.test.mjs` each sequence shows its length for 1 s, a 1 s blank, then each digit for the set time with 200 ms between |
| UX-278 | digit-span | the summary keeps the original fields and adds the longest correct length and accuracy per direction | fd6fd951 2026-10-22 | active | `scripts/check-digit-span-game.test.mjs` the summary keeps the original fields and adds the longest correct length and accuracy per direction |

## divided-attention

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-279 | divided-attention | divided attention settings default to two minutes and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-divided-attention-game.test.mjs` divided attention settings default to two minutes and reject values outside each range |
| UX-280 | divided-attention | sums have one right answer among three different options and never go below zero | fd6fd951 2026-10-22 | active | `scripts/check-divided-attention-game.test.mjs` sums have one right answer among three different options and never go below zero |
| UX-281 | divided-attention | tracking samples split time on the dot into stretches with and without a sum showing | fd6fd951 2026-10-22 | active | `scripts/check-divided-attention-game.test.mjs` tracking samples split time on the dot into stretches with and without a sum showing |
| UX-282 | divided-attention | resuming shifts the movement, deadline and active answer clocks by the pause duration | 193cb648 2026-11-16 | active | `scripts/check-divided-attention-game.test.mjs` resuming shifts the movement, deadline and active answer clocks by the pause duration |

## dots-and-boxes

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-283 | dots-and-boxes | pausing freezes elapsed time and pending timers until resumed | 5898373d 2026-11-16 | active | `scripts/check-dots-and-boxes-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-284 | dots-and-boxes | Dots and Boxes keeps the original board sizes and sound setting | 993c4248 2026-10-23 | active | `scripts/check-dots-and-boxes-game.test.mjs` Dots and Boxes keeps the original board sizes and sound setting |
| UX-285 | dots-and-boxes | the summary keeps the original fields and adds the draw flag, the board and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-dots-and-boxes-game.test.mjs` the summary keeps the original fields and adds the draw flag, the board and the mean move time |

## driving-rehab

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-286 | driving-rehab | driving interruption freezes pending lane-reset timers and excludes paused time | 2bc0d1b2 2026-11-16 | active | `scripts/check-driving-rehab-migration.test.mjs` driving interruption freezes pending lane-reset timers and excludes paused time |
| UX-287 | driving-rehab | wheel interruption pauses once and resumes only after the calibrated wheel returns | 2bc0d1b2 2026-11-16 | active | `scripts/check-driving-rehab-migration.test.mjs` wheel interruption pauses once and resumes only after the calibrated wheel returns |
| UX-288 | driving-rehab | overlapping hidden and manual pauses exclude each interval only once | 2bc0d1b2 2026-11-16 | active | `scripts/check-driving-rehab-migration.test.mjs` overlapping hidden and manual pauses exclude each interval only once |
| UX-289 | driving-rehab | driving retains original settings, validates enums and preserves the four control choices | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-migration.test.mjs` driving retains original settings, validates enums and preserves the four control choices |
| UX-290 | driving-rehab | original driving physics, input calibration, timing, map and model bytes remain intact | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-migration.test.mjs` original driving physics, input calibration, timing, map and model bytes remain intact |
| UX-291 | driving-rehab | mobile touch layout for driving-rehab | 523fb106 2026-11-26 | active | `scripts/check-driving-rehab-migration.test.mjs` mobile touch layout for driving-rehab |
| UX-292 | driving-rehab | driving spotlight teaches lane crossing, new inputs, controls and outcomes in both languages | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-tutorial.test.mjs` driving spotlight teaches lane crossing, new inputs, controls and outcomes in both languages |
| UX-293 | driving-rehab | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-294 | driving-rehab | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |
| UX-295 | driving-rehab | a tall explanation in a short viewport uses the larger free side and never covers the target | efa2a43d 2026-10-18 | active | `scripts/check-driving-rehab-tutorial.test.mjs` a tall explanation in a short viewport uses the larger free side and never covers the target |

## every-ball-response

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-296 | every-ball-response | pause stops the ticker and audio, cancels responses, and resume restarts input | 9fd5641a 2026-11-16 | active | `scripts/check-every-ball-response-game.test.mjs` pause stops the ticker and audio, cancels responses, and resume restarts input |
| UX-297 | every-ball-response | loss of the container fullscreen pauses play but normal completion does not reopen the panel | 9fd5641a 2026-11-16 | active | `scripts/check-every-ball-response-game.test.mjs` loss of the container fullscreen pauses play but normal completion does not reopen the panel |
| UX-298 | every-ball-response | paused ball exposure is discarded and a fresh response window excludes the pause | 9fd5641a 2026-11-16 | active | `scripts/check-every-ball-response-game.test.mjs` paused ball exposure is discarded and a fresh response window excludes the pause |
| UX-299 | every-ball-response | Every Ball keeps the Hub settings and brings back the input, fixation and sound options in its own form | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` Every Ball keeps the Hub settings and brings back the input, fixation and sound options in its own form |
| UX-300 | every-ball-response | each trial shows the fixation, a 900 ms ball, then feedback after the 1800 ms window or the response | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` each trial shows the fixation, a 900 ms ball, then feedback after the 1800 ms window or the response |
| UX-301 | every-ball-response | a sound is sorted by its dullest frame near peak loudness in the first 50 ms and timed from where it started | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` a sound is sorted by its dullest frame near peak loudness in the first 50 ms and timed from where it started |
| UX-302 | every-ball-response | a sound that starts inside the response window still counts after the window closes | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` a sound that starts inside the response window still counts after the window closes |
| UX-303 | every-ball-response | only well-formed pose and sound frames from the container reach the game | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` only well-formed pose and sound frames from the container reach the game |
| UX-304 | every-ball-response | leaving the game stops audio and the sensor, waits for the container to leave fullscreen, then exits | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` leaving the game stops audio and the sensor, waits for the container to leave fullscreen, then exits |
| UX-305 | every-ball-response | the camera or microphone is enabled windowed, and a fresh Start click enters fullscreen before the run | b6734cf2 2026-10-24, ff607dcb 2026-07-21 | active | `scripts/check-every-ball-response-game.test.mjs` the camera or microphone is enabled windowed, and a fresh Start click enters fullscreen before the run |
| UX-306 | every-ball-response | the ball sits where the legacy stage put it on wide, tall and short screens | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` the ball sits where the legacy stage put it on wide, tall and short screens |
| UX-307 | every-ball-response | spotlights cover the ball rules, the trial timing, the camera window or sound meter, the buttons and the progress bar | b6734cf2 2026-10-24 | active | `scripts/check-every-ball-response-game.test.mjs` spotlights cover the ball rules, the trial timing, the camera window or sound meter, the buttons and the progress bar |

## exploratory-saccade

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-308 | exploratory-saccade | field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms | c0ab3d6b 2026-11-05 | active | `scripts/check-exploratory-saccade-game.test.mjs` field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms |
| UX-309 | exploratory-saccade | failed layout retries only on a size change for 1000 ms from the first failure | c0ab3d6b 2026-11-05 | active | `scripts/check-exploratory-saccade-game.test.mjs` failed layout retries only on a size change for 1000 ms from the first failure |
| UX-310 | exploratory-saccade | only the first unstarted screen allows a silent layout change | c0ab3d6b 2026-11-05 | active | `scripts/check-exploratory-saccade-game.test.mjs` only the first unstarted screen allows a silent layout change |
| UX-311 | exploratory-saccade | a failed rebuild cannot start the first screen using its previous layout | c0ab3d6b 2026-11-05 | active | `scripts/check-exploratory-saccade-game.test.mjs` a failed rebuild cannot start the first screen using its previous layout |
| UX-312 | exploratory-saccade | each screen waits for deferred field preparation and cancellation prevents a late start | c0ab3d6b 2026-11-05 | active | `scripts/check-exploratory-saccade-game.test.mjs` each screen waits for deferred field preparation and cancellation prevents a late start |
| UX-313 | exploratory-saccade | settings offer only the published UI choices and reject invalid or fractional steps | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` settings offer only the published UI choices and reject invalid or fractional steps |
| UX-314 | exploratory-saccade | 48-degree viewing distance and physical symbol scale use the requested screen width | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` 48-degree viewing distance and physical symbol scale use the requested screen width |
| UX-315 | exploratory-saccade | device settings restore only known keys and reject invalid saved choices | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` device settings restore only known keys and reject invalid saved choices |
| UX-316 | exploratory-saccade | seeded screens change the digit and exclude it, I and O from distractors | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` seeded screens change the digit and exclude it, I and O from distractors |
| UX-317 | exploratory-saccade | the symbol layout is centred, so left and right (and top and bottom) cover the same area | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` the symbol layout is centred, so left and right (and top and bottom) cover the same area |
| UX-318 | exploratory-saccade | pause discards the interrupted screen and restarts it with a fresh clock | 2fc661cd 2026-11-16 | active | `scripts/check-exploratory-saccade-game.test.mjs` pause discards the interrupted screen and restarts it with a fresh clock |
| UX-319 | exploratory-saccade | pause preserves completed-screen feedback without advancing | 2fc661cd 2026-11-16 | active | `scripts/check-exploratory-saccade-game.test.mjs` pause preserves completed-screen feedback without advancing |
| UX-320 | exploratory-saccade | a resize while paused waits until continuing before changing the layout | 2fc661cd 2026-11-16 | active | `scripts/check-exploratory-saccade-game.test.mjs` a resize while paused waits until continuing before changing the layout |
| UX-321 | exploratory-saccade | mouse hover and any pointer activation mark once; hover of distractors and touch hover do nothing | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` mouse hover and any pointer activation mark once; hover of distractors and touch hover do nothing |
| UX-322 | exploratory-saccade | timeout outlines missed targets for 1500ms; complete screens show 600ms feedback | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` timeout outlines missed targets for 1500ms; complete screens show 600ms feedback |
| UX-323 | exploratory-saccade | only active search consumes the session, which ends after the current screen | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` only active search consumes the session, which ends after the current screen |
| UX-324 | exploratory-saccade | unlimited screens have no timeout; stop cancels timers and never saves | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` unlimited screens have no timeout; stop cancels timers and never saves |
| UX-325 | exploratory-saccade | an input after a delayed screen deadline cannot mark another target | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` an input after a delayed screen deadline cannot mark another target |
| UX-326 | exploratory-saccade | summary has exactly 12 numeric/null fields, interval means, completed-screen means and side comparisons | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` summary has exactly 12 numeric/null fields, interval means, completed-screen means and side comparisons |
| UX-327 | exploratory-saccade | game owns entry, metadata, UI lifecycle, tutorial on the same inert running view and analysis | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` game owns entry, metadata, UI lifecycle, tutorial on the same inert running view and analysis |
| UX-328 | exploratory-saccade | browser spec uses vision routing, visible settings and a browser-only clock fixture | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` browser spec uses vision routing, visible settings and a browser-only clock fixture |
| UX-329 | exploratory-saccade | browser clock fixture advances real game timers without a product-only setting and restores browser APIs | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` browser clock fixture advances real game timers without a product-only setting and restores browser APIs |
| UX-330 | exploratory-saccade | Hub accepts every setting through its unchanged sensitive-key filter | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` Hub accepts every setting through its unchanged sensitive-key filter |
| UX-331 | exploratory-saccade | anonymous Hub saving retains all seven confirmed settings and identical retry succeeds | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` anonymous Hub saving retains all seven confirmed settings and identical retry succeeds |
| UX-332 | exploratory-saccade | symbols do not reveal targets through tab navigation; Start, Stop and Escape remain available | c6e5a219 2026-11-04 | active | `scripts/check-exploratory-saccade-game.test.mjs` symbols do not reveal targets through tab navigation; Start, Stop and Escape remain available |

## flanker

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-333 | flanker | Flanker keeps the original answer limit and length, adds arrows and keeps the letter version | fd6fd951 2026-10-22 | active | `scripts/check-flanker-game.test.mjs` Flanker keeps the original answer limit and length, adds arrows and keeps the letter version |
| UX-334 | flanker | practice comes first with a break, and each item shows feedback without the row | fd6fd951 2026-10-22 | active | `scripts/check-flanker-game.test.mjs` practice comes first with a break, and each item shows feedback without the row |
| UX-335 | flanker | pausing discards the active unanswered item and resumes with the same item and a fresh clock | 930502c1 2026-11-16 | active | `scripts/check-flanker-game.test.mjs` pausing discards the active unanswered item and resumes with the same item and a fresh clock |

## gabor-patching

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-336 | gabor-patching | Gabor keeps the original three difficulty conditions and every parameter boundary | 77203f4a 2026-10-16 | active | `scripts/check-gabor-patching-migration.test.mjs` Gabor keeps the original three difficulty conditions and every parameter boundary |
| UX-337 | gabor-patching | Gabor renderer initialization during a pause stays frozen until continuation | 2bc0d1b2 2026-11-16 | active | `scripts/check-gabor-patching-migration.test.mjs` Gabor renderer initialization during a pause stays frozen until continuation |
| UX-338 | gabor-patching | Gabor started while already paused does not animate or count paused time | 2bc0d1b2 2026-11-16 | active | `scripts/check-gabor-patching-migration.test.mjs` Gabor started while already paused does not animate or count paused time |
| UX-339 | gabor-patching | aborting Gabor stops input and animation without producing a completed result, even after a pending renderer init | 77203f4a 2026-10-16 | active | `scripts/check-gabor-patching-migration.test.mjs` aborting Gabor stops input and animation without producing a completed result, even after a pending renderer init |
| UX-340 | gabor-patching | a renderer arriving after its display was removed leaves no callbacks or result | 77203f4a 2026-10-16 | active | `scripts/check-gabor-patching-migration.test.mjs` a renderer arriving after its display was removed leaves no callbacks or result |
| UX-341 | gabor-patching | mobile touch layout for gabor-patching | 523fb106 2026-11-26 | active | `scripts/check-gabor-patching-migration.test.mjs` mobile touch layout for gabor-patching |
| UX-342 | gabor-patching | Gabor tutorials explain growing patches, countdown and weighted scoring in both languages | 77203f4a 2026-10-16, 036bc67c 2026-10-17 | active | `scripts/check-gabor-patching-tutorial.test.mjs` Gabor tutorials explain growing patches, countdown and weighted scoring in both languages |
| UX-343 | gabor-patching | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | 77203f4a 2026-10-16 | active | `scripts/check-gabor-patching-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-344 | gabor-patching | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | 77203f4a 2026-10-16 | active | `scripts/check-gabor-patching-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |

## gesture-battler

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-345 | gesture-battler | paused combat ignores hand frames and removes the pause interval from clocks | ef8ce53e 2026-11-16 | active | `scripts/check-gesture-battler-migration.test.mjs` paused combat ignores hand frames and removes the pause interval from clocks |
| UX-346 | gesture-battler | gesture game owns configuration, tutorial, calibration, combat and complete results | e8cedc40 2026-10-09 | active | `scripts/check-gesture-battler-migration.test.mjs` gesture game owns configuration, tutorial, calibration, combat and complete results |
| UX-347 | gesture-battler | mobile touch layout for gesture-battler | 523fb106 2026-11-26 | active | `scripts/check-gesture-battler-migration.test.mjs` mobile touch layout for gesture-battler |
| UX-348 | gesture-battler | existing gesture settings and calibration remain available | e8cedc40 2026-10-09 | active | `scripts/check-gesture-battler-tutorial.test.mjs` existing gesture settings and calibration remain available |
| UX-349 | gesture-battler | Chinese and English tutorials explain camera, all calibration steps, holds and completion | e8cedc40 2026-10-09 | active | `scripts/check-gesture-battler-tutorial.test.mjs` Chinese and English tutorials explain camera, all calibration steps, holds and completion |
| UX-350 | gesture-battler | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | e8cedc40 2026-10-09 | active | `scripts/check-gesture-battler-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-351 | gesture-battler | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | e8cedc40 2026-10-09 | active | `scripts/check-gesture-battler-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |

## go-nogo

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-352 | go-nogo | Go/No-go keeps the original exposure and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-go-nogo-game.test.mjs` Go/No-go keeps the original exposure and length, and practice can be turned off |
| UX-353 | go-nogo | each block of ten holds exactly one hold-back square; practice shows five of each | fd6fd951 2026-10-22 | active | `scripts/check-go-nogo-game.test.mjs` each block of ten holds exactly one hold-back square; practice shows five of each |
| UX-354 | go-nogo | practice ends on a press with feedback; counted squares run on a fixed clock without feedback | fd6fd951 2026-10-22 | active | `scripts/check-go-nogo-game.test.mjs` practice ends on a press with feedback; counted squares run on a fixed clock without feedback |
| UX-355 | go-nogo | pause keeps completed squares and restarts the interrupted square with a fresh clock | 55be7241 2026-11-16 | active | `scripts/check-go-nogo-game.test.mjs` pause keeps completed squares and restarts the interrupted square with a fresh clock |

## hart-chart

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-356 | hart-chart | Hart clock excludes time spent paused while preserving elapsed time across resumes | 2bc0d1b2 2026-11-16 | active | `scripts/check-hart-chart-migration.test.mjs` Hart clock excludes time spent paused while preserving elapsed time across resumes |
| UX-357 | hart-chart | Hart settings preserve both original defaults, every size and the decoder count boundaries | f8f5ccb9 2026-10-18 | active | `scripts/check-hart-chart-migration.test.mjs` Hart settings preserve both original defaults, every size and the decoder count boundaries |
| UX-358 | hart-chart | Hart keeps the taught chart when starting after fullscreen, and cancels a late start without activity or results | ec740bf2 2026-10-18 | active | `scripts/check-hart-chart-migration.test.mjs` Hart keeps the taught chart when starting after fullscreen, and cancels a late start without activity or results |
| UX-359 | hart-chart | Hart exit waits for fullscreen cleanup before returning to Hub or standalone settings | f8f5ccb9 2026-10-18 | active | `scripts/check-hart-chart-migration.test.mjs` Hart exit waits for fullscreen cleanup before returning to Hub or standalone settings |
| UX-360 | hart-chart | mobile touch layout for hart-chart | 523fb106 2026-11-26 | active | `scripts/check-hart-chart-migration.test.mjs` mobile touch layout for hart-chart |
| UX-361 | hart-chart | automatic decoder dock follows orientation until a saved or player choice exists | 6cd243dc 2026-11-17 | active | `scripts/check-hart-chart-tutorial.test.mjs` automatic decoder dock follows orientation until a saved or player choice exists |
| UX-362 | hart-chart | dock orientation listeners stop overriding saved and keyboard choices and never save defaults | 6cd243dc 2026-11-17 | active | `scripts/check-hart-chart-tutorial.test.mjs` dock orientation listeners stop overriding saved and keyboard choices and never save defaults |
| UX-363 | hart-chart | tutorial placement preserves the target in narrow free regions | 6cd243dc 2026-11-17 | active | `scripts/check-hart-chart-tutorial.test.mjs` tutorial placement preserves the target in narrow free regions |
| UX-364 | hart-chart | Hart spotlights explain the chart, column-row decoding and tools in both languages and both scripts | fd835611 2026-10-19 | active | `scripts/check-hart-chart-tutorial.test.mjs` Hart spotlights explain the chart, column-row decoding and tools in both languages and both scripts |
| UX-365 | hart-chart | Hart tutorial renders the training chart, complete decoder and tools with the selected size and dock | ec740bf2 2026-10-18 | active | `scripts/check-hart-chart-tutorial.test.mjs` Hart tutorial renders the training chart, complete decoder and tools with the selected size and dock |
| UX-366 | hart-chart | decoder fields show [column,row] and name the column first for screen readers | fd835611 2026-10-19 | active | `scripts/check-hart-chart-tutorial.test.mjs` decoder fields show [column,row] and name the column first for screen readers |
| UX-367 | hart-chart | settings offer English letters or Chinese characters, and the choice reaches the summary | fd835611 2026-10-19 | active | `scripts/check-hart-chart-tutorial.test.mjs` settings offer English letters or Chinese characters, and the choice reaches the summary |
| UX-368 | hart-chart | the final confirmation is painted above the inert training scene | bf91b961 2026-10-19 | active | `scripts/check-hart-chart-tutorial.test.mjs` the final confirmation is painted above the inert training scene |
| UX-369 | hart-chart | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | f8f5ccb9 2026-10-18 | active | `scripts/check-hart-chart-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-370 | hart-chart | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | f8f5ccb9 2026-10-18 | active | `scripts/check-hart-chart-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |
| UX-371 | hart-chart | a tall explanation in a short viewport uses the larger free side and never covers the target | f8f5ccb9 2026-10-18 | active | `scripts/check-hart-chart-tutorial.test.mjs` a tall explanation in a short viewport uses the larger free side and never covers the target |
| UX-372 | hart-chart | the chart step constrains and scrolls its panel beside the bottom-docked chart | 6cd243dc 2026-11-17 | active | `scripts/check-hart-chart-tutorial.test.mjs` the chart step constrains and scrolls its panel beside the bottom-docked chart |

## hex

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-373 | hex | pausing freezes elapsed time and pending timers until resumed | 5898373d 2026-11-16 | active | `scripts/check-hex-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-374 | hex | Hex keeps the original board sizes and sound setting | 993c4248 2026-10-23 | active | `scripts/check-hex-game.test.mjs` Hex keeps the original board sizes and sound setting |
| UX-375 | hex | a chain of touching cells joins the player edges top to bottom and the computer edges left to right | 993c4248 2026-10-23 | active | `scripts/check-hex-game.test.mjs` a chain of touching cells joins the player edges top to bottom and the computer edges left to right |
| UX-376 | hex | a match ends when either side joins its edges, and shows that chain | 993c4248 2026-10-23 | active | `scripts/check-hex-game.test.mjs` a match ends when either side joins its edges, and shows that chain |
| UX-377 | hex | the summary keeps the original fields and adds the mean move time | 993c4248 2026-10-23 | active | `scripts/check-hex-game.test.mjs` the summary keeps the original fields and adds the mean move time |

## hex-schulte

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-378 | hex-schulte | hex Schulte settings default to two rings with centre checks and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-hex-schulte-game.test.mjs` hex Schulte settings default to two rings with centre checks and reject values outside each range |
| UX-379 | hex-schulte | pause preserves found numbers and excludes paused time from the round | 9fd5641a 2026-11-16 | active | `scripts/check-hex-schulte-game.test.mjs` pause preserves found numbers and excludes paused time from the round |
| UX-380 | hex-schulte | pause freezes a visible centre check and retains its remaining response time | 9fd5641a 2026-11-16 | active | `scripts/check-hex-schulte-game.test.mjs` pause freezes a visible centre check and retains its remaining response time |

## keep-track

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-381 | keep-track | pause freezes word timing and excludes the pause from answer time | 034ec586 2026-11-16 | active | `scripts/check-keep-track-game.test.mjs` pause freezes word timing and excludes the pause from answer time |
| UX-382 | keep-track | Keep Track keeps the original word time and nine counted blocks, and practice can be turned off | 993c4248 2026-10-23 | active | `scripts/check-keep-track-game.test.mjs` Keep Track keeps the original word time and nine counted blocks, and practice can be turned off |
| UX-383 | keep-track | the answer is the last word shown from each target category, and only a full set counts as correct | 993c4248 2026-10-23 | active | `scripts/check-keep-track-game.test.mjs` the answer is the last word shown from each target category, and only a full set counts as correct |
| UX-384 | keep-track | words follow a 0.5 s pause back to back, each for the set time, then the answer opens | 993c4248 2026-10-23 | active | `scripts/check-keep-track-game.test.mjs` words follow a 0.5 s pause back to back, each for the set time, then the answer opens |
| UX-385 | keep-track | mobile touch layout for keep-track | 523fb106 2026-11-26 | active | `scripts/check-keep-track-game.test.mjs` mobile touch layout for keep-track |

## letter-memory

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-386 | letter-memory | pause freezes letters and excludes the pause from recall time | 034ec586 2026-11-16 | active | `scripts/check-letter-memory-game.test.mjs` pause freezes letters and excludes the pause from recall time |
| UX-387 | letter-memory | Letter Memory keeps the original letter time and 12 counted sequences, and practice can be turned off | 993c4248 2026-10-23 | active | `scripts/check-letter-memory-game.test.mjs` Letter Memory keeps the original letter time and 12 counted sequences, and practice can be turned off |
| UX-388 | letter-memory | letters follow a 0.5 s pause back to back, each for the set time, then the keypad opens | 993c4248 2026-10-23 | active | `scripts/check-letter-memory-game.test.mjs` letters follow a 0.5 s pause back to back, each for the set time, then the keypad opens |
| UX-389 | letter-memory | mobile touch layout for letter-memory | 523fb106 2026-11-26 | active | `scripts/check-letter-memory-game.test.mjs` mobile touch layout for letter-memory |

## lights-out

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-390 | lights-out | pause freezes the elapsed clock and time limit until resumed | 5898373d 2026-11-16 | active | `scripts/check-lights-out-game.test.mjs` pause freezes the elapsed clock and time limit until resumed |
| UX-391 | lights-out | Lights Out keeps the original boards, scramble lengths, time limits and sound setting | 993c4248 2026-10-23 | active | `scripts/check-lights-out-game.test.mjs` Lights Out keeps the original boards, scramble lengths, time limits and sound setting |
| UX-392 | lights-out | a press flips the cell and the four cells touching it | 993c4248 2026-10-23 | active | `scripts/check-lights-out-game.test.mjs` a press flips the cell and the four cells touching it |
| UX-393 | lights-out | the summary keeps the original fields and adds the lights left and the mean press time | 993c4248 2026-10-23 | active | `scripts/check-lights-out-game.test.mjs` the summary keeps the original fields and adds the lights left and the mean press time |

## maze

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-394 | maze | pausing freezes elapsed time and pending timers until resumed | 5898373d 2026-11-16 | active | `scripts/check-maze-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-395 | maze | Maze keeps the original board sizes, time limits and sound setting | 993c4248 2026-10-23 | active | `scripts/check-maze-game.test.mjs` Maze keeps the original board sizes, time limits and sound setting |
| UX-396 | maze | moves through walls, off the board or to cells that do not touch yours are counted | 993c4248 2026-10-23 | active | `scripts/check-maze-game.test.mjs` moves through walls, off the board or to cells that do not touch yours are counted |
| UX-397 | maze | the summary keeps the original fields and adds the shortest route, the distance left and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-maze-game.test.mjs` the summary keeps the original fields and adds the shortest route, the distance left and the mean move time |

## memory-match

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-398 | memory-match | Memory Match keeps the original boards, letters, time limits and sound setting | 993c4248 2026-10-23 | active | `scripts/check-memory-match-game.test.mjs` Memory Match keeps the original boards, letters, time limits and sound setting |
| UX-399 | memory-match | the summary keeps the original fields and adds the mean think time | 993c4248 2026-10-23 | active | `scripts/check-memory-match-game.test.mjs` the summary keeps the original fields and adds the mean think time |
| UX-400 | memory-match | a found pair and a wrong pair each play their own sound, as in the original game | 993c4248 2026-10-23 | active | `scripts/check-memory-match-game.test.mjs` a found pair and a wrong pair each play their own sound, as in the original game |

## minesweeper

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-401 | minesweeper | pausing freezes elapsed time and pending timers until resumed | 5898373d 2026-11-16 | active | `scripts/check-minesweeper-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-402 | minesweeper | Minesweeper keeps the original densities, board sizes, mine counts, zoom range and sound setting | 993c4248 2026-10-23 | active | `scripts/check-minesweeper-game.test.mjs` Minesweeper keeps the original densities, board sizes, mine counts, zoom range and sound setting |
| UX-403 | minesweeper | opening a mine ends the game and shows every mine; opening every safe cell wins | 993c4248 2026-10-23 | active | `scripts/check-minesweeper-game.test.mjs` opening a mine ends the game and shows every mine; opening every safe cell wins |
| UX-404 | minesweeper | each action is a numeric row, and the summary keeps the original fields | 993c4248 2026-10-23 | active | `scripts/check-minesweeper-game.test.mjs` each action is a numeric row, and the summary keeps the original fields |
| UX-405 | minesweeper | mobile touch layout for minesweeper | 523fb106 2026-11-26 | active | `scripts/check-minesweeper-game.test.mjs` mobile touch layout for minesweeper |

## motor-cortex

UX-406 describes standalone settings. Lobby launches keep initial focus in the Hub dialog. The Hub forwards Escape to a supporting package. `scripts/motor-cortex-browser.mjs` checks the lobby and standalone exit destinations with `--stop`.

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-406 | motor-cortex | settings focus the drill select during layout before the menu is observable | ef8ce53e 2026-11-16 | active | `scripts/check-motor-cortex-migration.test.mjs` settings focus the drill select during layout before the menu is observable |
| UX-407 | motor-cortex | pause and results focus are set during layout before their screens are observable | ef8ce53e 2026-11-16 | active | `scripts/check-motor-cortex-migration.test.mjs` pause and results focus are set during layout before their screens are observable |
| UX-408 | motor-cortex | pause freezes the encounter clock and resumes the same target without a time jump | ef8ce53e 2026-11-16 | active | `scripts/check-motor-cortex-migration.test.mjs` pause freezes the encounter clock and resumes the same target without a time jump |
| UX-409 | motor-cortex | saved settings predating the firing line keep their choices and restore the default line | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` saved settings predating the firing line keep their choices and restore the default line |
| UX-410 | motor-cortex | approaching runners can be defeated and the next runner starts only after the 400 ms feedback window | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` approaching runners can be defeated and the next runner starts only after the 400 ms feedback window |
| UX-411 | motor-cortex | firing height appears in settings, confirmation and results; real scene uses the palm beam and cues | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` firing height appears in settings, confirmation and results; real scene uses the palm beam and cues |
| UX-412 | motor-cortex | the camera preview draws the selected line and emphasises a palm below it | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` the camera preview draws the selected line and emphasises a palm below it |
| UX-413 | motor-cortex | lowered or stale hands preserve a playing defeat one-shot while both loops stay paused | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` lowered or stale hands preserve a playing defeat one-shot while both loops stay paused |
| UX-414 | motor-cortex | tutorial enemy and its health bar clear the title on the road when they fit; short stages keep fitting | 103ed0e2 2026-11-14 | active | `scripts/check-motor-cortex-migration.test.mjs` tutorial enemy and its health bar clear the title on the road when they fit; short stages keep fitting |
| UX-415 | motor-cortex | motor tutorials explain every real target in both languages | 00f72842 2026-10-10 | active | `scripts/check-motor-cortex-tutorial.test.mjs` motor tutorials explain every real target in both languages |
| UX-416 | motor-cortex | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | 00f72842 2026-10-10 | active | `scripts/check-motor-cortex-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-417 | motor-cortex | Keep the tutorial explanation inside a small viewport. UX-868 replaces the original Escape shortcut for skipping the tour. | 00f72842 2026-10-10 | active | `scripts/check-motor-cortex-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |
| UX-868 | Official game keyboard controls | The 2026-12-21 owner decision adds a 500 ms guard. Escape pauses play, prompts and focuses Continue on the next press, then exits on confirmation. Continue clears the prompt. Other screens exit on one press. A pending result waits for save success and focuses Retry on failure. The [per-game tests](#ux-868-game-tests) cover all official games. | ef8ce53e 2026-11-16 | active | `scripts/check-game-chrome-contract.test.mjs` official R2 bridges negotiate Escape and acknowledge each new request before handling it |

## moving-card

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-418 | moving-card | moving-card releases a failed renderer and can retry initialization | 1339f196 2026-10-10 | active | `scripts/check-moving-card-migration.test.mjs` moving-card releases a failed renderer and can retry initialization |
| UX-419 | moving-card | moving card retains every original setting, boundary and calibrated millimeter conversion | 1339f196 2026-10-10 | active | `scripts/check-moving-card-migration.test.mjs` moving card retains every original setting, boundary and calibrated millimeter conversion |
| UX-420 | moving-card | pause discards the interrupted search and restarts the same target with a fresh clock | 2bc0d1b2 2026-11-16 | active | `scripts/check-moving-card-migration.test.mjs` pause discards the interrupted search and restarts the same target with a fresh clock |
| UX-421 | moving-card | a trial started or initialized while paused waits for continuation | 2bc0d1b2 2026-11-16 | active | `scripts/check-moving-card-migration.test.mjs` a trial started or initialized while paused waits for continuation |
| UX-422 | moving-card | every allowed card count renders all choices and a reachable target at all difficulty levels | 1339f196 2026-10-10 | active | `scripts/check-moving-card-migration.test.mjs` every allowed card count renders all choices and a reachable target at all difficulty levels |
| UX-423 | moving-card | card shapes and calibrated sizes retain the original gameplay geometry on desktop and phones, including resize | ae8f4f85 2026-10-12 | active | `scripts/check-moving-card-migration.test.mjs` card shapes and calibrated sizes retain the original gameplay geometry on desktop and phones, including resize |
| UX-424 | moving-card | aborting a trial removes movement, feedback, resize and input callbacks without producing a result | 1339f196 2026-10-10 | active | `scripts/check-moving-card-migration.test.mjs` aborting a trial removes movement, feedback, resize and input callbacks without producing a result |
| UX-425 | moving-card | the timeline passes the same validated settings to every actual jsPsych round | 1339f196 2026-10-10 | active | `scripts/check-moving-card-migration.test.mjs` the timeline passes the same validated settings to every actual jsPsych round |
| UX-426 | moving-card | mobile touch layout for moving-card | 523fb106 2026-11-26 | active | `scripts/check-moving-card-migration.test.mjs` mobile touch layout for moving-card |
| UX-427 | moving-card | moving card tutorials explain target, moving options, retries and rounds in both languages | 1339f196 2026-10-10 | active | `scripts/check-moving-card-tutorial.test.mjs` moving card tutorials explain target, moving options, retries and rounds in both languages |
| UX-428 | moving-card | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | 1339f196 2026-10-10 | active | `scripts/check-moving-card-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-429 | moving-card | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | 1339f196 2026-10-10 | active | `scripts/check-moving-card-tutorial.test.mjs` the tutorial leaves Escape to the game and keeps the explanation inside a small viewport |

## n-back

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-430 | n-back | pause repeats the interrupted letter with a fresh answer clock | 034ec586 2026-11-16 | active | `scripts/check-n-back-game.test.mjs` pause repeats the interrupted letter with a fresh answer clock |
| UX-431 | n-back | N-back keeps the original exposure and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-n-back-game.test.mjs` N-back keeps the original exposure and length, and practice can be turned off |
| UX-432 | n-back | a letter shows for the exposure time, the answer window is 2 s and a short blank separates letters | fd6fd951 2026-10-22 | active | `scripts/check-n-back-game.test.mjs` a letter shows for the exposure time, the answer window is 2 s and a short blank separates letters |
| UX-433 | n-back | the summary keeps the original fields and adds hit, false-alarm and per-delay accuracy | fd6fd951 2026-10-22 | active | `scripts/check-n-back-game.test.mjs` the summary keeps the original fields and adds hit, false-alarm and per-delay accuracy |

## number-letter

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-434 | number-letter | pausing discards the active unanswered item and resumes with the same item and a fresh clock | 662ca2ba 2026-11-16 | active | `scripts/check-number-letter-game.test.mjs` pausing discards the active unanswered item and resumes with the same item and a fresh clock |
| UX-435 | number-letter | Number-letter keeps the original deadline and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-number-letter-game.test.mjs` Number-letter keeps the original deadline and length, and practice can be turned off |
| UX-436 | number-letter | the summary keeps the original fields and adds single, mixed and switch results | fd6fd951 2026-10-22 | active | `scripts/check-number-letter-game.test.mjs` the summary keeps the original fields and adds single, mixed and switch results |

## oculomotor

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-437 | oculomotor | an untracked activity cannot display a previous session validation result | de9fab4d 2026-10-11 | active | `scripts/check-oculomotor-migration.test.mjs` an untracked activity cannot display a previous session validation result |
| UX-438 | oculomotor | eye practice retains every original setting, default and boundary in its own form | de9fab4d 2026-10-11, c3466ebb 2026-08-27, 41a4d236 2026-09-02 | active | `scripts/check-oculomotor-migration.test.mjs` eye practice retains every original setting, default and boundary in its own form |
| UX-439 | oculomotor | spotlight instructions identify target, directions, calibration and ending in both languages | de9fab4d 2026-10-11 | active | `scripts/check-oculomotor-migration.test.mjs` spotlight instructions identify target, directions, calibration and ending in both languages |
| UX-440 | oculomotor | settings summary and section badges inherit the interface typeface | 033f943a 2026-11-17 | active | `scripts/check-oculomotor-tutorial.test.mjs` settings summary and section badges inherit the interface typeface |
| UX-441 | oculomotor | Stop and the interrupt panel stay above the stimulus and validation stages | 033f943a 2026-11-17 | active | `scripts/check-oculomotor-tutorial.test.mjs` Stop and the interrupt panel stay above the stimulus and validation stages |
| UX-442 | oculomotor | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | de9fab4d 2026-10-11 | active | `scripts/check-oculomotor-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-443 | oculomotor | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | de9fab4d 2026-10-11 | active | `scripts/check-oculomotor-tutorial.test.mjs` The tutorial delegates Escape to the game and keeps the explanation inside a small viewport |

## pattern-memory

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-444 | pattern-memory | pause freezes the current board and excludes the pause from answer time | 034ec586 2026-11-16 | active | `scripts/check-pattern-memory-game.test.mjs` pause freezes the current board and excludes the pause from answer time |
| UX-445 | pattern-memory | pattern memory settings default to 30 adaptive trials and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-pattern-memory-game.test.mjs` pattern memory settings default to 30 adaptive trials and reject values outside each range |

## plus-minus

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-446 | plus-minus | resume clears a partial answer and restarts the same item only during an item | 662ca2ba 2026-11-16 | active | `scripts/check-plus-minus-game.test.mjs` resume clears a partial answer and restarts the same item only during an item |
| UX-447 | plus-minus | pausing freezes elapsed time and pending timers until resumed | 662ca2ba 2026-11-16 | active | `scripts/check-plus-minus-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |

## popout-search

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-448 | popout-search | continuing during a break returns focus to its visible Stop button | 2fc661cd 2026-11-16 | active | `scripts/check-popout-search-game.test.mjs` continuing during a break returns focus to its visible Stop button |
| UX-449 | popout-search | pausing discards the active unanswered item and resumes with the same item and a fresh clock | 2fc661cd 2026-11-16 | active | `scripts/check-popout-search-game.test.mjs` pausing discards the active unanswered item and resumes with the same item and a fresh clock |
| UX-450 | popout-search | field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms | c0ab3d6b 2026-11-05 | active | `scripts/check-popout-search-game.test.mjs` field settling waits for fullscreen and two stable frames, rejects promptly and caps at 1000 ms |
| UX-451 | popout-search | failed layout retries only on a size change for 1000 ms from the first failure | c0ab3d6b 2026-11-05 | active | `scripts/check-popout-search-game.test.mjs` failed layout retries only on a size change for 1000 ms from the first failure |
| UX-452 | popout-search | only trial one lead or target allows a silent block layout change | c0ab3d6b 2026-11-05 | active | `scripts/check-popout-search-game.test.mjs` only trial one lead or target allows a silent block layout change |
| UX-453 | popout-search | search settings use the published defaults and reject wrong types, off-step and out-of-range values | c6e5a219 2026-11-04 | active | `scripts/check-popout-search-game.test.mjs` search settings use the published defaults and reject wrong types, off-step and out-of-range values |
| UX-454 | popout-search | narrow fullscreen fields keep their edge grid cells when random placement needs a fallback | c6e5a219 2026-11-04 | active | `scripts/check-popout-search-game.test.mjs` narrow fullscreen fields keep their edge grid cells when random placement needs a fallback |
| UX-455 | popout-search | automatic next settings preserve size/count/distance in every pass and retry branch | c6e5a219 2026-11-04 | active | `scripts/check-popout-search-game.test.mjs` automatic next settings preserve size/count/distance in every pass and retry branch |
| UX-456 | popout-search | result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle | c6e5a219 2026-11-04 | active | `scripts/check-popout-search-game.test.mjs` result progression follows sending the confirmed config; source includes rest, glyphs and vision lifecycle |

## reaction-time

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-457 | reaction-time | Reaction time keeps the original settings: wait range, success target, time limit and sound | fd6fd951 2026-10-22 | active | `scripts/check-reaction-time-game.test.mjs` Reaction time keeps the original settings: wait range, success target, time limit and sound |
| UX-458 | reaction-time | the random wait keeps the original ranges for each setting | fd6fd951 2026-10-22 | active | `scripts/check-reaction-time-game.test.mjs` the random wait keeps the original ranges for each setting |
| UX-459 | reaction-time | interrupting a waiting or visible signal discards only the active attempt | 193cb648 2026-11-16 | active | `scripts/check-reaction-time-game.test.mjs` interrupting a waiting or visible signal discards only the active attempt |
| UX-460 | reaction-time | the summary keeps the original fields and adds the median, the fastest response and the spread | fd6fd951 2026-10-22 | active | `scripts/check-reaction-time-game.test.mjs` the summary keeps the original fields and adds the median, the fastest response and the spread |

## reading-training

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-461 | reading-training | reading keeps every original setting, default and boundary | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-migration.test.mjs` reading keeps every original setting, default and boundary |
| UX-462 | reading-training | reading timeline converts settings exactly as before and scores up to ten questions | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-migration.test.mjs` reading timeline converts settings exactly as before and scores up to ten questions |
| UX-463 | reading-training | an interrupted reading question restarts its response clock and removes pause listeners | 2bc0d1b2 2026-11-16 | active | `scripts/check-reading-training-migration.test.mjs` an interrupted reading question restarts its response clock and removes pause listeners |
| UX-464 | reading-training | real RSVP timing keeps the 3-2-1 countdown, batch size, display time and completion data | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-migration.test.mjs` real RSVP timing keeps the 3-2-1 countdown, batch size, display time and completion data |
| UX-465 | reading-training | pausing RSVP re-presents the interrupted text batch with a fresh display interval | 2bc0d1b2 2026-11-16 | active | `scripts/check-reading-training-migration.test.mjs` pausing RSVP re-presents the interrupted text batch with a fresh display interval |
| UX-466 | reading-training | RSVP initialized while paused waits before starting its countdown | 2bc0d1b2 2026-11-16 | active | `scripts/check-reading-training-migration.test.mjs` RSVP initialized while paused waits before starting its countdown |
| UX-467 | reading-training | the Stop control is layered above the RSVP and question surfaces | 2bc0d1b2 2026-11-16 | active | `scripts/check-reading-training-migration.test.mjs` the Stop control is layered above the RSVP and question surfaces |
| UX-468 | reading-training | stopping reading cancels timers and input without producing a result, even before the renderer arrives | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-migration.test.mjs` stopping reading cancels timers and input without producing a result, even before the renderer arrives |
| UX-469 | reading-training | reading tutorials explain the countdown and centre text, the configured pace and the questions in both languages | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-tutorial.test.mjs` reading tutorials explain the countdown and centre text, the configured pace and the questions in both languages |
| UX-470 | reading-training | spotlight follows targets and resize; finishing, skipping, back and disposal clean up | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-tutorial.test.mjs` spotlight follows targets and resize; finishing, skipping, back and disposal clean up |
| UX-471 | reading-training | The tutorial delegates Escape to the game and keeps its explanation inside a small viewport. | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-tutorial.test.mjs` The tutorial delegates Escape to the game and keeps the explanation inside a small viewport |
| UX-472 | reading-training | a tall explanation in a short viewport uses the larger free side and never covers the target | c329c5bd 2026-10-17 | active | `scripts/check-reading-training-tutorial.test.mjs` a tall explanation in a short viewport uses the larger free side and never covers the target |

## sart

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-473 | sart | SART settings keep the classic defaults and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-sart-game.test.mjs` SART settings keep the classic defaults and reject values outside each range |
| UX-474 | sart | every block of nine shows each digit once, so the skip digit stays rare and evenly spread | fd6fd951 2026-10-22 | active | `scripts/check-sart-game.test.mjs` every block of nine shows each digit once, so the skip digit stays rare and evenly spread |
| UX-475 | sart | the run shows each digit, masks it on time and records only the first press per digit | fd6fd951 2026-10-22 | active | `scripts/check-sart-game.test.mjs` the run shows each digit, masks it on time and records only the first press per digit |
| UX-476 | sart | pause keeps completed digits and restarts the interrupted digit on a fresh clock | 55be7241 2026-11-16 | active | `scripts/check-sart-game.test.mjs` pause keeps completed digits and restarts the interrupted digit on a fresh clock |

## schulte-grid

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-477 | schulte-grid | Schulte settings default to a 5 by 5 grid and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-schulte-grid-game.test.mjs` Schulte settings default to a 5 by 5 grid and reject values outside each range |
| UX-478 | schulte-grid | pause freezes the grid clock and ignores taps while preserving found numbers | 193cb648 2026-11-16 | active | `scripts/check-schulte-grid-game.test.mjs` pause freezes the grid clock and ignores taps while preserving found numbers |

## seagull-flight

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-479 | seagull-flight | flight clock freezes animation and crash timing while paused | 033f943a 2026-11-17 | active | `scripts/check-seagull-flight-game.test.mjs` flight clock freezes animation and crash timing while paused |
| UX-480 | seagull-flight | flight Stop remains above the countdown overlay | 033f943a 2026-11-17 | active | `scripts/check-seagull-flight-game.test.mjs` flight Stop remains above the countdown overlay |
| UX-481 | seagull-flight | settings: head or keyboard control, session length, turn reach, nod size, glide time and ring spacing | 079d2ccc 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` settings: head or keyboard control, session length, turn reach, nod size, glide time and ring spacing |
| UX-482 | seagull-flight | a 3 s countdown holds altitude and the clock, then the gull sinks faster the longer it does not flap and crashes into the sea | 079d2ccc 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` a 3 s countdown holds altitude and the clock, then the gull sinks faster the longer it does not flap and crashes into the sea |
| UX-483 | seagull-flight | head yaw places the gull across the lane, the keyboard glides it, and lost tracking freezes the clock and the height | 079d2ccc 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` head yaw places the gull across the lane, the keyboard glides it, and lost tracking freezes the clock and the height |
| UX-484 | seagull-flight | leaving the game stops audio and the camera, waits for the container to leave fullscreen, then exits | 079d2ccc 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` leaving the game stops audio and the camera, waits for the container to leave fullscreen, then exits |
| UX-485 | seagull-flight | head control turns the camera on windowed, then a fresh Start click enters fullscreen before the neutral position; keyboard play skips the camera | 079d2ccc 2026-10-24, 3d9f22a0 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` head control turns the camera on windowed, then a fresh Start click enters fullscreen before the neutral position; keyboard play skips the camera |
| UX-486 | seagull-flight | spotlights cover the flap, the glide toward the rings, the sea below and the flight HUD | 079d2ccc 2026-10-24 | active | `scripts/check-seagull-flight-game.test.mjs` spotlights cover the flap, the glide toward the rings, the sea below and the flight HUD |

## simon-says

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-487 | simon-says | Simon Says keeps the original target lengths, lives, timing and sound setting | 993c4248 2026-10-23, b379a12a 2026-07-28 | active | `scripts/check-simon-says-game.test.mjs` Simon Says keeps the original target lengths, lives, timing and sound setting |
| UX-488 | simon-says | the summary keeps the original fields and adds the longest correct sequence | 993c4248 2026-10-23 | active | `scripts/check-simon-says-game.test.mjs` the summary keeps the original fields and adds the longest correct sequence |
| UX-489 | simon-says | correct and wrong pads each play their own sound, and number keys press the pads | 993c4248 2026-10-23 | active | `scripts/check-simon-says-game.test.mjs` correct and wrong pads each play their own sound, and number keys press the pads |

## simon-task

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-490 | simon-task | Simon settings keep balanced defaults and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-simon-task-game.test.mjs` Simon settings keep balanced defaults and reject values outside each range |
| UX-491 | simon-task | every block of four shows each shape on each side once, so side never predicts the answer | fd6fd951 2026-10-22 | active | `scripts/check-simon-task-game.test.mjs` every block of four shows each shape on each side once, so side never predicts the answer |
| UX-492 | simon-task | pause preserves completed shapes and restarts the interrupted shape with a fresh clock | 55be7241 2026-11-16 | active | `scripts/check-simon-task-game.test.mjs` pause preserves completed shapes and restarts the interrupted shape with a fresh clock |

## sliding-puzzle

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-493 | sliding-puzzle | pausing freezes elapsed time and pending timers until resumed | 662ca2ba 2026-11-16 | active | `scripts/check-sliding-puzzle-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-494 | sliding-puzzle | Sliding Puzzle keeps the original boards, scramble lengths, time limits and sound setting | 993c4248 2026-10-23 | active | `scripts/check-sliding-puzzle-game.test.mjs` Sliding Puzzle keeps the original boards, scramble lengths, time limits and sound setting |
| UX-495 | sliding-puzzle | the summary keeps the original fields and adds the tiles out of place and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-sliding-puzzle-game.test.mjs` the summary keeps the original fields and adds the tiles out of place and the mean move time |

## spatial-span

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-496 | spatial-span | pause freezes square timing and excludes the pause from recall time | 034ec586 2026-11-16 | active | `scripts/check-spatial-span-game.test.mjs` pause freezes square timing and excludes the pause from recall time |
| UX-497 | spatial-span | Spatial span keeps the original square time, length and 5 by 5 board, with smaller boards and practice as options | fd6fd951 2026-10-22 | active | `scripts/check-spatial-span-game.test.mjs` Spatial span keeps the original square time, length and 5 by 5 board, with smaller boards and practice as options |
| UX-498 | spatial-span | each sequence shows its length for 1 s, a 1 s pause, the empty board for 1 s, then one square after another | fd6fd951 2026-10-22 | active | `scripts/check-spatial-span-game.test.mjs` each sequence shows its length for 1 s, a 1 s pause, the empty board for 1 s, then one square after another |
| UX-499 | spatial-span | the summary keeps the original fields and adds the longest correct length and accuracy per direction | fd6fd951 2026-10-22 | active | `scripts/check-spatial-span-game.test.mjs` the summary keeps the original fields and adds the longest correct length and accuracy per direction |

## stop-signal

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-500 | stop-signal | Stop-signal keeps the original window and length, and practice and the key guide are options | fd6fd951 2026-10-22 | active | `scripts/check-stop-signal-game.test.mjs` Stop-signal keeps the original window and length, and practice and the key guide are options |
| UX-501 | stop-signal | the stop signal shows at its delay for 500 ms, and a press does not end the item early | fd6fd951 2026-10-22 | active | `scripts/check-stop-signal-game.test.mjs` the stop signal shows at its delay for 500 ms, and a press does not end the item early |
| UX-502 | stop-signal | block feedback follows the original reminders for slow, missed, wrong and stop-balance problems | fd6fd951 2026-10-22 | active | `scripts/check-stop-signal-game.test.mjs` block feedback follows the original reminders for slow, missed, wrong and stop-balance problems |

## stroop

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-503 | stroop | Stroop keeps the original answer limit and length, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-stroop-game.test.mjs` Stroop keeps the original answer limit and length, and practice can be turned off |
| UX-504 | stroop | the trial timer runs lead screens, ends on an answer, shows feedback and times out a missing answer | fd6fd951 2026-10-22 | active | `scripts/check-stroop-game.test.mjs` the trial timer runs lead screens, ends on an answer, shows feedback and times out a missing answer |
| UX-505 | stroop | pause keeps completed items and restarts the interrupted item with a fresh answer clock | 55be7241 2026-11-16 | active | `scripts/check-stroop-game.test.mjs` pause keeps completed items and restarts the interrupted item with a fresh answer clock |

## sudoku

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-506 | sudoku | pausing freezes elapsed time and pending timers until resumed | 662ca2ba 2026-11-16 | active | `scripts/check-sudoku-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-507 | sudoku | Sudoku keeps the three original rule sets, blank counts, time limits and sound setting | 993c4248 2026-10-23, dce76413 2026-07-20, f8e9204d 2026-07-20 | active | `scripts/check-sudoku-game.test.mjs` Sudoku keeps the three original rule sets, blank counts, time limits and sound setting |
| UX-508 | sudoku | a tap past the largest number clears the cell, and 0 clears it from the keyboard | 993c4248 2026-10-23 | active | `scripts/check-sudoku-game.test.mjs` a tap past the largest number clears the cell, and 0 clears it from the keyboard |
| UX-509 | sudoku | the summary keeps the original fields and adds the blanks left and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-sudoku-game.test.mjs` the summary keeps the original fields and adds the blanks left and the mean move time |

## tic-tac-toe

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-510 | tic-tac-toe | pausing freezes elapsed time and pending timers until resumed | 662ca2ba 2026-11-16 | active | `scripts/check-tic-tac-toe-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-511 | tic-tac-toe | Tic Tac Toe keeps the original board choices and sound setting | 993c4248 2026-10-23 | active | `scripts/check-tic-tac-toe-game.test.mjs` Tic Tac Toe keeps the original board choices and sound setting |
| UX-512 | tic-tac-toe | the summary keeps the original fields and adds the draw flag, the line length and the mean move time | 993c4248 2026-10-23 | active | `scripts/check-tic-tac-toe-game.test.mjs` the summary keeps the original fields and adds the draw flag, the line length and the mean move time |
| UX-513 | tic-tac-toe | mobile touch layout for tic-tac-toe | 523fb106 2026-11-26 | active | `scripts/check-tic-tac-toe-game.test.mjs` mobile touch layout for tic-tac-toe |

## time-perception

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-514 | time-perception | the Stop control remains clickable above the first-item introduction | 2fc661cd 2026-11-16 | active | `scripts/check-time-perception-game.test.mjs` the Stop control remains clickable above the first-item introduction |
| UX-515 | time-perception | resume restarts an interrupted item but preserves a recorded answer | 2fc661cd 2026-11-16 | active | `scripts/check-time-perception-game.test.mjs` resume restarts an interrupted item but preserves a recorded answer |
| UX-516 | time-perception | time perception settings mix the three tasks by default and reject values outside each range | fd6fd951 2026-10-22 | active | `scripts/check-time-perception-game.test.mjs` time perception settings mix the three tasks by default and reject values outside each range |
| UX-517 | time-perception | each duration is shown for its planned time and then cleared | fd6fd951 2026-10-22 | active | `scripts/check-time-perception-game.test.mjs` each duration is shown for its planned time and then cleared |

## tongue-catch

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-518 | tongue-catch | pause excludes the interruption from tongue holds and calibration capture | 033f943a 2026-11-17 | active | `scripts/check-tongue-catch-game.test.mjs` pause excludes the interruption from tongue holds and calibration capture |
| UX-519 | tongue-catch | camera reconnection recalibrates before preserving the interrupted tongue session | 033f943a 2026-11-17 | active | `scripts/check-tongue-catch-game.test.mjs` camera reconnection recalibrates before preserving the interrupted tongue session |
| UX-520 | tongue-catch | tongue Stop remains at least 44 pixels high on short landscape screens | 033f943a 2026-11-17 | active | `scripts/check-tongue-catch-game.test.mjs` tongue Stop remains at least 44 pixels high on short landscape screens |
| UX-521 | tongue-catch | Tongue Catch keeps the Hub settings and brings back the growth, fall speed and spawn options in its own form | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` Tongue Catch keeps the Hub settings and brings back the growth, fall speed and spawn options in its own form |
| UX-522 | tongue-catch | the mouth point maps onto the stage the way the mirrored, cover-fitted camera image shows it | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` the mouth point maps onto the stage the way the mirrored, cover-fitted camera image shows it |
| UX-523 | tongue-catch | calibration captures rest, left and right for 1.9 s and at least 10 samples each, in order | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` calibration captures rest, left and right for 1.9 s and at least 10 samples each, in order |
| UX-524 | tongue-catch | leaving the game stops audio and the camera, waits for the container to leave fullscreen, then exits | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` leaving the game stops audio and the camera, waits for the container to leave fullscreen, then exits |
| UX-525 | tongue-catch | the camera is enabled windowed, and a fresh Start click enters fullscreen before calibration | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` the camera is enabled windowed, and a fresh Start click enters fullscreen before calibration |
| UX-526 | tongue-catch | spotlights cover calibration, the mouth and tongue, the apples and the progress bar | b6734cf2 2026-10-24 | active | `scripts/check-tongue-catch-game.test.mjs` spotlights cover calibration, the mouth and tongue, the apples and the progress bar |
| UX-527 | tongue-catch | Tongue Catch feedback is silent under reduced motion and cancels immediately when the preference changes | 357ff7b3 2026-11-02 | active | `scripts/check-tongue-catch-game.test.mjs` Tongue Catch feedback is silent under reduced motion and cancels immediately when the preference changes |
| UX-528 | tongue-catch | feedback maps scene positions through the CSS canvas size, protects content, and ends every effect within one second | 357ff7b3 2026-11-02 | active | `scripts/check-tongue-catch-game.test.mjs` feedback maps scene positions through the CSS canvas size, protects content, and ends every effect within one second |
| UX-529 | tongue-catch | blur, hidden pages, stop, and disposal discard feedback without replaying it | 357ff7b3 2026-11-02 | active | `scripts/check-tongue-catch-game.test.mjs` blur, hidden pages, stop, and disposal discard feedback without replaying it |
| UX-530 | tongue-catch | accepted movement transitions and caught apples trigger distinct feedback without changing the session | 357ff7b3 2026-11-02 | active | `scripts/check-tongue-catch-game.test.mjs` accepted movement transitions and caught apples trigger distinct feedback without changing the session |
| UX-531 | tongue-catch | feedback stays decorative, local, licensed, and wired to existing stop and completion paths | 357ff7b3 2026-11-02 | active | `scripts/check-tongue-catch-game.test.mjs` feedback stays decorative, local, licensed, and wired to existing stop and completion paths |

## tower-of-london

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-532 | tower-of-london | pausing freezes elapsed time and pending timers until resumed | 2fc661cd 2026-11-16 | active | `scripts/check-tower-of-london-game.test.mjs` pausing freezes elapsed time and pending timers until resumed |
| UX-533 | tower-of-london | Tower of London keeps the original time per problem, and practice can be turned off | fd6fd951 2026-10-22 | active | `scripts/check-tower-of-london-game.test.mjs` Tower of London keeps the original time per problem, and practice can be turned off |
| UX-534 | tower-of-london | the summary keeps the original fields and adds fewest-move solutions, extra moves, solving time, planning time and time-outs | fd6fd951 2026-10-22 | active | `scripts/check-tower-of-london-game.test.mjs` the summary keeps the original fields and adds fewest-move solutions, extra moves, solving time, planning time and time-outs |

## ufov

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-535 | ufov | stopping while UFOV is paused releases the pending trial without restarting it | 9fd5641a 2026-11-16 | active | `scripts/check-ufov-game.test.mjs` stopping while UFOV is paused releases the pending trial without restarting it |
| UX-536 | ufov | UFOV keeps every legacy setting, default, range and option in its own form | 1f8f1688 2026-10-23, dc22f719 2026-09-07 | active | `scripts/check-ufov-game.test.mjs` UFOV keeps every legacy setting, default, range and option in its own form |
| UX-537 | ufov | the canvas uses device pixels for its backing store and mask, and CSS pixels for drawing | 55c3ec09 2026-11-20, 7b68bf42 2026-07-19 | active | `scripts/check-ufov-game.test.mjs` the canvas uses device pixels for its backing store and mask, and CSS pixels for drawing |
| UX-538 | ufov | tutorial markers follow the canvas box and the scaled car in the selected ring slot | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` tutorial markers follow the canvas box and the scaled car in the selected ring slot |
| UX-539 | ufov | answer screens show icon-only vehicles, eight numbered directions and announced feedback | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` answer screens show icon-only vehicles, eight numbered directions and announced feedback |
| UX-540 | ufov | settings keep a native form with option cards, an eight-way compass and readouts | 55c3ec09 2026-11-20, 06d80402 2026-08-27, 1af2a56e 2026-09-07, df5f8160 2026-07-14, bdf8f775 2026-07-14 | active | `scripts/check-ufov-game.test.mjs` settings keep a native form with option cards, an eight-way compass and readouts |
| UX-541 | ufov | settings keep a direction selected, retain the formal ending in practice, and limit handheld activities | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` settings keep a direction selected, retain the formal ending in practice, and limit handheld activities |
| UX-542 | ufov | short and narrow viewports compact the UFOV tour with full-size navigation controls | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` short and narrow viewports compact the UFOV tour with full-size navigation controls |
| UX-543 | ufov | spotlights follow the phases for each activity, with distinct outer-car instructions | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` spotlights follow the phases for each activity, with distinct outer-car instructions |

## whack-a-mole

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-544 | whack-a-mole | pause freezes the target window and activity countdown | 9fd5641a 2026-11-16 | active | `scripts/check-whack-a-mole-game.test.mjs` pause freezes the target window and activity countdown |
| UX-545 | whack-a-mole | Target Click keeps the original boards, mole times, gaps, session lengths and sound setting | 993c4248 2026-10-23 | active | `scripts/check-whack-a-mole-game.test.mjs` Target Click keeps the original boards, mole times, gaps, session lengths and sound setting |
| UX-546 | whack-a-mole | the summary keeps the original fields and adds the best time, ducked moles and wrong taps | 993c4248 2026-10-23 | active | `scripts/check-whack-a-mole-game.test.mjs` the summary keeps the original fields and adds the best time, ducked moles and wrong taps |
| UX-547 | whack-a-mole | hits and misses each play their own sound, and taps use the pointer-down time | 993c4248 2026-10-23 | active | `scripts/check-whack-a-mole-game.test.mjs` hits and misses each play their own sound, and taps use the pointer-down time |
| UX-548 | whack-a-mole | hit, light dust and each fifth consecutive hit use the tapped DOM hole without touching match records | 357ff7b3 2026-11-02 | active | `scripts/check-whack-a-mole-game.test.mjs` hit, light dust and each fifth consecutive hit use the tapped DOM hole without touching match records |
| UX-549 | whack-a-mole | blur, hidden page, pause, resize, finish and disposal clear effects without replay | 357ff7b3 2026-11-02 | active | `scripts/check-whack-a-mole-game.test.mjs` blur, hidden page, pause, resize, finish and disposal clear effects without replay |
| UX-550 | whack-a-mole | the decorative canvas sits under target shapes, keeps star and X, and is wired only to accepted taps | 357ff7b3 2026-11-02 | active | `scripts/check-whack-a-mole-game.test.mjs` the decorative canvas sits under target shapes, keeps star and X, and is wired only to accepted taps |

## Driving

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-551 | Driving | quality settings give the road and mirrors enough pixels on desktop and retain mobile proportions | 2fd315ca 2026-10-31, 1d53afb6 2026-07-27 | active | `scripts/check-driving-pixel-view.test.mjs` quality settings give the road and mirrors enough pixels on desktop and retain mobile proportions |
| UX-552 | Driving | the driving view is a pixelated 2D canvas with no three.js or WebGL | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` the driving view is a pixelated 2D canvas with no three.js or WebGL |
| UX-553 | Driving | projection puts the road ahead at the centre and farther points closer to the horizon | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` projection puts the road ahead at the centre and farther points closer to the horizon |
| UX-554 | Driving | the first-person eye sits in the left seat of a left-hand-drive car | 91efe09a 2026-10-19, faff0e20 2026-07-15 | active | `scripts/check-driving-pixel-view.test.mjs` the first-person eye sits in the left seat of a left-hand-drive car |
| UX-555 | Driving | the cockpit has the wheel in front of the driver, two A-pillars and three mirrors | 91efe09a 2026-10-19, 541e30e7 2026-07-15 | active | `scripts/check-driving-pixel-view.test.mjs` the cockpit has the wheel in front of the driver, two A-pillars and three mirrors |
| UX-556 | Driving | on a phone the interior mirror hangs below the status panel at the top | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` on a phone the interior mirror hangs below the status panel at the top |
| UX-557 | Driving | the desktop navigation map leaves all three mirrors and the stop button visible | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` the desktop navigation map leaves all three mirrors and the stop button visible |
| UX-558 | Driving | the speedometer needle and readout follow the real speed | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` the speedometer needle and readout follow the real speed |
| UX-559 | Driving | mirrors look backwards and show a car behind on the side it really is | 91efe09a 2026-10-19, 924c2e9b 2026-07-15 | active | `scripts/check-driving-pixel-view.test.mjs` mirrors look backwards and show a car behind on the side it really is |
| UX-560 | Driving | vehicle sprites pick the view that faces the camera | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` vehicle sprites pick the view that faces the camera |
| UX-561 | Driving | the steering wheel image scales to fill the touch control | 91efe09a 2026-10-19, a5d2b1f0 2026-08-05 | active | `scripts/check-driving-pixel-view.test.mjs` the steering wheel image scales to fill the touch control |
| UX-562 | Driving | Space brakes like the brake key in both keyboard layouts | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` Space brakes like the brake key in both keyboard layouts |
| UX-563 | Driving | cars behind slow down for the player and pass in the next lane | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` cars behind slow down for the player and pass in the next lane |
| UX-564 | Driving | rear traffic starts behind the player and respawns behind once it is far away | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` rear traffic starts behind the player and respawns behind once it is far away |
| UX-565 | Driving | scooters collide with their own small footprint | 91efe09a 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` scooters collide with their own small footprint |
| UX-566 | Driving | a car the player bumps while changing lanes never pins it in place | 9e8c7413 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` a car the player bumps while changing lanes never pins it in place |
| UX-567 | Driving | a car left overlapping the player lets it drive away | 9e8c7413 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` a car left overlapping the player lets it drive away |
| UX-568 | Driving | a lane reset never puts the player inside another car | 9e8c7413 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` a lane reset never puts the player inside another car |
| UX-569 | Driving | ambient cars come back beyond the visible road, never in front of the player near the destination | 9e8c7413 2026-10-19 | active | `scripts/check-driving-pixel-view.test.mjs` ambient cars come back beyond the visible road, never in front of the player near the destination |
| UX-588 | Driving | Draw the driving scene with a 3D renderer. | 8882a8a6 2026-07-15 | superseded by UX-552 at 91efe09a |  |

## Runner

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-570 | Runner | self-contained standalone language reaches the package without accepting invalid embed parameters | 5660c037 2026-10-10 | active | `apps/usergamerunner/tests/gamehost.test.mjs` self-contained standalone language reaches the package without accepting invalid embed parameters |
| UX-571 | Runner | native standalone language entries and package documents retain offline caching while unknown queries bypass it | 5660c037 2026-10-10 | active | `apps/usergamerunner/tests/gamehost.test.mjs` native standalone language entries and package documents retain offline caching while unknown queries bypass it |
| UX-572 | Runner | standalone launcher loads settings.json defaults while Hub embed waits for platform settings | 1ca99f90 2026-09-01 | active | `apps/usergamerunner/tests/gamehost.test.mjs` standalone launcher loads settings.json defaults while Hub embed waits for platform settings |
| UX-573 | Runner | launcher health check retires an online revoked release | 83b1d6ca 2026-08-25 | active | `apps/usergamerunner/tests/gamehost.test.mjs` launcher health check retires an online revoked release |
| UX-574 | Runner | trusted consent is cancellable and late input loading cannot restart a closed game | e8cedc40 2026-10-09 | active | `apps/usergamerunner/tests/handTracking.test.mjs` trusted consent is cancellable and late input loading cannot restart a closed game |
| UX-575 | Runner | denial, disconnect and inference failure stop tracking and provide retryable errors | e8cedc40 2026-10-09 | active | `apps/usergamerunner/tests/handTracking.test.mjs` denial, disconnect and inference failure stop tracking and provide retryable errors |
| UX-576 | Runner | only camera sensor games place the container preview, inside the game frame | 0497235c 2026-10-23 | active | `apps/usergamerunner/tests/sensorInput.test.mjs` only camera sensor games place the container preview, inside the game frame |
| UX-577 | Runner | camera sensor games ask the container for fullscreen so the preview stays visible | 0497235c 2026-10-23 | active | `apps/usergamerunner/tests/sensorInput.test.mjs` camera sensor games ask the container for fullscreen so the preview stays visible |
| UX-578 | Runner | sensor broker asks consent per input, passes only the chosen input and discards late controllers | 0497235c 2026-10-23 | active | `apps/usergamerunner/tests/sensorInput.test.mjs` sensor broker asks consent per input, passes only the chosen input and discards late controllers |
| UX-579 | Runner | production-bundled launcher hands saved settings to the game and keeps confirmed settings | 00b894a1 2026-10-17 | active | `apps/usergamerunner/tests/settingsMemory.test.mjs` production-bundled launcher hands saved settings to the game and keeps confirmed settings |

## Progress

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-580 | Progress | Show icons with the two progress tiles. | f30f90f8 2026-12-03 | superseded by UX-002 at 7d98a009 |  |

## FAQ

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-581 | FAQ | Rename the FAQ page to health education. | f30f90f8 2026-12-03 | superseded by UX-004 at 7d98a009 |  |

## Lobby

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-582 | Lobby | Show previously played activities in a separate Continue row. | acee2fb3 2026-12-02 | superseded by UX-181 at 7d98a009 |  |
| UX-583 | Lobby | Constrain screenshot previews to a 2:1 frame and 148px maximum height. | acee2fb3 2026-12-02 | superseded by UX-184 at 7d98a009 |  |
| UX-584 | Lobby | Put a duplicate tour opener and guide anchor in the first-visit heading. | 2894fe82 2026-11-16 | superseded by UX-046 at f30f90f8 |  |
| UX-585 | Lobby | Show an equipment label for cards requiring no camera. | 2894fe82 2026-11-16 | superseded by UX-047 at f30f90f8 |  |

## Navigation

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-586 | Navigation | Offer five destinations including public activity pages. | 6d46d33a 2026-11-25 | superseded by UX-095 at 986093ec |  |
| UX-602 | Navigation | Show phone navigation labels alongside the icons. | 9bb7e130 2026-10-01 | superseded by UX-019 at f30f90f8 |  |

## Map

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-587 | Map | Publish the activity map as a public page. | 1195151b 2026-11-21 | superseded by UX-193 at 986093ec |  |

## Install guide

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-605 | Install guide | Show illustrated platform instructions with alternative text and source links for desktop, Firefox, iPhone and Android. | 3080587f 2026-07-26 | active | `scripts/check-uiux-decisions.test.mjs` UX-605 Install guide shows illustrated instructions for desktop, Firefox, iPhone and Android |

## Standalone PWA

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-589 | Standalone PWA | redirected precache responses remain usable for offline iframe navigation | ebcaa4a7 2026-09-14 | active | `scripts/check-official-game-navigation.test.mjs` redirected precache responses remain usable for offline iframe navigation |
| UX-590 | Standalone PWA | launcher falls back to its cached response offline and activation removes only obsolete game caches | ebcaa4a7 2026-09-14 | active | `scripts/check-official-game-navigation.test.mjs` launcher falls back to its cached response offline and activation removes only obsolete game caches |

## Training shell

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-591 | Training shell | the settings form displays Hub-owned text for validated permission reasons | a1abf914 2026-11-22, 8225cd9f 2026-10-23 | active | `scripts/check-embedded-training-message.test.mjs` the settings form displays Hub-owned text for validated permission reasons |
| UX-592 | Training shell | standalone games reopen their own configuration without browser history | 24997fbd 2026-09-09 | active | `scripts/check-embedded-training-message.test.mjs` standalone games reopen their own configuration without browser history |

## Progress downloads

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-593 | Progress downloads | privacy explains summary storage, private CSV archive and camera data in both languages | 37b5c6ea 2026-10-29, f2067282 2026-09-22, 9e0a07f6 2026-09-22 | active | `scripts/check-raw-data-ui.test.mjs` privacy explains summary storage, private CSV archive and camera data in both languages |
| UX-594 | Progress downloads | a gaze download 404 removes its control and explains archival without losing the summary | 37b5c6ea 2026-10-29 | active | `scripts/check-raw-data-ui.test.mjs` a gaze download 404 removes its control and explains archival without losing the summary |

## Game controls

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-595 | Game controls | all official game pointer targets have a real input surface | d6e17ec7 2026-09-12 | active | `scripts/check-game-input-layouts.test.mjs` all official game pointer targets have a real input surface |

## Page width history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-596 | Page width history | Limit the main content width to 1160px with 18px minimum side gutters. | aa9e044f 2026-07-02 | superseded by UX-597 at 96d4805e |  |
| UX-597 | Page width history | Use a 1280px container maximum. | 96d4805e 2026-07-02 | superseded by UX-598 at bb9fe109 |  |
| UX-598 | Page width history | Use a 1500px container maximum. | bb9fe109 2026-07-06 | superseded by UX-599 at b6ef36fb |  |
| UX-599 | Page width history | Use a 1600px container maximum. | b6ef36fb 2026-07-06 | superseded by UX-600 at 39781187 |  |
| UX-600 | Page width history | Use a 1540px page maximum. | 39781187 2026-07-24 | superseded by UX-001 at 7ef7d556 |  |

## Palette

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-601 | Palette | Keep the Hub light-only. | 2894fe82 2026-11-16 | superseded by UX-076 at 986093ec |  |

## Guide

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-603 | Guide | Limit guide paragraphs to 70 characters per line. | acee2fb3 2026-12-02 | superseded by UX-035 at f30f90f8 |  |

## Responsive accessibility

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-604 | Responsive accessibility | At 200% text zoom the Hub has no page-wide horizontal overflow at 320, 390, 768, 1024 and 1440 CSS pixels. | 73659e13 2026-11-19 | active | manual: Build the Hub and open the lobby and non-training pages in Brave at each listed width. Set text zoom to 200%, tab through controls and compare document scrollWidth with clientWidth. See AG-CI-07. |

## Ledger maintenance

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-000 | Ledger maintenance | Resolve active evidence and index UX-ID tests in both directions. | Working tree based on 7d98a009 | active | `scripts/check-uiux-ledger.test.mjs` UX-000 UI decision ledger resolves test names and indexes every UX-ID test |

## Training controls, results and sound

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-606 | Training panels | Use native headings in training panels and an explicit text weight of at least 700. | f51ee9ce 2026-11-20, 7a8845e1 2026-09-11 | active | `scripts/check-repo-policies.test.mjs` training panels retain native headings and a minimum explicit text weight of 700 |
| UX-607 | Shared styles | Hub and shared package CSS use theme tokens for colors | f51ee9ce 2026-11-20, ade161c9 2026-07-11 | active | `scripts/check-repo-policies.test.mjs` Hub and shared package CSS use theme tokens for colors |
| UX-608 | Public copy | public Hub strings use practice wording and keep private resumes out of copy | f51ee9ce 2026-11-20, 5bf8f3e2 2026-08-12 | active | `scripts/check-repo-policies.test.mjs` public Hub strings use practice wording and keep private resumes out of copy |
| UX-609 | Game settings | gesture-battler: strictness and hold time are sliders that show their value | 00b894a1 2026-10-17 | active | `scripts/check-r2-settings-controls.test.mjs` gesture-battler: strictness and hold time are sliders that show their value |
| UX-610 | Game settings | motor-cortex-rehab: target size and speed are sliders that show their value | 00b894a1 2026-10-17 | active | `scripts/check-r2-settings-controls.test.mjs` motor-cortex-rehab: target size and speed are sliders that show their value |
| UX-611 | Game settings | drawing-defense: only the inputs for the current choice are shown and HP accepts normal typing | 00b894a1 2026-10-17 | active | `scripts/check-r2-settings-controls.test.mjs` drawing-defense: only the inputs for the current choice are shown and HP accepts normal typing |
| UX-612 | Game settings | driving-rehab: settings use the same section cards and dropdowns as the other R2 games | 793cef6a 2026-10-18 | active | `scripts/check-r2-settings-controls.test.mjs` driving-rehab: settings use the same section cards and dropdowns as the other R2 games |
| UX-613 | Camera preview | the Hub places its own camera image where the game asks and enters fullscreen on its frame | 0497235c 2026-10-23 | active | `scripts/check-r2-sensor-host.test.mjs` the Hub places its own camera image where the game asks and enters fullscreen on its frame |
| UX-614 | Game sound | asteroid-shield: supplied tracks and triangle bass one octave higher play together in a complete 48-second loop | a25ab323 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: supplied tracks and triangle bass one octave higher play together in a complete 48-second loop |
| UX-615 | Game sound | asteroid-shield: a delayed browser clock skips expired notes and resumes on the shared timeline | a25ab323 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: a delayed browser clock skips expired notes and resumes on the shared timeline |
| UX-616 | Game sound | asteroid-shield: repeated percussion ticks do not double-trigger noise or suppress pitched chords | a25ab323 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: repeated percussion ticks do not double-trigger noise or suppress pitched chords |
| UX-617 | Game sound | asteroid-shield: falling meteors make a short descending midrange whoosh, with duplicate ticks coalesced | 15181cbf 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: falling meteors make a short descending midrange whoosh, with duplicate ticks coalesced |
| UX-618 | Game sound | asteroid-shield: damage and defeat retain bright descending alerts without overlapping duplicate damage | 51018eed 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: damage and defeat retain bright descending alerts without overlapping duplicate damage |
| UX-619 | Game sound | asteroid-shield: positive feedback coalesces simultaneous catches and all audio bypasses a mixer or limiter | 51018eed 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: positive feedback coalesces simultaneous catches and all audio bypasses a mixer or limiter |
| UX-620 | Game sound | asteroid-shield: returning to settings clears warning effects but results can finish the ending cue | 15181cbf 2026-10-13 | active | `scripts/check-r2-game-audio.test.mjs` asteroid-shield: returning to settings clears warning effects but results can finish the ending cue |
| UX-621 | Game sound | brake-reaction: contact severity cues remain distinct and mute releases every voice | 0470511f 2026-11-19 | active | `scripts/check-r2-game-audio.test.mjs` brake-reaction: contact severity cues remain distinct and mute releases every voice |
| UX-622 | Game chrome | Game chrome uses the primary, hover and tinted surface colors of its catalog category. | 930502c1 2026-11-16 | active | `scripts/check-game-chrome-contract.test.mjs` flanker: category theme and chrome CSS |
| UX-623 | Game chrome | Show a 3px category-color outline for keyboard focus on the results heading. | 930502c1 2026-11-16 | active | `scripts/check-game-chrome-contract.test.mjs` flanker: results heading has an appropriate focus indicator |
| UX-624 | Game chrome | Use the category accent on range inputs, checkboxes and radio buttons. | 930502c1 2026-11-16, b401cda6 2026-08-27 | active | `scripts/check-game-chrome-contract.test.mjs` flanker: settings controls use the category accent |
| UX-625 | Game chrome | Offer Continue and End activity in the modal pause panel. Continue returns focus to Stop. | 930502c1 2026-11-16 | active | `scripts/check-game-chrome-contract.test.mjs` flanker: settings and interrupt controls |
| UX-626 | Game chrome | Place priority results and save status before actions, and put secondary analysis inside disclosure details. Charts receive keyboard focus and announce selections. | 930502c1 2026-11-16, 0d6bc4f1 2026-09-13, 6523857f 2026-09-11 | active | `scripts/check-game-chrome-contract.test.mjs` flanker: result hierarchy and accessible chart |
| UX-627 | Results | Show selectable statistics, an accessible chart and localized round details in both languages. | 34396067 2026-10-09 | active | `scripts/check-r2-game-results.test.mjs` brake-reaction: results show statistics, an accessible chart and localized round details |
| UX-628 | Results | Paginate the chart and table together and return both to page one after a metric change. | 34396067 2026-10-09, 874a9e71 2026-09-13 | active | `scripts/check-r2-game-results.test.mjs` brake-reaction: chart and table paginate together and metric selection resets to the first page |
| UX-629 | Results | Distinguish missing values from numeric zero in the chart, statistics and table. | 34396067 2026-10-09 | active | `scripts/check-r2-game-results.test.mjs` brake-reaction: missing and zero values remain distinct in the chart, statistics and table |
| UX-630 | Training panels | Preserve the 1.15 training text scale, readable line heights and phone and tablet layouts. | ea350737 2026-09-11 | active | manual: Run the tablet and mobile Brave game checks registered under AG-UI-03 in scripts/repo-rules.json and inspect computed type size and overflow. |

## Catalog previews history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-631 | Catalog previews | UFOV lobby preview zooms into the direction ring | cc4f84a0 2026-12-02 | active | `scripts/check-uiux-decisions.test.mjs` UX-631 UFOV lobby preview zooms into the direction ring |
| UX-632 | Catalog previews | Motor cortex lobby preview captures a laser hit | 62c77fa3 2026-11-14 | active | `scripts/check-uiux-decisions.test.mjs` UX-632 Motor cortex lobby preview captures a laser hit |

## Account history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-633 | Account | The bilingual sign-in form offers Google sign-in | d9e7076d 2026-07-03 | active | `scripts/check-uiux-decisions.test.mjs` UX-633 The bilingual sign-in form offers Google sign-in |
| UX-835 | Account | Distinguish temporary, setup, database and Google sign-in failure messages | e1d453a3 2026-07-05 | active | `scripts/check-uiux-history-styles.test.mjs` UX-835 Distinguish temporary, setup, database and Google sign-in failure messages |

## Language history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-634 | Language | Hub language changes update the document language for assistive technology | d36f5590 2026-07-27, cb9b3c4b 2026-07-06 | active | `scripts/check-uiux-decisions.test.mjs` UX-634 Hub language changes update the document language for assistive technology |

## Developer portal history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-635 | Developer portal | Remove RehabBuilder links from Hub pages and instructions. | 1bef3cbd 2026-10-19 | active | `scripts/check-builder-retired.test.mjs` Hub pages and docs no longer mention or link to RehabBuilder |
| UX-649 | Developer portal | Provide a RehabBuilder link in the account menu. | 15ba574b 2026-09-29 | superseded by UX-635 at 1bef3cbd |  |

## UFOV history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-636 | UFOV | Offer downloads for the result files handed to the container. | 1ea4c6c1 2026-10-23 | active | `scripts/check-ufov-game.test.mjs` UFOV hands its result files to the container before the result and asks for downloads by name |
| UX-640 | UFOV | Use a three-column direction pad and show visible vehicle names beside the car and truck answer icons. | 1f8f1688 2026-10-23, 099b3502 2026-10-23 | superseded by UX-539 at 55c3ec09 |  |
| UX-764 | UFOV | Use a radial direction-answer pad. | 1a9cd832 2026-07-13 | superseded by UX-640 at 1f8f1688 |  |
| UX-778 | UFOV | Request native fullscreen at UFOV start | fff82cb6 2026-07-13 | active | `scripts/check-uiux-history-styles.test.mjs` UX-778 Request native fullscreen at UFOV start |
| UX-796 | UFOV | Cap the original DOM stimulus stage at 800px. | 33b1d0d4 2026-07-12 | superseded by UX-537 at 7b68bf42 |  |
| UX-797 | UFOV | Use the shared configuration dialog palette and card border on the standalone BrainTrainer settings page. | 0d318b21 2026-07-12 | superseded by UX-540 at 4691c525 |  |
| UX-801 | UFOV | Abort on user fullscreen exit but exempt programmatic exits. | c264e287 2026-07-19 | superseded by UX-625 at 9fd5641a |  |
| UX-833 | UFOV | Present a staircase with a 500ms starting exposure and 50ms downward steps after correct responses. | 55c3ec09 2026-11-20 | active | `scripts/check-ufov-game.test.mjs` the exposure staircase starts at 500 ms, steps down 50 ms per correct answer and up three steps per miss |
| UX-855 | UFOV | Include counts, accuracy and timing by direction in the results summary. | f1da166e 2026-09-07 | active | `scripts/check-ufov-game.test.mjs` UFOV results keep the legacy summary and round keys as bounded numbers |

## Brake reaction history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-637 | Brake reaction | Use four distinct rear car profiles with visible braking lamps. | ef45f92d 2026-11-20 | active | `apps/rehabtrainerhub/games/brake-reaction/brake.test.mjs` canvas cars provide four distinct rear profiles with valid lamp rectangles |
| UX-638 | Brake reaction | Draw a full-width road behind the reserved target row. | 6a12eca9 2026-11-19 | active | `apps/rehabtrainerhub/games/brake-reaction/brake.test.mjs` full-width road sits behind a grid with a reserved target row |

## Driving history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-639 | Driving | Preselect a first-time player’s control method from the device. | ba142c76 2026-10-19 | active | `scripts/check-driving-rehab-core.test.mjs` first-time players start on the control method their device is using |
| UX-771 | Driving | Cycle through chase, hood and cockpit cameras with C or V. | 050bfadd 2026-07-14 | superseded by UX-552 at 15a6ce87 |  |
| UX-772 | Driving | Offer first- and third-person camera modes. | 15a6ce87 2026-07-15 | superseded by UX-552 at 91efe09a |  |
| UX-774 | Driving | Support a touch control mode independent of keyboard and wheel input. | 00c31a75 2026-07-26 | active | `scripts/check-driving-rehab-core.test.mjs` control modes follow the keyboard, wheel, and touch capability matrix |
| UX-826 | Driving | Draw the urban street scene with the Taipei route geometry and scenery in Three.js. | 6aedfdb1 2026-07-15, 5eb5802a 2026-07-15, 6a0ec3df 2026-07-15 | superseded by UX-552 at 91efe09a |  |
| UX-827 | Driving | Change scene fog range according to driving difficulty. | 844c4442 2026-07-15 | superseded by UX-552 at 91efe09a |  |
| UX-828 | Driving | Run the legacy 3D renderer with a stable pixel ratio of one after resizing. | 07e0af41 2026-07-19 | superseded by UX-551 at 91efe09a |  |
| UX-829 | Driving | Measure warmup frames and downgrade rearview rendering quality for slow devices. | 84e9d265 2026-07-26, 3e20b64a 2026-07-26 | superseded by UX-551 at 91efe09a |  |
| UX-830 | Driving | Render throttle and brake as non-selectable HTML touch controls. | fd44c742 2026-08-02 | superseded by UX-552 at 91efe09a |  |
| UX-831 | Driving | Orient the camera along vehicle forward and preserve the world-up direction. | 9386d64e 2026-07-15, faff0e20 2026-07-15 | active | `scripts/check-driving-rehab-core.test.mjs` camera always faces vehicle-forward with a fixed world-up vector |
| UX-837 | Driving | Allow 500ms off lane before the 90ms blackout and 120ms reset hold | de776e6e 2026-07-17 | active | `scripts/check-uiux-history-styles.test.mjs` UX-837 Allow 500ms off lane before the 90ms blackout and 120ms reset hold |
| UX-838 | Driving | Blend driving route turns across 14 metres | 44a5399a 2026-07-18 | active | `scripts/check-uiux-history-styles.test.mjs` UX-838 Blend driving route turns across 14 metres |
| UX-839 | Driving | Use a 2m wide and 4.5m long player vehicle footprint | 12a44e86 2026-07-18 | active | `scripts/check-uiux-history-styles.test.mjs` UX-839 Use a 2m wide and 4.5m long player vehicle footprint |
| UX-846 | Driving | Show Three.js street signs and turn arrows in the Taipei road scene. | a0ceb286 2026-07-15, e4c00989 2026-07-15, 568f1150 2026-07-15 | superseded by UX-552 at 91efe09a |  |
| UX-847 | Driving | Aim the first-person camera forward by 0.45m at a height of 2.05m. | 08ee94c2 2026-08-01 | superseded by UX-554 at 91efe09a |  |

## Catalog history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-641 | Catalog | Wrap the module grid at a 450px card minimum that shrinks only for narrower containers. | a535573d 2026-11-26 | superseded by UX-070 at acee2fb3 |  |
| UX-645 | Catalog | Reserve a fixed 190px height for the card preview. | db2d0d68 2026-09-07 | superseded by UX-184 at 7ef7d556 |  |
| UX-755 | Catalog | Omit separate count badges from the official and developer library headings | 98675588 2026-09-07 | active | `scripts/check-uiux-history-styles.test.mjs` UX-755 Omit separate count badges from the official and developer library headings |
| UX-757 | Catalog | Show gameplay preview images for official activities. | 71726b94 2026-07-27 | active | `scripts/check-game-catalog-metadata.test.mjs` every official Hub preview has a matching gameplay capture |
| UX-759 | Catalog | Use a labelled image placeholder while activity screenshots are unavailable. | 1397d435 2026-07-24 | superseded by UX-757 at 71726b94 |  |
| UX-762 | Catalog | Color category cards and recent cards blue for motor, green for vision, brown for brain and purple for mouth. | 41c2f937 2026-07-25 | superseded by UX-622 at cac078eb |  |

## Lobby history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-642 | Lobby | Place similar activities in a separate recommendations section. | 9e57c9d0 2026-11-21 | superseded by UX-178 at cfce31ff |  |
| UX-643 | Lobby | Use compact horizontal cards in the Continue row. | 9179864a 2026-12-02 | superseded by UX-181 at 7d98a009 |  |

## Typography history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-644 | Typography | Balance headings across lines. | a239ec69 2026-08-27 | superseded by UX-036 at b05c70f7 |  |
| UX-753 | Typography | Prefer Noto Sans TC for Hub body text | e9fbe33d 2026-08-05 | active | `scripts/check-uiux-history-styles.test.mjs` UX-753 Prefer Noto Sans TC for Hub body text |

## Navigation history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-646 | Navigation | Open a public activity detail page with activity tags and permission information. | d6c29847 2026-11-25 | superseded by UX-193 at 986093ec |  |
| UX-648 | Navigation | Show Games as a fifth public navigation destination. | 9be19451 2026-08-17 | superseded by UX-095 at fc5c1cfe |  |
| UX-652 | Navigation | Link the top navigation to the videos page. | 339de98a 2026-07-05 | superseded by UX-860 at 39781187 |  |
| UX-760 | Navigation | Offer Programs, Care, Education, Links and Submit in the portal header. | da5761b6 2026-07-04 | superseded by UX-860 at 39781187 |  |

## FAQ history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-647 | FAQ | Show individual Blogger articles on the education page. | 5a1cb04e 2026-10-29 | superseded by UX-182 at 330b7581 |  |

## Home history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-650 | Home | Group the original portal entry points by the visitor’s practice question. | c8f7382c 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-651 | Home | Show a tool-selection illustration and a first-use companion prompt on the portal home. | 78e031a6 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-653 | Home | Offer standard, large and extra font-size choices in the original portal. | 8f61259f 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-761 | Home | Tint the MouthTrainer portal logo for dark mode and invert it in contrast mode. | 5f822c2e 2026-07-23 | superseded by UX-859 at 39781187 |  |
| UX-768 | Home | Show a trainer device logo up to 96px wide on the portal illustration. | b675b409 2026-07-05 | superseded by UX-070 at 0b403327 |  |
| UX-769 | Home | Use a 44px SVG logo in the original portal header. | 87f8c20d 2026-07-08 | superseded by UX-858 at 39781187 |  |
| UX-770 | Home | Show a 44px raster logo in the original header. | c3b9259d 2026-07-03 | superseded by UX-769 at 87f8c20d |  |

## Theme history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-654 | Theme | Provide a separate black high-contrast theme in the original portal. | b7d27d2c 2026-07-06 | superseded by UX-076 at 39781187 |  |

## Hub styles history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-655 | Hub styles | Use `font-weight: 500` for `body`. | 39781187 2026-07-24 | active | `scripts/check-uiux-history-styles.test.mjs` UX-655 Hub styles body font-weight |
| UX-656 | Hub styles | Use `font-weight: var(--fw-regular)` for `body`. | 905ed0f5 2026-07-03 | superseded by UX-655 at 39781187 |  |
| UX-657 | Hub styles | Use `font-weight: var(--fw-medium)` for `body`. | 9102bd66 2026-07-03 | superseded by UX-656 at 905ed0f5 |  |
| UX-658 | Hub styles | Use `font-weight: 700` for `h1`. | 39781187 2026-07-24 | active | `scripts/check-uiux-history-styles.test.mjs` UX-658 Hub styles h1 font-weight |
| UX-659 | Hub styles | Use `font-weight: var(--fw-bold)` for `h1`. | ba1c7092 2026-07-03 | superseded by UX-658 at 39781187 |  |
| UX-671 | Hub styles | Use `width: min(100%, var(--page-max))` for `.hub-footer-inner`. | f30f90f8 2026-12-03 | active | `scripts/check-uiux-history-styles.test.mjs` UX-671 Hub styles .hub-footer-inner width |
| UX-672 | Hub styles | Use `width: min(var(--page-max), calc(100% - 56px))` for `.hub-footer-inner`. | 94e89ffa 2026-07-24 | superseded by UX-671 at f30f90f8 |  |
| UX-673 | Hub styles | Use `border-radius: var(--radius-xl)` for `.account-popover`. | 2894fe82 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-673 Hub styles .account-popover border-radius |
| UX-674 | Hub styles | Use `border-radius: calc(var(--radius) * 2)` for `.account-popover`. | 1397d435 2026-07-24 | superseded by UX-673 at 2894fe82 |  |
| UX-675 | Hub styles | Use `color: var(--text-subtle)` for `.about-site-section p:last-child`. | f30f90f8 2026-12-03 | active | `scripts/check-uiux-history-styles.test.mjs` UX-675 Hub styles .about-site-section p:last-child color |
| UX-676 | Hub styles | Use `color: var(--text-muted)` for `.about-site-section p:last-child`. | 98ac042e 2026-07-24 | superseded by UX-675 at f30f90f8 |  |
| UX-677 | Hub styles | Use `gap: 8px` for `.education-article-meta`. | a1d23ee3 2026-10-19 | superseded by UX-182 at 330b7581 |  |
| UX-678 | Hub styles | Use `gap: 12px` for `.education-article-meta`. | 3878b587 2026-07-24 | superseded by UX-677 at a1d23ee3 |  |
| UX-679 | Hub styles | Use `width: 32px` for `.account-avatar`. | 7ef7d556 2026-11-02 | active | `scripts/check-uiux-history-styles.test.mjs` UX-679 Hub styles .account-avatar width |
| UX-680 | Hub styles | Use `width: 100%` for `.account-avatar`. | 975a0d89 2026-07-25 | superseded by UX-679 at 7ef7d556 |  |
| UX-681 | Hub styles | Use `width: 100vw` for `.training-overlay`. | 01d32208 2026-07-28 | active | `scripts/check-uiux-history-styles.test.mjs` UX-681 Hub styles .training-overlay width |
| UX-682 | Hub styles | Use `width: 100%` for `.training-overlay`. | 40a83af6 2026-07-28 | superseded by UX-681 at 01d32208 |  |
| UX-683 | Hub styles | Use `padding: 10px 12px` for `.module-card-footer button`. | 7ef7d556 2026-11-02 | active | `scripts/check-uiux-history-styles.test.mjs` UX-683 Hub styles .module-card-footer button padding |
| UX-684 | Hub styles | Use `padding: 10px 16px` for `.module-card-footer button`. | deb8ac1f 2026-07-28 | superseded by UX-683 at 7ef7d556 |  |
| UX-685 | Hub styles | Use `background: transparent` for `.embedded-training-frame`. | 85433986 2026-07-28 | active | `scripts/check-uiux-history-styles.test.mjs` UX-685 Hub styles .embedded-training-frame background |
| UX-686 | Hub styles | Use `background: var(--background)` for `.training-loading-stage`. | c277a20a 2026-07-31 | active | `scripts/check-uiux-history-styles.test.mjs` UX-686 Hub styles .training-loading-stage background |
| UX-687 | Hub styles | Use `background: radial-gradient(circle at 50% 46%, var(--primary-soft), transparent 34%), var(--background)` for `.training-loading-stage`. | ee4ee464 2026-07-31 | superseded by UX-686 at c277a20a |  |
| UX-688 | Hub styles | Use `font-size: var(--type-display)` for `h1`. | 2894fe82 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-688 Hub styles h1 font-size |
| UX-689 | Hub styles | Use `font-size: 2.8125rem` for `h1`. | c35217a2 2026-08-06 | superseded by UX-688 at 2894fe82 |  |
| UX-690 | Hub styles | Use `font-size: var(--type-title)` for `.module-card h3`. | 2894fe82 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-690 Hub styles .module-card h3 font-size |
| UX-691 | Hub styles | Use `font-size: 1.375rem` for `.module-card h3`. | 7ef7d556 2026-11-02 | superseded by UX-690 at 2894fe82 |  |
| UX-692 | Hub styles | Use `font-size: 1.50rem` for `.module-card h3`. | 0cefc862 2026-08-06 | superseded by UX-691 at 7ef7d556 |  |
| UX-693 | Hub styles | Use `gap: 12px` for `.hub-footer-inner`. | 83b1d6ca 2026-08-25 | superseded by UX-862 at e130ee4f |  |
| UX-694 | Hub styles | Use `gap: 20px` for `.hub-footer-inner`. | c0d8233a 2026-08-23 | superseded by UX-693 at 83b1d6ca |  |
| UX-695 | Hub styles | Use `gap: 12px` for `.hub-footer-inner`. | dc4c043f 2026-08-21 | superseded by UX-694 at c0d8233a |  |
| UX-696 | Hub styles | Use `border-radius: var(--radius-pill)` for `.module-theme-badge`. | 2894fe82 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-696 Hub styles .module-theme-badge border-radius |
| UX-697 | Hub styles | Use `border-radius: 999px` for `.module-theme-badge`. | cac078eb 2026-08-25 | superseded by UX-696 at 2894fe82 |  |
| UX-698 | Hub styles | Use `color: var(--text-subtle)` for `.lobby-guide > header > h2 + p`. | f30f90f8 2026-12-03 | active | `scripts/check-uiux-history-styles.test.mjs` UX-698 Hub styles .lobby-guide > header > h2 + p color |
| UX-699 | Hub styles | Use `color: var(--text-muted)` for `.lobby-guide > header > h2 + p`. | 9302ff5b 2026-08-27 | superseded by UX-698 at f30f90f8 |  |
| UX-700 | Hub styles | Use `min-width: 0` for `.hub-route-transition`. | f67977df 2026-08-28 | active | `scripts/check-uiux-history-styles.test.mjs` UX-700 Hub styles .hub-route-transition min-width |
| UX-701 | Hub styles | Use `align-items: center` for `.training-overlay-config`. | 9ee22594 2026-09-01 | active | `scripts/check-uiux-history-styles.test.mjs` UX-701 Hub styles .training-overlay-config align-items |
| UX-702 | Hub styles | Use `gap: 18px` for `.filter-category-groups`. | 7ef7d556 2026-11-02 | superseded by UX-862 at e130ee4f |  |
| UX-703 | Hub styles | Use `gap: 14px` for `.filter-category-groups`. | 11974c89 2026-09-07 | superseded by UX-702 at 7ef7d556 |  |
| UX-704 | Hub styles | Use `display: inline-block` for `.training-loading-spinner`. | 4fcc1a69 2026-09-07 | active | `scripts/check-uiux-history-styles.test.mjs` UX-704 Hub styles .training-loading-spinner display |
| UX-706 | Hub styles | Use `overflow-y: auto` for `.training-overlay-score`. | 6523857f 2026-09-11 | active | `scripts/check-uiux-history-styles.test.mjs` UX-706 Hub styles .training-overlay-score overflow-y |
| UX-713 | Hub styles | Use `margin-top: 16px` for `.professional-website-link`. | 854857f0 2026-09-13 | active | `scripts/check-uiux-history-styles.test.mjs` UX-713 Hub styles .professional-website-link margin-top |
| UX-714 | Hub styles | Use `align-items: start` for `.developer-hero`. | f30f90f8 2026-12-03 | active | `scripts/check-uiux-history-styles.test.mjs` UX-714 Hub styles .developer-hero align-items |
| UX-715 | Hub styles | Use `align-items: end` for `.developer-hero`. | 7f65b04f 2026-09-14 | superseded by UX-714 at f30f90f8 |  |
| UX-716 | Hub styles | Use `font-size: var(--type-body)` for `.developer-hero > div > p:last-child`. | 63ba9b0b 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-716 Hub styles .developer-hero > div > p:last-child font-size |
| UX-717 | Hub styles | Use `font-size: clamp(1.1rem, 1.6vw, 1.24rem)` for `.developer-hero > div > p:last-child`. | 10450c60 2026-09-14 | superseded by UX-716 at 63ba9b0b |  |
| UX-729 | Hub styles | Use `width: 100%` for `.home-page > .hero`. | de549bef 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-730 | Hub styles | Use `display: block` for `.brand-mark`. | c3b9259d 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-731 | Hub styles | Use `align-items: center` for `.header-stack`. | 83e7e748 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-732 | Hub styles | Use `max-width: max-content` for `.auth-panel`. | 2895cfe9 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-733 | Hub styles | Use `width: auto` for `.site-header-inner`. | 2e3c1927 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-734 | Hub styles | Use `padding: 8px 16px` for `.header-actions a`. | 99db47f7 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-735 | Hub styles | Use `margin: 0 0 16px` for `.eyebrow`. | b9a95640 2026-07-03 | superseded by UX-651 at 78e031a6 |  |
| UX-736 | Hub styles | Use `width: min(var(--container-max), calc(100% - clamp(40px, 7vw, 112px)))` for `.section-inner`. | 78798e65 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-737 | Hub styles | Use `padding: 12px 0` for `.hero-copy`. | 199b286a 2026-07-03 | superseded by UX-859 at 39781187 |  |
| UX-738 | Hub styles | Use `width: min(var(--container-max), calc(100% - clamp(40px, 7vw, 112px)))` for `.content-page`. | d5f7cadb 2026-07-05 | superseded by UX-859 at 39781187 |  |
| UX-739 | Hub styles | Use `background: rgba(0, 82, 204, 0.08)` for `.nav-link.is-active`. | ac92f4e9 2026-07-05 | superseded by UX-859 at 39781187 |  |
| UX-740 | Hub styles | Use `display: block` for `.brand-local-name`. | aced22d5 2026-07-05 | superseded by UX-859 at 39781187 |  |
| UX-741 | Hub styles | Use `gap: 8px` for `.header-tools`. | d16d87d3 2026-07-05 | superseded by UX-859 at 39781187 |  |
| UX-742 | Hub styles | Use `gap: clamp(10px, 1.6vw, 24px)` for `.site-header`. | d06bdfb6 2026-07-06 | superseded by UX-859 at 39781187 |  |
| UX-743 | Hub styles | Use `font-size: 1rem` for `.nav-link`. | 2f31067b 2026-07-06 | superseded by UX-859 at 39781187 |  |
| UX-744 | Hub styles | Use `color: var(--on-tertiary-fixed)` for `.nav-link`. | edf2b892 2026-07-06 | superseded by UX-859 at 39781187 |  |
| UX-745 | Hub styles | Use `border-radius: var(--radius)` for `.nav-link`. | ddcf444d 2026-07-06 | superseded by UX-859 at 39781187 |  |
| UX-746 | Hub styles | Use `background: var(--surface-container-lowest)` for `:root[data-theme="dark"] .nav-link:hover`. | 28d42675 2026-07-06 | superseded by UX-859 at 39781187 |  |
| UX-747 | Hub styles | Use `background: var(--logo-surface)` for `.brand-mark`. | 0b403327 2026-07-10 | superseded by UX-859 at 39781187 |  |
| UX-748 | Hub styles | Use `grid-template-columns: repeat(3, minmax(0, 1fr))` for `.app-grid`. | fbc8451e 2026-07-11 | superseded by UX-859 at 39781187 |  |
| UX-749 | Hub styles | Use `gap: 12px` for `.header-stack` in @media (max-width: 1500px). | 99164a63 2026-07-15 | superseded by UX-859 at 39781187 |  |
| UX-750 | Hub styles | Use `justify-content: flex-start` for `.header-stack .header-actions` in @media (max-width: 1500px). | 56f9ef86 2026-07-16 | superseded by UX-859 at 39781187 |  |
| UX-751 | Hub styles | Use `color: var(--mouth-accent)` for `.app-card-mouth .app-card-heading span`. | f35e9801 2026-07-22 | superseded by UX-859 at 39781187 |  |
| UX-752 | Hub styles | Use `color: var(--on-primary)` for `:root[data-theme="contrast"] .app-card-mouth .app-link`. | debbacfa 2026-07-22 | superseded by UX-859 at 39781187 |  |

## AuthPanel history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-660 | AuthPanel | Use `font-size: calc(16px * var(--ui-font-scale, 1))` for `.auth-button`. | ad16316e 2026-11-10 | active | `scripts/check-uiux-history-styles.test.mjs` UX-660 AuthPanel .auth-button font-size |
| UX-661 | AuthPanel | Use `font-size: calc(13px * var(--ui-font-scale, 1))` for `.auth-button`. | aa9991f6 2026-07-11 | superseded by UX-660 at ad16316e |  |
| UX-662 | AuthPanel | Use `margin: 12px 0` for `.auth-sensitive-warning`. | 363783b5 2026-07-11 | active | `scripts/check-uiux-history-styles.test.mjs` UX-662 AuthPanel .auth-sensitive-warning margin |
| UX-663 | AuthPanel | Use `padding: calc(8px * var(--ui-font-scale, 1)) calc(14px * var(--ui-font-scale, 1))` for `.auth-button`. | 54955cec 2026-07-11 | active | `scripts/check-uiux-history-styles.test.mjs` UX-663 AuthPanel .auth-button padding |
| UX-664 | AuthPanel | Use `gap: 16px` for `.auth-account-form`. | 9fe2a3c9 2026-07-12 | superseded by UX-862 at e130ee4f |  |
| UX-665 | AuthPanel | Use `gap: 14px` for `.auth-account-form`. | 9dc54dd6 2026-07-12 | superseded by UX-664 at 9fe2a3c9 |  |
| UX-666 | AuthPanel | Use `width: min(calc(480px * var(--ui-font-scale, 1)), 100%)` for `.auth-account-dialog`. | 9fe2a3c9 2026-07-12 | active | `scripts/check-uiux-history-styles.test.mjs` UX-666 AuthPanel .auth-account-dialog width |
| UX-667 | AuthPanel | Use `width: min(calc(680px * var(--ui-font-scale, 1)), 100%)` for `.auth-account-dialog`. | 59d4dbdc 2026-07-12 | superseded by UX-666 at 9fe2a3c9 |  |
| UX-668 | AuthPanel | Use `object-fit: contain` for `.auth-provider-mark`. | f5439ee5 2026-07-12 | active | `scripts/check-uiux-history-styles.test.mjs` UX-668 AuthPanel .auth-provider-mark object-fit |
| UX-669 | AuthPanel | Use `margin-top: 8px` for `.auth-account-form .auth-dialog-actions`. | c4b9720a 2026-07-12 | superseded by UX-862 at e130ee4f |  |
| UX-670 | AuthPanel | Use `margin: 22px 0 0` for `.auth-section-heading`. | 5e81516f 2026-07-22 | active | `scripts/check-uiux-history-styles.test.mjs` UX-670 AuthPanel .auth-section-heading margin |

## ui history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-705 | ui | Use `gap: 0.75rem` for `.tt-head`. | 3a078e24 2026-09-08 | active | `scripts/check-uiux-history-styles.test.mjs` UX-705 ui .tt-head gap |

## asteroid-shield history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-707 | asteroid-shield | Use `width: 100%` for `.training-panel`. | ef8ce53e 2026-11-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-707 asteroid-shield .training-panel width |
| UX-708 | asteroid-shield | Use `width: 100vw` for `.training-panel`. | b8e32a2d 2026-09-11 | superseded by UX-707 at ef8ce53e |  |
| UX-722 | asteroid-shield | Use `padding: 0` for `.game-settings-dialog`. | 545ba80b 2026-10-10 | active | `scripts/check-uiux-history-styles.test.mjs` UX-722 asteroid-shield .game-settings-dialog padding |
| UX-723 | asteroid-shield | Use `padding: 24px` for `.game-settings-dialog`. | f49ff709 2026-10-09 | superseded by UX-722 at 545ba80b |  |

## gabor-patching history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-709 | gabor-patching | Use `width: 100%` for `.training-panel`. | 77203f4a 2026-10-16 | active | `scripts/check-uiux-history-styles.test.mjs` UX-709 gabor-patching .training-panel width |
| UX-710 | gabor-patching | Use `width: 100vw` for `.training-panel`. | 6c51c2a1 2026-09-11 | superseded by UX-709 at 77203f4a |  |

## hart-chart history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-711 | hart-chart | Use `width: 100%` for `.hart-page`. | f8f5ccb9 2026-10-18 | active | `scripts/check-uiux-history-styles.test.mjs` UX-711 hart-chart .hart-page width |
| UX-712 | hart-chart | Use `width: 100vw` for `.hart-page`. | 9ae72727 2026-09-12 | superseded by UX-711 at f8f5ccb9 |  |

## TrainingScore history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-718 | TrainingScore | Use `gap: 1.25rem` for `.training-score-header`. | 4337c722 2026-09-14 | active | `scripts/check-uiux-history-styles.test.mjs` UX-718 TrainingScore .training-score-header gap |

## oculomotor-training history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-719 | oculomotor-training | Use `width: 100%` for `.jspsych-display-element`. | de301729 2026-09-28 | active | `scripts/check-uiux-history-styles.test.mjs` UX-719 oculomotor-training .jspsych-display-element width |
| UX-725 | oculomotor-training | Use `display: grid` for `.training-direction-compass-grid`. | 9ae05614 2026-10-17 | active | `scripts/check-uiux-history-styles.test.mjs` UX-725 oculomotor-training .training-direction-compass-grid display |
| UX-726 | oculomotor-training | Use `position: absolute` for `.webgazer-camera-page`. | f7a4350d 2026-10-17 | active | `scripts/check-uiux-history-styles.test.mjs` UX-726 oculomotor-training .webgazer-camera-page position |

## drawing-defense history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-720 | drawing-defense | Use `width: min(calc(100vw - 16px), 30rem)` for `.game-tour`. | 9c7c1fa9 2026-10-08 | active | `scripts/check-uiux-history-styles.test.mjs` UX-720 drawing-defense .game-tour width |
| UX-721 | drawing-defense | Use `width: min(90vw, 30rem)` for `.game-tour`. | 4f5f1d9d 2026-10-08 | superseded by UX-720 at 9c7c1fa9 |  |

## gesture-battler history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-724 | gesture-battler | Use `margin-top: 16px` for `.training-config-body label`. | 712321d7 2026-10-10 | active | `scripts/check-uiux-history-styles.test.mjs` UX-724 gesture-battler .training-config-body label margin-top |

## attention-network-task history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-727 | Spotlight tutorials | Give noninteractive tutorial copies of Stop the same base button border as the live control. | 239cc879 2026-10-23 | active | `scripts/check-game-directory-architecture.test.mjs` tutorial copies of buttons share the base button border |

## GameSettings history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-728 | GameSettings | Use `display: none` for `.game-settings-form .material-symbols-outlined`. | f92fda0e 2026-10-23 | active | `scripts/check-uiux-history-styles.test.mjs` UX-728 GameSettings .game-settings-form .material-symbols-outlined display |

## Brand history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-754 | Brand | Use the Hub mark as the browser tab icon. The 2026-12-23 update reuses the compact header PNG. | 911b39ba 2026-07-24 | active | `scripts/check-uiux-history-styles.test.mjs` UX-754 Use the compact Hub mark as the browser tab icon |
| UX-841 | Brand | Show the site name and real activity screens in a 1200 by 630 picture for social link previews. Keep the square 512px brand image as the organization logo. The 2026-12-24 update replaces the square image that link previews used before. | b7da6d53 2026-07-25 | active | `scripts/check-uiux-history-styles.test.mjs` UX-841 link previews show a wide picture of real activities and the logo stays square |
| UX-842 | Brand | Use the 840px square brand artwork for link previews. | 7ddffab6 2026-07-10 | superseded by UX-841 at b7da6d53 |  |

## Footer history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-756 | Footer | Link to the privacy policy from the shared Hub footer | 149d2729 2026-07-25 | active | `scripts/check-uiux-history-styles.test.mjs` UX-756 Link to the privacy policy from the shared Hub footer |
| UX-765 | Footer | Use the page margin as the shared footer padding. | e85b705e 2026-07-03 | superseded by UX-756 at 83e7e748 |  |

## Asteroid Shield history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-758 | Asteroid Shield | Use the custom asteroid-shield module illustration as its preview. | 57557daf 2026-10-07 | superseded by UX-757 at 2fd315ca |  |
| UX-854 | Asteroid Shield | Size the ship to 28% of the short viewport edge, clamped between 160px and 320px. | 3da84a9b 2026-10-07 | superseded by UX-857 at 34396067 |  |

## Results history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-763 | Results | Offer a shared CSV download, restart and home action group on the original score screen. | 54c6bfb2 2026-07-14 | superseded by UX-218 at 930502c1 |  |
| UX-794 | Results | Center the legacy results summary on an auto-fit grid of 140px to 220px columns. | 99aa994e 2026-07-20 | superseded by UX-626 at 930502c1 |  |

## Sign-in history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-766 | Sign-in | Leave 1rem above the sign-in action row. | c0cb2b5f 2026-07-05 | superseded by UX-767 at 79c8b8da |  |
| UX-767 | Sign-in | Move the 1rem gap below the form row labels. | 79c8b8da 2026-07-05 | superseded by UX-109 at ade161c9 |  |

## R2 viewports history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-775 | R2 viewports | Center the game viewport to within one CSS pixel. Keep gameplay free of root scrolling and keep long forms and results reachable. | c029a3d5 2026-10-10 | active | manual: Use the lobby and standalone Brave checks in AG-CI-08. Compare left and right margins, root scroll size and control reachability on desktop, phone and tablet. |

## Loading history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-776 | Loading | Announce the game loading stage as a status | 39b30e80 2026-07-11 | active | `scripts/check-uiux-history-styles.test.mjs` UX-776 Announce the game loading stage as a status |

## Mobile history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-777 | Mobile | Allow user zoom up to five times with safe-area viewport coverage | f4186384 2026-07-29 | active | `scripts/check-uiux-history-styles.test.mjs` UX-777 Allow user zoom up to five times with safe-area viewport coverage |

## Settings history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-779 | Settings | Present readable final settings with Start and Back controls. | ccc44b77 2026-07-14, cf86686f 2026-07-14, 5f92c905 2026-07-14, db1f73fb 2026-08-27 | active | `scripts/check-r2-game-ui.test.mjs` flanker: final settings are readable and keep start and back actions |
| UX-780 | Settings | Use consistent semantic sections across settings and results. | c75f7754 2026-07-23, 3a8ecc88 2026-08-27, 2348ba88 2026-08-27 | active | `scripts/check-r2-game-ui.test.mjs` flanker: settings and results follow the same semantic layout |

## Eye practice history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-834 | Eye practice | Show setup errors in the selected language before calibration. | 01d08f94 2026-09-02, 4787a166 2026-07-29 | active | `scripts/oculomotor-reference.test.mjs` setup errors use the selected language before calibration begins |
| UX-852 | Eye practice | Direct players who select Eye Tracker 5 to the Tobii Windows host. | 65583b24 2026-09-25, 5ec9fbf0 2026-09-26 | superseded by UX-438 at de301729 |  |

## Legacy trainer navigation history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-782 | Legacy trainer navigation | Place footer destinations inside the mobile trainer hamburger menu. | 17caf555 2026-07-12 | superseded by UX-095 at 3a078e24 |  |
| UX-783 | Legacy trainer navigation | Put the settings destination in the ordered trainer navbar. | 224b4c36 2026-07-14, 87ef8492 2026-07-25 | superseded by UX-095 at 3a078e24 |  |

## Legacy directories history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-784 | Legacy directories | Use a shared grid of external resource cards on the standalone trainer links and credits pages. | d5550921 2026-07-03, 5e5561a1 2026-07-03, cf86686f 2026-07-14 | superseded by UX-095 at 3a078e24 |  |
| UX-785 | Legacy directories | Stack the link icon, left-aligned title and description vertically. | 2cf0b7d8 2026-07-03 | superseded by UX-095 at 3a078e24 |  |
| UX-786 | Legacy directories | Format reference chips with a trainer name, hyphen and module name. | 19495bd3 2026-07-20 | superseded by UX-095 at 3a078e24 |  |
| UX-820 | Legacy directories | Show literature citations as module-tagged cards on the trainer reference pages. | bf123bd3 2026-07-20, c7c2508d 2026-07-20, 1bdfca64 2026-07-23, 4cd967cd 2026-07-23, cbd4f0cf 2026-07-23 | superseded by UX-095 at 3a078e24 |  |
| UX-821 | Legacy directories | Use a dedicated submission page inviting suggestions for new activity types. | 17efbf86 2026-07-06 | superseded by UX-635 at 39781187 |  |

## Legacy settings history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-787 | Legacy settings | Offer one-pixel text size increments with upper and lower bounds and a reset button in BrainTrainer settings. | 9a3e1d28 2026-07-11, 0f8a1e6f 2026-07-11 | superseded by UX-630 at 3a078e24 |  |
| UX-788 | Legacy settings | Keep shared settings row controls 16px apart. | 77b0867c 2026-07-12 | superseded by UX-606 at 3a078e24 |  |
| UX-789 | Legacy settings | Use a 2px bottom margin on the settings row heading. | 7723f30c 2026-07-12 | superseded by UX-606 at 3a078e24 |  |
| UX-793 | Legacy settings | Leave 28px of space below the configuration actions. | 7e327db1 2026-07-14 | superseded by UX-606 at db1f73fb |  |

## Legacy footer history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-790 | Legacy footer | Remove inner padding on the shared trainer footer. | bc8081da 2026-07-11 | superseded by UX-756 at 3a078e24 |  |

## Legacy directory history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-791 | Legacy directory | Use Attention, Memory and Thinking as the three BrainTrainer directory groups. | 84d88f94 2026-07-11 | superseded by UX-070 at 3a078e24 |  |
| UX-792 | Legacy directory | Show a favicon SVG for each standalone trainer entry. | e28209f7 2026-07-11, 563838ee 2026-07-07 | superseded by UX-754 at 3a078e24 |  |

## Legacy cards history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-795 | Legacy cards | Stack each card preview above the action in the trainer selection grid. | e3269225 2026-07-27 | superseded by UX-184 at 3a078e24 |  |
| UX-799 | Legacy cards | Show the legacy Select module CTA for available activities and placeholder copy for unavailable ones. | 6217171f 2026-07-21 | superseded by UX-069 at 3a078e24 |  |

## Legacy auth history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-798 | Legacy auth | Show the dismissible sign-in reminder before continuing as a guest. | 297854b2 2026-07-26 | superseded by UX-069 at cfce31ff |  |

## Legacy games history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-800 | Legacy games | Label the original launch steps Rules and Start Training. | 2dcf19b2 2026-07-14 | superseded by UX-625 at 930502c1 |  |

## Legacy UFOV layout history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-802 | Legacy UFOV layout | Use `gap: 20px` for `.ufov-page`. | 79cc27be 2026-07-12 | superseded by UX-537 at 7b68bf42 |  |
| UX-803 | Legacy UFOV layout | Use `width: 100vw` for `.ufov-page:fullscreen`. | df3e03f1 2026-07-12 | superseded by UX-537 at 7b68bf42 |  |
| UX-804 | Legacy UFOV layout | Use `display: grid` for `.ufov-response-stage`. | 8afe9272 2026-07-12 | superseded by UX-537 at 7b68bf42 |  |
| UX-805 | Legacy UFOV layout | Use `background: #000` for `.ufov-stage`. | f870f8da 2026-07-12 | superseded by UX-537 at 7b68bf42 |  |
| UX-806 | Legacy UFOV layout | Use `width: 62px` for `.ufov-central .ufov-stimulus-square`. | 3f0d009e 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-807 | Legacy UFOV layout | Use `height: 22px` for `.ufov-vehicle-roof`. | e0baf718 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-808 | Legacy UFOV layout | Use `background: transparent` for `.ufov-stimulus-square`. | 2c009173 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-809 | Legacy UFOV layout | Use `width: 72px` for `.ufov-vehicle`. | f67ff85e 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-810 | Legacy UFOV layout | Use `width: 62px` for `.ufov-target .ufov-stimulus-square`. | c74a1b69 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-811 | Legacy UFOV layout | Use `width: 62px` for `.ufov-slot.ufov-target`. | 66f911ff 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-812 | Legacy UFOV layout | Use `width: var(--ufov-center-box-size)` for `.ufov-fixation-box`. | 4d7afb25 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-813 | Legacy UFOV layout | Use `height: 96px` for `.ufov-triangle-distractor`. | 7df67398 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-814 | Legacy UFOV layout | Use `width: 90px` for `.ufov-slot.ufov-distractor`. | 521038ec 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-815 | Legacy UFOV layout | Use `max-width: 860px` for `.ufov-results .results-table`. | f71b3e1a 2026-07-13 | superseded by UX-537 at 7b68bf42 |  |
| UX-816 | Legacy UFOV layout | Use `gap: 20px` for `.ufov-page`. | 4691c525 2026-07-14 | superseded by UX-537 at 7b68bf42 |  |
| UX-817 | Legacy UFOV layout | Use `gap: 20px` for `.ufov-page`. | db532a9f 2026-07-14 | superseded by UX-537 at 7b68bf42 |  |

## Legacy homepage history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-818 | Legacy homepage | Link the homepage to individual trainer portals for the stroke, vision and mouth activities. | 93c36810 2026-07-22, c1c185a6 2026-07-05 | superseded by UX-859 at 39781187 |  |
| UX-819 | Legacy homepage | Use a raster Hub icon as the browser favicon. | 4ad9bd8c 2026-07-05 | superseded by UX-754 at 7ddffab6 |  |

## Legacy UFOV history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-822 | Legacy UFOV | List the activity as UFOV Attention Test in the brain trainer. | 79cc27be 2026-07-12 | superseded by UX-823 at 83bbd91b |  |
| UX-823 | Legacy UFOV | List the game as Peripheral Attention Training. | 83bbd91b 2026-08-19 | superseded by UX-824 at a7a0ce92 |  |
| UX-824 | Legacy UFOV | Name the activity 周邊視野訓練 and Peripheral Visual Field Training in the catalog. | a7a0ce92 2026-08-20, db1f73fb 2026-08-27 | active | `scripts/check-uiux-history-styles.test.mjs` UX-824 The UFOV catalog uses its training name in both languages |
| UX-825 | Legacy UFOV | Present UFOV in its own vision trainer page. | 4691c525 2026-07-14 | superseded by UX-540 at 3a078e24 |  |

## Connect Four history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-836 | Connect Four | Animate a falling disc for 450ms and honor reduced motion | 7168cf17 2026-07-29 | active | `scripts/check-uiux-history-styles.test.mjs` UX-836 Animate a falling disc for 450ms and honor reduced motion |

## Developer guide history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-840 | Developer guide | Show the versioned game bridge in the HTML package example | 28727ee5 2026-09-29 | active | `scripts/check-uiux-history-styles.test.mjs` UX-840 Show the versioned game bridge in the HTML package example |

## Home copy history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-843 | Home copy | Present the home portal as therapist-developed rehabilitation tools to use under professional instruction. | 7fb1bd0f 2026-07-05 | superseded by UX-608 at 5bf8f3e2 |  |

## Legacy navigation history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-844 | Legacy navigation | Label trainer preferences Web Settings and credits References. | 4f9e7b5d 2026-07-06 | superseded by UX-095 at 3a078e24 |  |
| UX-851 | Legacy navigation | Use separate trainer titles for the motor, vision, brain and mouth landing pages. | 94622a30 2026-08-07, 0823254b 2026-08-11 | superseded by UX-095 at 3a078e24 |  |

## Legacy training history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-845 | Legacy training | Open an instructions page with the goal and ordered steps before starting the old main-concept session. | 3dc6cb06 2026-07-14, b386e1a5 2026-07-14 | superseded by UX-219 at 3a078e24 |  |

## Legacy boards history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-848 | Legacy boards | Size cognitive boards to 60% of the available stage. | d463a47d 2026-07-21 | superseded by UX-209 at 993c4248 |  |

## Minesweeper history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-849 | Minesweeper | Size the legacy board to 85% of viewport height. | 3dd1ba5f 2026-09-13 | superseded by UX-209 at 993c4248 |  |

## Voice defense history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-850 | Voice defense | Prefer Azure Speech and fall back to Web Speech for the original voice-defense activity. | ef363ca6 2026-07-24 | superseded by UX-070 at 9f074633 |  |

## Legacy catalog history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-853 | Legacy catalog | Move thinking activities into their own trainer selection menu. | 5341983d 2026-07-22 | superseded by UX-859 at 39781187 |  |

## Activity map history

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-856 | Activity map | Place at least 80% of displayed links among the six nearest points. | d69deddf 2026-12-02 | active | `scripts/check-recommendation-pipeline.test.mjs` public map keeps at least 80% of displayed links among the six nearest points |

## Portal replacement and gameplay

| ID | Area | Decision | Source and date | Status | Test file and name |
| --- | --- | --- | --- | --- | --- |
| UX-857 | Asteroid Shield | Make the ship span over half the viewport width while staying inside the bottom edge on desktop, tablet and phone. | 34396067 2026-10-09 | active | `scripts/check-asteroid-shield-migration.test.mjs` asteroid ship spans most of the bottom edge on desktop, tablet and phone |
| UX-858 | Home | Link the 42px square Hub mark to the home page. The 2026-12-23 update shares a 96px PNG under 15 KiB with the favicon. | 39781187 2026-07-24 | active | `scripts/check-uiux-history-styles.test.mjs` UX-858 The Hub home link contains its 42px brand mark |
| UX-859 | Home | Open the activity catalog directly as the home page. | 39781187 2026-07-24 | active | `scripts/check-uiux-history-styles.test.mjs` UX-859 The home page renders the training lobby |
| UX-860 | Navigation | Offer Lobby, Progress and Questions as the three primary navigation destinations. | 39781187 2026-07-24 | superseded by UX-095 at 3080587f |  |

## UX-868 game tests

| Game | Test file and name |
| --- | --- |
| `antisaccade` | `scripts/check-antisaccade-game.test.mjs` antisaccade Escape routes each screen, guards repeated presses and waits for result saving |
| `asteroid-shield` | `scripts/check-asteroid-shield-migration.test.mjs` asteroid-shield Escape routes each screen, guards repeated presses and waits for result saving |
| `attention-network-task` | `scripts/check-attention-network-task-game.test.mjs` attention-network-task Escape routes each screen, guards repeated presses and waits for result saving |
| `attentional-blink` | `scripts/check-attentional-blink-game.test.mjs` attentional-blink Escape routes each screen, guards repeated presses and waits for result saving |
| `brake-reaction` | `scripts/check-brake-reaction-tutorial.test.mjs` brake-reaction Escape routes each screen, guards repeated presses and waits for result saving |
| `card-sorting` | `scripts/check-card-sorting-game.test.mjs` card-sorting Escape routes each screen, guards repeated presses and waits for result saving |
| `complex-search` | `scripts/check-complex-search-game.test.mjs` complex-search Escape routes each screen, guards repeated presses and waits for result saving |
| `conjunction-search` | `scripts/check-conjunction-search-game.test.mjs` conjunction-search Escape routes each screen, guards repeated presses and waits for result saving |
| `connect4` | `scripts/check-connect4-game.test.mjs` connect4 Escape routes each screen, guards repeated presses and waits for result saving |
| `continuous-performance` | `scripts/check-continuous-performance-game.test.mjs` continuous-performance Escape routes each screen, guards repeated presses and waits for result saving |
| `digit-search` | `apps/rehabtrainerhub/games/digit-search/digit-search.test.mjs` digit-search Escape routes each screen, guards repeated presses and waits for result saving |
| `digit-span` | `scripts/check-digit-span-game.test.mjs` digit-span Escape routes each screen, guards repeated presses and waits for result saving |
| `divided-attention` | `scripts/check-divided-attention-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `dots-and-boxes` | `scripts/check-dots-and-boxes-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `drawing-defense` | `scripts/check-drawing-defense-input.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `driving-rehab` | `scripts/check-driving-rehab-migration.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `every-ball-response` | `scripts/check-every-ball-response-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `exploratory-saccade` | `scripts/check-exploratory-saccade-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `find-the-word` | `apps/rehabtrainerhub/games/find-the-word/find-the-word.test.mjs` find-the-word Escape pauses play, guards repeated presses and waits for saving |
| `errands-along-the-way` | `apps/rehabtrainerhub/games/errands-along-the-way/errands-along-the-way.test.mjs` errands-along-the-way Escape pauses play, guards repeated presses and waits for saving |
| `daily-machines` | `apps/rehabtrainerhub/games/daily-machines/daily-machines.test.mjs` daily-machines Escape pauses play, guards repeated presses and waits for saving |
| `hear-read` | `apps/rehabtrainerhub/games/hear-read/hear-read.test.mjs` hear-read Escape pauses play, guards repeated presses and waits for saving |
| `remember-name` | `apps/rehabtrainerhub/games/remember-name/remember-name.test.mjs` Escape pauses play, guards repeated presses and waits for saving |
| `story-recall` | `apps/rehabtrainerhub/games/story-recall/story-recall.test.mjs` Escape pauses play, guards repeated presses and waits for saving |
| `flanker` | `scripts/check-flanker-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `gabor-patching` | `scripts/check-gabor-patching-migration.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `gesture-battler` | `scripts/check-gesture-battler-migration.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `glyph-discrimination` | `apps/rehabtrainerhub/games/glyph-discrimination/glyph.test.mjs` glyph-discrimination Escape routes each screen, guards repeated presses and waits for result saving |
| `go-nogo` | `scripts/check-go-nogo-game.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `hart-chart` | `scripts/check-hart-chart-migration.test.mjs` UX-868 routes local and forwarded Escape through the current screen and save state |
| `hex` | `scripts/check-hex-game.test.mjs` hex dispatches Escape for every screen and waits for result saving |
| `hex-schulte` | `scripts/check-hex-schulte-game.test.mjs` hex-schulte dispatches Escape for every screen and waits for result saving |
| `keep-track` | `scripts/check-keep-track-game.test.mjs` keep-track dispatches Escape for every screen and waits for result saving |
| `letter-memory` | `scripts/check-letter-memory-game.test.mjs` letter-memory dispatches Escape for every screen and waits for result saving |
| `lights-out` | `scripts/check-lights-out-game.test.mjs` lights-out dispatches Escape for every screen and waits for result saving |
| `line-orientation` | `apps/rehabtrainerhub/games/line-orientation/orientation.test.mjs` line-orientation Escape routes each screen, guards repeated presses and waits for result saving |
| `maze` | `scripts/check-maze-game.test.mjs` maze dispatches Escape for every screen and waits for result saving |
| `memory-match` | `scripts/check-memory-match-game.test.mjs` memory-match dispatches Escape for every screen and waits for result saving |
| `minesweeper` | `scripts/check-minesweeper-game.test.mjs` minesweeper dispatches Escape for every screen and waits for result saving |
| `motor-cortex-rehab` | `scripts/check-motor-cortex-bridge.test.mjs` UX-868 Escape guards play, confirms exit and waits for a saved result |
| `moving-card` | `scripts/check-moving-card-migration.test.mjs` moving-card dispatches Escape for every screen and waits for result saving |
| `n-back` | `scripts/check-n-back-game.test.mjs` n-back dispatches Escape for every screen and waits for result saving |
| `number-letter` | `scripts/check-number-letter-game.test.mjs` number-letter dispatches Escape for every screen and waits for result saving |
| `oculomotor-training` | `scripts/check-oculomotor-migration.test.mjs` oculomotor Escape distinguishes camera setup and calibration from the active stimulus |
| `pattern-memory` | `scripts/check-pattern-memory-game.test.mjs` pattern-memory routes Escape during play, interruption and result saving |
| `plus-minus` | `scripts/check-plus-minus-game.test.mjs` plus-minus routes Escape during play, interruption and result saving |
| `popout-search` | `scripts/check-popout-search-game.test.mjs` popout-search routes Escape during play, interruption and result saving |
| `reaction-time` | `scripts/check-reaction-time-game.test.mjs` reaction-time routes Escape during play, interruption and result saving |
| `reading-training` | `scripts/check-reading-training-migration.test.mjs` reading-training routes Escape during play, interruption and result saving |
| `sart` | `scripts/check-sart-game.test.mjs` sart routes Escape during play, interruption and result saving |
| `schulte-grid` | `scripts/check-schulte-grid-game.test.mjs` schulte-grid routes Escape during play, interruption and result saving |
| `seagull-flight` | `scripts/check-seagull-flight-game.test.mjs` seagull Escape distinguishes initialization, calibration, feedback and flight |
| `simon-says` | `scripts/check-simon-says-game.test.mjs` simon-says routes Escape during play, interruption and result saving |
| `simon-task` | `scripts/check-simon-task-game.test.mjs` simon-task routes Escape during play, interruption and result saving |
| `sliding-puzzle` | `scripts/check-sliding-puzzle-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `spatial-span` | `scripts/check-spatial-span-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `stop-signal` | `scripts/check-stop-signal-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `stroop` | `scripts/check-stroop-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `sudoku` | `scripts/check-sudoku-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `tic-tac-toe` | `scripts/check-tic-tac-toe-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `time-perception` | `scripts/check-time-perception-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `tongue-catch` | `scripts/check-tongue-catch-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `tower-of-london` | `scripts/check-tower-of-london-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `ufov` | `scripts/check-ufov-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |
| `visual-perception` | `apps/rehabtrainerhub/games/visual-perception/perception.test.mjs` visual-perception Escape routes each screen, guards repeated presses and waits for result saving |
| `whack-a-mole` | `scripts/check-whack-a-mole-game.test.mjs` UX-868 handles local and forwarded Escape across the game screens and waits for result saving |

## Reviewed commits without a new decision

| Commit | Reason |
| --- | --- |
| e95019c8 | Initial README update. |
| fafd5c8b | Finalize repository and deployment configuration. |
| 2569c4c2 | Repair deployment entry HTML and its build paths. |
| 441da596 | Tooling, configuration or release evidence (deploy-cloudflare-pages.yml). |
| 8c5c1010 | Configure Pages deployment and document repository settings. |
| f65d4c56 | Tooling, configuration or release evidence (deploy-cloudflare-pages.mjs). |
| e5d080e0 | Synchronize the existing display settings across site boundaries. |
| a1ac13c0 | Correct repeated player-verification guards at training entry points. |
| 903a91e2 | Tooling, configuration or release evidence (deploy-cloudflare-pages.yml, wrangler.toml). |
| 2c0a610b | Restore shared grid styling by importing its missing stylesheet in both trainer entries. |
| 113aaee4 | Add search engine site verification metadata. |
| fc11d7b3 | Repair the D1 binding used by the Google sign-in flow. |
| 581b9075 | Tooling, configuration or release evidence (ci.yml). |
| acd960e8 | Remove a TypeScript compiler path setting. |
| 9c0ae06f | Register routes in the sitemap. |
| 96396319 | Supply the missing English and Chinese score-backup dictionary keys. |
| 36168abe | Repair the trainer icon asset path and locale keys. |
| 8a8a2e67 | Consolidate application of the existing display settings. |
| badb1a52 | Correct the trainer layout margin. |
| 10def3f0 | Harden account form handling. |
| 12185518 | Correct the minimum duration in the UFOV exposure algorithm; stimulus presentation is covered separately. |
| 82615b9e | Consolidate the existing start action and score history presentation in shared components. |
| f6aa1f7a | Tooling, configuration or release evidence (dependabot.yml). |
| f9aeca86 | Update the README. |
| 274e3df3 | Repair stage sizing and training-state transitions. |
| 9ee96076 | Restore drawing defense viewport coverage on entering fullscreen. |
| a2378891 | Restore the translated title and correct the fullscreen root. |
| 35591f9d | Adjust vehicle physics and steering state. |
| 3bfbb7ae | Harden requests and origin handling; retain the established driving simulation. |
| 2a8c7f52 | Change search metadata for legacy trainer applications. |
| 1dbb5dc7 | Remove obsolete endpoint URLs. |
| 92c0f79b | Add documentation imagery. |
| 5d5d7a42 | Consolidate CSV creation and authentication origin handling. |
| 00fd94c2 | Restore the follow camera on the very first rendered frame. |
| 77f7cf1f | Correct the direction of the follow camera. |
| a7ceb5ff | Repair consistency between rendered and simulated vehicle positions. |
| d3f34ba9 | Driving regression test. |
| e69ce7c9 | Optimize scene draw calls using instancing. |
| d9e5765c | Correct the initial driving position on the route. |
| e9f3b83a | Restore the initial camera snap after the first physics update. |
| 17c0943d | Fix the first rendered frame by completing initialization before revealing the existing scene. |
| 06c74f4a | Fix duplicate or closely spaced traffic-light intersections. |
| 29ed8771 | Use the road surface heading for initial and reset camera orientation. |
| f7503cfb | Reconstruct route lookup and driving internals. |
| f976700c | Consolidate keyboard listeners and route position initialization. |
| 1acf5b31 | Fix the readiness check that prevented a configured activity from starting. |
| 6ac3e600 | Wait for fullscreen geometry before drawing the first stimulus. |
| 0ef89e26 | Wait for settled geometry to restore the intended stimulus layout. |
| 4b3f4149 | Clarify the existing formal and practice ending conditions (UX-541). |
| 89e1fc8c | Restore the existing loading fallback while the stroke trainer loads. |
| 27483098 | Exercise lazy loading with the established loading fallback. |
| e34a6a45 | Restore reference chips for the correct trainer modules. |
| 74dcda9f | Restore the training panel around the cortex activity. |
| 464cb38c | Correct reference chip alignment and sizing. |
| 82cfd887 | Correct CSS chunk handling to restore the trainer display. |
| f0154a01 | Add duration to the score record. |
| d5b42a6f | Move reaction timers into the jsPsych lifecycle. |
| 5a9e6b6e | Read actual stage dimensions before drawing, avoiding an incorrect fallback size. |
| 6c9af524 | Merge existing branch changes: Merge branch 'feat/braintrainer-every-ball-response'. |
| 0e223717 | Repair the Next.js route type import. |
| e95d7dd6 | Correct the base path so the trainer renders. |
| 6aaf0471 | Clean up the graphics application to restore the game on remount. |
| d00a9cbe | Fix the browser route smoke checker invocation. |
| 25fb7732 | Apply the repository identifier naming convention. |
| 7edbc6e1 | Synchronize the MouthTrainer workspace lockfile. |
| 7288ebed | Correct the trainer copy after the motor and cognition module reorganization. |
| a3bc7244 | Tooling, configuration or release evidence (deploy-cloudflare-pages.yml, package.json). |
| 10cdb493 | Tooling, configuration or release evidence (check-changed-trainer-smoke.mjs, pages-apps.mjs). |
| f290d724 | Move motor training to its own trainer entry. |
| 9f074633 | Remove the legacy voice-defense activity (retirement recorded in the Voice defense history). |
| 364f20ff | Warm the existing graphics runtime before launching the module. |
| 17cf3536 | Restore scrolling outside modules that manage their own fullscreen overflow. |
| cd0a297a | Add the production AI-asset synchronization step. |
| a6cc1565 | Configure R2 CORS in the deploy workflow. |
| cc91b5de | Validate the protocol and origin used to deploy AI assets. |
| 86250797 | Adjust the remote asset probe and document deployment prerequisites. |
| 85812f7c | Fetch the first byte for remote object validation. |
| 628ba94b | Retry the R2 propagation probe after a bounded delay. |
| 1890f573 | Bound the asset probe with a timeout. |
| c73e73b2 | Configure the storage binding for Pages deployment. |
| b9eb4af3 | Correct build dependency declarations. |
| 6d25d66d | Restore workspace package dependencies for the browser build. |
| 57888cac | Repair the route back to the lobby from the training navigation. |
| ef6f5260 | Merge the existing embedded-training active-state implementation. |
| 9abf451b | Merge existing main branch changes. |
| 0fa02958 | Merge existing branch changes: Merge branch 'main' of https://github.com/ian030590/RehabTrainerHub. |
| d09f4f96 | Restore modal naming and separation of account and profile dialogs. |
| de3e68a4 | Correct the argument passed to the UFOV threshold calculation. |
| 4e163882 | Route existing assessment phases through the shared lifecycle. |
| 4d0dba14 | Fix traversal of locale dictionaries in the naming and translation checks. |
| f5159b45 | Repair the existing eye tracking setup messages. |
| 288b0bfa | Correct the CI build. |
| 150de638 | Correct the CI build. |
| cfbcb4b8 | Merge the trainer runtime reconstruction. |
| 8b0a80ba | Tooling, configuration or release evidence (ci.yml, deploy-cloudflare-pages.yml). |
| 356fb969 | Correct the CI build. |
| b7645fcf | Correct the CI build. |
| 9a0499df | Merge existing branch changes: Merge branch 'main' of https://github.com/ian030590/RehabTrainerHub. |
| 741448d9 | Remove obsolete documentation. |
| 5bf75c54 | Merge existing branch changes: Merge branch 'main' of https://github.com/ian030590/RehabTrainerHub. |
| 3ad10231 | Correct component export naming. |
| 511a8e7e | Change workspace file linking. |
| a482bfc9 | Repair OAuth compatibility for the existing embedding flow. |
| 2e2b8c15 | Rename the class-name utility. |
| 48847053 | Repair the Cloudflare dependency declaration. |
| 1e4fcae9 | Remove superseded configuration plumbing and reset the existing training state on exit. |
| 1bd66804 | Repair oculomotor training startup. |
| 69e780fa | Restore the live camera preview label during tracking setup. |
| a220d55d | Adjust page metadata and canonical indexing. |
| 6b4c0efb | Add English search aliases to metadata. |
| 7a15b268 | Relocate official sources and configure workspace aliases. |
| fca84ccf | Refresh existing catalog image assets; gameplay capture provenance is covered by the preview decision. |
| 45c7ff4d | Restore the tutorial rules presentation after the game workspace move. |
| 42c2f14b | Add research score collection. |
| 7617416d | Restore legacy launch and installation destinations. |
| fe16b67c | Refine existing test coverage. |
| 18c5b7c4 | Tooling, configuration or release evidence (check-driving-rehab-core.test.mjs). |
| 4054badc | Correct the fullscreen target used by the legacy dialog. |
| 1958b81f | Correct round limits when loading existing settings. |
| 652af59f | Restore accessible labels when rendering package configuration options. |
| 63dd9c83 | Reopen the existing modal after fullscreen to restore its stacking order. |
| 2da31f57 | Add trial rows to legacy score records. |
| 1541eb3d | Harden anonymous record deployment. |
| b737545b | Align result payload limits with the Hub API. |
| 0d728c17 | Exercise Builder authorization in tests. |
| 2f2d7cfe | Delete tracked synchronization-conflict copies. |
| 5e5ff441 | Merge the Builder deployment fix. |
| 117a720a | Test the existing Builder submission flow. |
| 30faa270 | Verification or workflow change: follow Hub helper naming rule. |
| 376cbfaf | Merge the existing Builder end-to-end tests. |
| 44b606b9 | Restore the existing spotlight stylesheet and prevent clipping in the drawing tutorial. |
| 176d6e8f | Tooling, configuration or release evidence (package.json, package-lock.json). |
| cbdc1348 | Correct Vite configuration identifier names. |
| cbdc0d46 | Repair workspace build ordering and missing shell fallback. |
| 7dcc0aa7 | Repair language context wiring for the migrated activity. |
| 873fb7d5 | Update project documentation. |
| 0171dbfa | Decouple launch sessions and release selection from Hub deployments. |
| 8a9a9262 | Verification or workflow change: verify deployed R2 game flow. |
| 6d9fe30c | Record release or verification evidence: record final R2 platform deployment. |
| e22e2d36 | Restore the registered launch and game-owned metadata. |
| f5ee67ab | Document R2 migration verification. |
| 2f3d9903 | Block retired copies of assets after game migration. |
| da770e3e | Record release or verification evidence: record asteroid R2 production checks. |
| 830eba81 | Record release or verification evidence: record asteroid 2.0.1 deployment checks. |
| 65220eac | Repair standalone hand launcher startup after bundling. |
| f4eca309 | Record release or verification evidence: record R2 production checks. |
| eb47129a | Record release or verification evidence: record 2.0.2 rollout checks. |
| f4b98593 | Record release or verification evidence: record verified R2 rollout. |
| d1fa5c4d | Record release or verification evidence: record scrollbar fix checks. |
| 4904e98d | Record release or verification evidence: record viewport fix deployment. |
| dfb507b0 | Record release or verification evidence: record fullscreen game releases. |
| bf87f3cb | Make the browser fixture wait for fullscreen geometry. |
| 7238a7fc | Record release or verification evidence: record moving-card production release. |
| 14063528 | Route the existing trusted eye proxy through Worker Functions. |
| bb02a72f | Restore the preview policy after HTTP redirect. |
| 2a41de41 | Preserve the trusted parent origin for the eye proxy. |
| 8bb3a1e9 | Record release or verification evidence: record approved eye release. |
| d3c999fe | Verification or workflow change: verify production eye migration. |
| 870ac027 | Record release or verification evidence: finalize eye deployment receipt. |
| 2fe8cc60 | Record release or verification evidence: record filter sheet deployment. |
| 5c49b9f0 | Record release or verification evidence: record verified R2 release. |
| 663091e8 | Record diagnostic commands and expected calibration measurements. |
| de8d01d7 | Record release or verification evidence: record verified R2 settings release for eight games. |
| 4a278a35 | Verification or workflow change: normalize driving source hash line endings. |
| aeff24a1 | Record the verified driving R2 release. |
| 682afd20 | Record release or verification evidence: record verified R2 release. |
| 752ecd65 | Document branch and delivery policy. |
| 50ab25a7 | Tooling, configuration or release evidence (dependabot.yml). |
| 87c632d1 | Record release or verification evidence: record verified R2 antislop release for ten games. |
| 6b6b862c | CSS source registration and cleanup include a sync-conflict copy. The live source uses the shared design tokens. |
| c0b256e8 | Merge existing branch changes: Merge branch 'main' of https://github.com/ian030590/RehabTrainerHub. |
| bddd7df6 | Record release or verification evidence: record verified 2.1.0 release. |
| b0fbc19e | Document the Workers migration plan. |
| 25620d7c | Migrate platform deployment to Workers. |
| 26834ca9 | Record release or verification evidence: record first Workers deploy attempt. |
| 5ea74d6b | Configure the Hub Worker custom domain. |
| 65e0fd4d | Restore the Hub route on the Worker. |
| f61162f7 | Record release or verification evidence: record Workers versions after the route fix. |
| eaa5af02 | Retire Pages deployment projects. |
| 85bd32b7 | Record release or verification evidence: record Pages retirement and final Workers checks. |
| 7cba980a | Remove retired trainer domain infrastructure. |
| 9dacdba4 | Record release or verification evidence: record the retired route cleanup and wrangler's route behavior. |
| f184409a | Remove a duplicate instruction file. |
| 596870ff | Delete a duplicate stylesheet created by file synchronization. |
| 9c3f4086 | Record release or verification evidence: record the driving-rehab 2.1.1 release and production checks. |
| a828d84a | Record release or verification evidence: record the hart-chart 2.0.3 release and production checks. |
| 41e62b6c | Record release or verification evidence: record the hart-chart 2.0.4 release and production checks. |
| f34b1b37 | Tooling, configuration or release evidence (hart-chart-browser (conflicted).mjs). |
| 48d39efb | Record release or verification evidence: record the 21 brain-training releases and production checks. |
| 6aecdb5b | Record release or verification evidence: record the 16 click and keyboard game releases and production checks. |
| 7e81cf1b | Remove the unused shared implementation after game migration. |
| cc078351 | Record release or verification evidence: list the 21 tutorial Stop border re-release candidates. |
| 19de5889 | Record release or verification evidence: record the UFOV and 21 Stop border releases and production checks. |
| 07ac1082 | Verification or workflow change: ignore loads canceled when the page removes their iframe. |
| 4da7e9e1 | Change CI execution. |
| 6a4d42b2 | Name the raw-data synchronization worker. |
| 536e0409 | Enable Worker logs for the synchronization job. |
| 9868baa5 | Change redirect handling for the feed backend. |
| 1407dcfb | Change redirect handling for GitHub review requests. |
| ced21983 | Change redirect handling for pCloud requests. |
| 7c68034c | Adjust CI configuration. |
| bc1fecd2 | Add pre-push CI verification. |
| 63f8bccd | Fix the hook executable bit. |
| efee88d7 | Record release or verification evidence: add release receipts for pixelfx feedback versions. |
| 5be9be6c | Fix storage, authorization and account-switch failures. |
| 43861da8 | Schedule the raw-data sync worker. |
| 8056d45f | Add game-team development workflows and templates. |
| 87709836 | Unify Wrangler environment settings. |
| 16d46aac | Verify the archive checksum during synchronization. |
| 2ad6de32 | Verification or workflow change: wait for confirmed progress after retry. |
| 9ecd42ec | Bundle the existing pinned eye models so clean builds resolve them. |
| 1175248d | Parallelize CI and remove the local pre-push hook. |
| 1b9cc0b3 | Change CI sharding and the deployment fallback. |
| 464acef9 | Correct release test fixtures and remove sync-conflict copies. |
| 61fb05a4 | Verification or workflow change: stop writing stdin to codex-agent runs that exit before reading it. |
| 6fc3d8a5 | Verification or workflow change: check UFOV startup cancellation through the pause controller. |
| cf87e187 | Record release or verification evidence: record the 55 chrome-rollout releases. |
| 70d5e082 | Verification or workflow change: fix two hart-chart browser fixture races. |
| 4dae99ad | Record release or verification evidence: record the hart-chart 2.2.0 release. |
| 8d721b1d | Record release or verification evidence: record the brake-reaction 1.1.0 release. |
| 0a03629e | Record release or verification evidence: record the brake-reaction 1.2.0 release. |
| 4bb6bb77 | Record release or verification evidence: record the brake-reaction 1.3.0 release. |
| c3a2e380 | Remove unreferenced trainer and reference-list styles. |
| 1b6d2dac | Verification or workflow change: upgrade Node to 26 LTS. |
| 3029f4d9 | Record release or verification evidence: record 56 game releases for mobile and tablet layout. |
| 161b577f | Change how deployment obtains Wrangler credentials. |
| 468231f9 | Verification or workflow change: fix pre-existing Brave and Codex wrapper test failures. |
| 76149f27 | Record release or verification evidence: record 56 game releases for rounded result screens. |
| e143bcec | Record release or verification evidence: record asteroid-shield 2.1.3 release. |
| 98b7819d | Preserve queued records through account changes. |
| 962e2593 | Optimize record pagination and parallel reads. |
| 22c6b2e3 | Remove declarations and modules with no live callers. |
| fa8efbdf | Cache catalog responses at the edge. |
| 5aff7fea | Read official releases from one aggregate catalog. |
| b9c9bc9c | Parallelize reads of registered games. |
| fa2500ea | Add backend timing information to the HTTP response. |
| 26f2fdd3 | Record release or verification evidence: record ufov 2.2.3 release. |
