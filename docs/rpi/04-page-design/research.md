# 04-page-design — Research

Goal: restyle the page (`src/web/sketch.ts`, `public/web_graphics/project.html`) as a small dark
real-time transit dashboard. Page only: no change to the server, the model or the WebSocket messages.
There is no Java behaviour to port. The page is our own (`webapp/web_graphics/sketch.js` was ported
in 03-server). What limits the work is what the e2e suite checks.

## 1. The page today

- `project.html` has no CSS and an empty `<body>`. The browser's default 8 px body margin plus a
  `windowWidth × windowHeight` canvas means a 1280×720 window **scrolls** (canvas 1280×720 at (8, 8)).
- One full-window p5 canvas (`sketch.ts:312`), `clear()`ed every frame (`sketch.ts:413`), so outside the
  drawn shapes it is transparent and the white body shows through.
- Map image at `imageX = 250`, `imageY = 1` (`sketch.ts:57-58`), 900×600, style `dark-v9`
  (`sketch.ts:350-359`). The area left of the map (x 0–249) is the control column, the area below it
  (y 601–720) is empty.
- Controls are p5 DOM elements placed with `.position()` (absolute `left`/`top`), all 200 px wide:
  - time-steps slider top 65 (`sketch.ts:316-318`); line sliders top `170 + 100·i` (`sketch.ts:585`)
  - Start 550, Pause 580, dropdown 610, Show buses 640, Show trains 665 (`sketch.ts:320-347`)
- Labels and the "Sim Info" / "Run" bars are drawn **on the canvas** (`drawGui`, `sketch.ts:497-546`),
  in black, 12–16 px, default sans-serif font.
- Pause relabels its text node `Pause` ⇄ `Resume` (`sketch.ts:575-578`); Start swaps its handler to
  `doNothing` after the first click (`sketch.ts:553`). Neither is ever `disabled`.
- The dropdown has no label; its first option is `""` (`sketch.ts:337`). A line issue lasts
  `Issue.DURATION = 10` time units (`src/model/Issue.ts:5`).
- Canvas panels: observed vehicle at (260, 11), 340 wide, black α 180, white 12 px text, 15 px lines
  (`sketch.ts:96-100, 631-651`); stats panel right edge at `min(1150, width) − 10`, min width 220,
  not left of 610 (`sketch.ts:103-107, 657-674`); hover boxes black α 50 with white text
  (`sketch.ts:603-624`): hard to read on the dark map.
- The page counts the steps itself: `totalUpdates` counts the `update` messages sent while not paused,
  and it stops at `numTimeSteps` (`sketch.ts:401-409`). That is the "Step N / M" the user asked for. No
  new message is needed.
- p5 is 0.10.0. `_applyTextProperties` builds `ctx.font` as `normal <size>px <font>` with the font
  name **unquoted** (`public/web_graphics/p5.js:61906-61909`), so `textFont("system-ui, …, sans-serif")`
  works as a CSS font list.

## 2. What the e2e suite checks (viewport 1280×720, `playwright.config.ts`)

### Must stay (the behaviour of the page, not its look)

| Check                                                                                                                                                                                                                                                                              | Where                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Map at canvas (250, 1), 900×600 (`IMAGE_X`, `IMAGE_Y`, `toCanvas`); every pixel, click and hover test depends on it                                                                                                                                                                | `lib/gui.ts:18-35`                                                        |
| Map request: centre, zoom 13, 900x600, `dark-v9`                                                                                                                                                                                                                                   | `gui.spec.ts:64-84`                                                       |
| Bus (122,0,25), train (255,204,51), alpha `50 + 205·p/c`, 45×30 body                                                                                                                                                                                                               | `lib/gui.ts:307-315, 423-454`                                             |
| Stop fills green/yellow/red, 25 px circle, id text `#000000` at its centre                                                                                                                                                                                                         | `gui.spec.ts:184-247`, `stop-colors.spec.ts`                              |
| Routes black, 3–6 px thick, map grey 8 px beside them                                                                                                                                                                                                                              | `gui.spec.ts:249-290`                                                     |
| Hover texts `Num passengers: …`, `Capacity: …`, `CO2: …`, `People waiting: …`; hit boxes 25×15 / 13×13                                                                                                                                                                             | `gui.spec.ts:292-337`, `vehicle-filter.spec.ts`                           |
| Observed panel: text at x 268, y 16 + 15·i, fill `#ffffff`; pixel (585, 29) = black α 180 over the map; no panel → bare map there                                                                                                                                                  | `gui.spec.ts:380-455`                                                     |
| No other text at x 268, and no other text that is exactly a vehicle id (`"1000"`)                                                                                                                                                                                                  | `vehicle-filter.spec.ts:296, 321`                                         |
| Stats text x in [920, 1140), y in [11, 70); text x = `panelX + 8` with panelX 770 (window 1000) and 610 (window 800), so the 220 px minimum width and the 610 floor stay                                                                                                           | `stats-panel.spec.ts:28, 100-140, 205-218`                                |
| Every control's right edge ≤ 250                                                                                                                                                                                                                                                   | `stats-panel.spec.ts:129-137`                                             |
| Locators: `input[type=range]` (3), `button` with text `Start` / `Pause`\|`Resume`, one `select` with options `['', '10000 Campus Connector (Bus)', '10001 Express Train (Train)']`, `getByLabel('Show buses'/'Show trains', exact)`, its parent is a `DIV` whose text is the label | `lib/gui.ts:177-196`, `gui.spec.ts:60-61`, `vehicle-filter.spec.ts:70-79` |
| Start and Pause stay clickable at any time (second Start click, Pause before Start); a `disabled` attribute would make Playwright's `click()` wait and fail                                                                                                                        | `gui.spec.ts:86-134`                                                      |

### Check the old look (may change)

| Test                                     | Old values                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| case 28 (`gui.spec.ts:27-62`)            | slider tops 65 / 170 / 270, width 200; Start 550, Pause 580, dropdown 610, width 200  |
| case 70 (`vehicle-filter.spec.ts:59-98`) | checkbox divs left 10, tops 640 / 665, width 200; Start / Pause / dropdown tops again |

Nothing checks the canvas labels (`Sim Info`, `Run`, `Number of time steps to run: …`,
`Time steps between busses …`), the body background or the hover box colour.

## 3. Risks

- Any text drawn on the canvas is recorded by `frameTexts`. A new canvas text must not be a bare
  vehicle id, must not be drawn at x 268, and must not start with a stats or hover label.
- A hover box that is wider or more opaque must not cover a point a test reads while the pointer is
  still on a vehicle (case 58 reads (585, 29) with the pointer on train 2000).
- DOM elements over the canvas take its clicks: nothing may cover the map (x 250–1149, y 1–600).
- Another configuration with more than two lines pushes the line sliders into the Run group. This
  problem exists today too (sliders every 100 px).
