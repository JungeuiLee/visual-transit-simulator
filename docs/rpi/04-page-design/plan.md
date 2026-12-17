# 04-page-design — Plan

Input: `docs/rpi/04-page-design/research.md`, cited as "R§n".
Status: **approved and implemented.** Answers: title in the sidebar; accent `#4c9aff`; legend under
the map. Added at approval: an outline around the vehicle ids, light grey route lines (case 34 checks
the new colour), no `overflow: hidden` (a smaller window scrolls to every control), and the Run and
Filters groups move down with more than two lines (case 97, `three-lines.txt`). The positions in §2
were spaced out after the first screenshot; the table below has the final values (`src/web/layout.ts`).

## 1. Decisions

- **D1. The map does not move.** It stays at (250, 1), 900×600 (R§2). The title therefore goes at
  the top of the sidebar, not in a bar above the map. A top bar would push the map down and change
  `IMAGE_Y` and the fixed y values of the stats and observed-panel tests.
- **D2. Fit 1280×720.** `body { margin: 0 }` (no `overflow: hidden`: a smaller window must scroll), canvas `position: absolute; top: 0;
left: 0`. Today the 8 px margin makes the page scroll (R§1).
- **D3. Controls keep absolute `.position()`**, with new numbers in one constant table. The layout
  tests can then still check exact `top` / `left` / `width` values.
- **D4. Text in the sidebar and legend is DOM, not canvas.** It is sharper, the CSS font applies, and
  `frameTexts` sees nothing new (R§3). The canvas draws only the map, routes, stops, vehicles and the
  three panels.
- **D5. No `disabled` attribute.** Start after the first click and Pause before Start only _look_
  muted (CSS classes), because the tests click them (R§2).
- **D6. Nothing new for the server.** The step counter comes from `totalUpdates` and `numTimeSteps`,
  which the page already has (R§1).

## 2. Layout (1280×720)

```
x 0                250                                         1150   1280
  ┌─ sidebar ───────┬─ map (unchanged, 900×600) ───────────────────┐
  │ VTS Campus      │ [vehicle panel]                [stats panel] │
  │ Transit         │                                              │
  │ ● Running       │                                              │
  │ Step 12 / 50    │                                              │
  │ SIMULATION      │                                              │
  │ LINES           │                                              │
  │ RUN             │                                              │
  │ FILTERS         │                                              │
  │                 ├──────────────────────────────────────────────┤ y 601
  │                 │ legend: stops ● ● ●  · bus · train · empty→full│
  └─────────────────┴──────────────────────────────────────────────┘ y 720
```

Sidebar, x 0–249, padding 16, controls 218 px wide (16 → 234, so ≤ 250):

| y (top, 2 lines)        | Element                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------- |
| 16                      | Title "VTS · Campus Transit"                                                            |
| 46                      | Status: coloured dot + `Ready` / `Running` / `Paused` / `Finished`, then `Step 12 / 50` |
| 80                      | **SIMULATION** heading                                                                  |
| 110 / 130               | Label "Time steps" (value on the right) / time-steps slider                             |
| 166                     | **LINES · STEPS BETWEEN VEHICLES** heading                                              |
| 196 + 56·i / 216 + 56·i | Label "Campus Connector (bus)" ("5 steps" on the right) / line slider _i_ → 216, 272    |
| 308                     | **RUN** heading (each line more than two: +56 from here down)                           |
| 338                     | Start (primary, 36 px high)                                                             |
| 382                     | Pause / Resume (32 px)                                                                  |
| 426 / 446               | Label "Stop a line for 10 time units" (`<label for>`) / line dropdown                   |
| 494                     | **FILTERS** heading                                                                     |
| 524 / 550               | Show buses / Show trains                                                                |

Legend strip under the map, x 250–1149, y 612–708, DOM, built from the constants in
`occupancy.ts`. The colours on the map and in the legend therefore cannot drift apart:

- Stops: ● 0–4 waiting · ● 5–9 · ● 10+
- Vehicles: ▬ Bus · ▬ Train
- Load: a bus swatch from α 50 to α 255, labelled "empty → full" ("more solid = more passengers")

## 3. Colours and type

| Token       | Value     | Use                                                          |
| ----------- | --------- | ------------------------------------------------------------ |
| `--bg`      | `#15171a` | page, close to the `dark-v9` land colour                     |
| `--surface` | `#1c1f24` | sidebar, legend, inputs                                      |
| `--border`  | `#2b3038` | 1 px dividers                                                |
| `--text`    | `#e6e8eb` | main text                                                    |
| `--muted`   | `#9aa3ad` | headings, secondary text (contrast ≥ 4.5 : 1 on `--surface`) |
| `--accent`  | `#4c9aff` | Start, slider fill, focus ring, checkboxes, "Running" dot    |
| paused      | `#ffb020` | the Pause button and the status dot while paused             |

The single accent is blue, because no blue is used on the map (stop green/yellow/red, bus maroon,
train gold). The paused amber appears only while paused.

