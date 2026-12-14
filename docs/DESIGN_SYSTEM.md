# Design system

Version for approval, 2026-12-14. **Open [design/mockups.html](design/mockups.html) in a browser and click around.** It is one file and works offline.

In the mockups, ray paths, coverage and angles are calculated. Echo heights are only drawn, and the page says so.

## Pick one direction

| | 1 Workbench | 2 Drawing board | 3 Instrument |
|---|---|---|---|
| Picture | ![](design/1-bench-dark.png) | ![](design/2-board-dark.png) | ![](design/3-field-dark.png) |
| Idea | Every view open at once, panels move and resize | The weld drawing is the screen. You type on its dimension lines | Looks and works like a flaw detector: large readings, large keys |
| Good | All data visible, fits your brief best, fast for experts | Learned in a minute, clear for reports and teaching | Best with gloves and on a tablet, one step at a time |
| Weak | Most to learn | Little room with 8 groups and many views | Few views at once, slow for experts |

**My recommendation: 1, with one thing from each of the others.** Workbench as the main layout. Dimensions you can type on in the section view, from 2. Large keys and readings as the tablet layout, from 3.

Light versions: [1](design/1-bench-light.png), [2](design/2-board-light.png), [3](design/3-field-light.png).

Try: drag the probe. Drag a label left or right to change its number. Click in the sector scan to move the beam. Press `Ctrl K`, `B`, `P` or `Ctrl Z`.

## Tokens (direction 1)

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg`, `panel`, `field` | `#171b21` `#20262e` `#12161b` | `#dfe4e9` `#f7f9fb` `#ffffff` | window, panels, inputs and views |
| `ink`, `mute`, `line` | `#eef2f6` `#a3afbc` `#39424e` | `#12181f` `#4d5965` `#b6c0ca` | text, second text, borders |
| `accent` | `#ffb020` | `#8a5200` | chosen thing, main action, probe |
| `leg1`, `leg2`, `leg3` | `#56b4e9` `#e69f00` `#cc79a7` | `#0072b2` `#a85f00` `#7a2f7a` | beam legs |
| `gap`, `ok` | `#ff6b6b` `#5fd0a5` | `#c62828` `#0b6b4c` | not covered, done |
| `flaw`, `trace` | `#ff4d5e` `#7fe0c3` | `#c4001d` `#00695a` | flaws, A-scan |

- **Type:** Inter for words, JetBrains Mono with equal-width digits for numbers. Sizes 12, 13, 14, 17, 24. Nothing below 12 px in controls.
- **Space:** steps of 4 px. Corners 4 px. No shadows except under dialogs.
- **Echo colours, 0 to 100 % screen height:** dark blue, blue, cyan, green, yellow, red. Red starts near 80 %. The colour bar is always on the screen.
- **TOFD:** plain grey, middle grey = zero.
- **Maps in dB:** one colour from light to dark in 3 dB steps, so it can be read without colour vision.

Measured on 2026-12-14: no text below 4.5 : 1 contrast in any direction or theme. Beam colours stay apart for the three kinds of colour blindness (smallest OKLab difference 8.5, where 8 is the goal). The legs also carry their number, so colour is never the only sign.

## Layout (direction 1)

```
+----------------------------------------------------------+
| file, undo, redo               model level     commands  |
+--------+----------------------------------+--------------+
| steps  | section                          | properties   |
| 1 to 8 |                                  | of the       |
|        +-----------------+----------------+ chosen thing |
| project| sector / TFM    | 3D             |              |
| tree   +-----------------+----------------+ coverage     |
|        | A-scan, B, C, D, TOFD  | readings | checks      |
+--------+----------------------------------+--------------+
```

- Panels dock, resize, stack and save as named layouts. Ready-made: Plan, Analyse, TOFD, TFM, Teach.
- Tablet: one large view, readings on top, keys of 44 px or more below.
- Phone: views and report only, no editing.
- Arabic: panels swap sides. Drawings, axes and numbers do not.

## Parts

| Part | Rule |
|---|---|
| Number field | unit inside, drag the label, arrow keys, Shift for x10, accepts `1/2"` and `12,5`. Wrong text goes back to the last good value with a short reason |
| View | title, model level, axis units, colour bar, readout under the cursor, PNG button |
| Cursor | one point in the part, shown in every view at the same time |
| Checks list | what is wrong first, then what to do. Click to jump to it |
| Explain panel | formula, your numbers in it, source, test |
| Command palette | every action and its shortcut |
| Library picker | search, filters, complete or incomplete mark, source link |
| Waiting | the old picture fades and a small bar runs. Nothing blocks |

## My own critique of the mockups

| Found | Done |
|---|---|
| Result box covered the right probe in direction 2 | Fixed |
| Third beam colour too close to the second for some users | Colour changed |
| Gate label sat on its line | Fixed |
| No colour bar, no cursor shared by all views | Not in the mockup. Required in the app |
| Section view uses little of its height for thin plates | App: zoom, pan and "fit" |
| Number fields 30 px high | Fine for a mouse. Tablet layout uses 44 px or more |