Font: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`, in CSS and in `textFont()` on the
canvas (p5 0.10 accepts a font list, R§1). Body text 13–14 px; no text under 11 px.

Controls (CSS only, in a new `public/web_graphics/style.css`):

- Start: filled accent, white text. After the first click it gets class `is-started` (muted look; no
  `disabled`, D5).
- Pause: outlined. While paused it gets class `is-paused`: amber fill, dark text, label `Resume`.
  Before Start it gets class `is-idle` (muted). It also gets `aria-pressed`.
- Sliders: custom track and thumb (`appearance: none`, accent fill).
- Select and checkboxes: dark surface, `accent-color`, visible focus ring.

Canvas panels (match the new style; the tested geometry stays):

- Observed-vehicle panel and stats panel: same place, size, fill (black α 180) and text positions.
  New: rounded corners (6 px), a 1 px `--border` outline, the system font. Text stays white 12 px in
  15 px lines, because the tests pin the fill, x and y (R§2).
- Vehicle ids: still black, with a 2 px light outline drawn first with no fill (only the black text is filled).
- Route lines: light grey (160, 168, 180), 4 px.
- Hover boxes: black α 200 instead of α 50 (readable), rounded, width fitted to the text with
  `textWidth`, right edge still at the pointer.

## 4. Steps

1. `public/web_graphics/style.css` (tokens, layout, controls) and `project.html` (link the CSS; static
   `<aside id="sidebar">` and `<div id="legend">` background panels behind the canvas).
2. `src/web/layout.ts`: the position table of §2 (pure constants).
3. `src/web/status.ts` (pure): `runStatus(started, paused, totalUpdates, numTimeSteps, sliderValue)`
   → `{ state: "ready" | "running" | "paused" | "finished", text: "Step 12 / 50" }`. Unit tests in
   `tests/unit/web/status.test.ts`: before Start (slider value), running, paused, finished, the
   paused-update quirk (a paused `update` does not count).
4. `sketch.ts`: remove `drawGui`; create DOM labels and headings; apply classes to the buttons;
   update the status and slider-value labels in `draw()` only when they change; build the legend; use
   `textFont`; restyle the panels and hover boxes. `update()`, `start()`, `pause()`, `mapClick()` and
   every message stay the same.
5. Tests (next section). Then `npm run check`, and a screenshot at 1280×720 for review.

## 5. Tests

**Must change (they check the old look):**

| Test                             | Change                                                                                                                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gui.spec.ts` case 28            | slider tops 65/170/270 → 130/216/272, width 200 → 218; Start/Pause/dropdown tops 550/580/610 → 338/382/446, width 200 → 218. Still exact values; options, min/max/value checks unchanged. |
| `vehicle-filter.spec.ts` case 70 | checkbox div left 10 → 16, tops 640/665 → 524/550, width 200 → 218; the other controls' tops as in case 28. The "inside 720" check stays.                                                 |
| `gui.spec.ts` case 34            | routes black (`isDark` midpoint, 3–6 dark px across) → light grey `ROUTE_RGB` (160, 168, 180): midpoint within 3 of that colour, 3–6 px across that are closer to it than to the map.     |

**Unchanged:** every pixel, colour, text, click, hover, stats and observed-panel test, and the
helpers in `lib/gui.ts`.

**New** (`tests/e2e/tests/page-design.spec.ts`, added to the `gui` project's `testMatch`):

- At 1280×720 the page does not scroll (`scrollWidth ≤ 1280`, `scrollHeight ≤ 720`), and every
  control is fully inside the window and left of x 250.
- The title is shown. The status is `Ready`, `Step 0 / 50` before Start, and follows the slider
  (`Step 0 / 7`).
- After Start the step number follows the `update` messages sent; Pause → `Paused` and Pause has
  `is-paused` + `aria-pressed="true"`; Resume → back.
- `getByLabel('Stop a line for 10 time units')` is the line dropdown.
- The legend shows the three stop colours and the bus and train colours (computed
  `background-color` equals the constants written out in `lib/gui.ts`) and the four labels.
- Nothing in the sidebar or the legend covers the map: `elementFromPoint` at the map's corners and
  centre is the canvas.

## 6. Open points

1. Title in the sidebar (D1, keeps the map and the tests) or a top bar (moves the map down ~48 px
   and changes `IMAGE_Y` and the fixed y values of many tests)?
2. Accent colour: blue `#4c9aff` OK?
3. Legend in the strip under the map (fills the empty area) or at the bottom of the sidebar?

## 7. Fix after CI: the page font depends on the machine

CI (GitHub `ubuntu-latest`) failed cases 32, 61, 62, 64, 71, 72 and 97; `npm run check` passed in
the sandbox. Cause: the page draws its text in `system-ui`, which Chromium on Linux takes from
fontconfig's default font: WenQuanYi Zen Hei in the sandbox, DejaVu Sans on the runner. (The old
page drew the ids in plain `sans-serif`, which Chromium maps to its own default, the same on both.)
Reproduced by installing `fonts-dejavu-core` in the sandbox: the same 7 failures, same pixel.

- **Vehicle ids.** "1000" at 14 px is 35.6 px wide in DejaVu (33.6 in WenQuanYi). With the 1 px
  outline it reached the body sample at (−17, −6) of bus 1000: pixel (348, 363). Now every id is
  measured (`measureText`, ink extents) and drawn smaller when it would leave its box
  (`fitTextSize`, `VEHICLE_ID_BOX` ±14 × ±7 of ink, outline included ±15 × ±8; stop ids
  `STOP_ID_BOX` ±11 × ±6). The anchor and the fill do not change.
- **Lines heading.** "LINES · STEPS BETWEEN VEHICLES" wrapped to two lines in DejaVu (37 px high,
  over the first line label). Now "Lines" with a short note "steps apart" on the right; the line
  rows show the number only. Headings are `white-space: nowrap` and cut with an ellipsis if a font
  is ever too wide. With "N steps" in the row, the longest name ("Campus Connector (bus)")
  was cut at value 10 in DejaVu.
- Checked with both fonts, sliders at their defaults and at their maximum: no sidebar or legend text
  is cut or wraps, nothing overlaps.
