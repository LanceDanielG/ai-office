# Dashboard design

For `dashboard.html`. One file. No network assets. No change to `server.js`.
Keep all element ids and all current features.

## 1. Colors

```css
:root{
  --bg:#0f1220; --panel:#1a1f36; --raised:#232946;
  --line:#353d66;      /* panel borders, decoration only */
  --control:#6b75a8;   /* borders of inputs and plain buttons */
  --ink:#eef0f8; --soft:#aab1cf;
  --accent:#4257d6;    /* main buttons, white text (old #5b74ff was too light) */
  --danger:#b3343f;    /* Stop button, white text */
  --gold:#ffd166;      /* focus ring, selection, title */
  --error:#ffb4b4;
}
```

Status chips. The status word is always shown, so color is never the only clue.

| Status | Background | Text |
|---|---|---|
| Idle | #353b5a | #eef0f8 |
| Working | #ffe08a | #161a2b |
| Done | #b8f0c0 | #161a2b |
| Needs approval (class `approval`) | #ffc48a | #161a2b |
| Error | #f8b4b4 | #161a2b |
| Stopped (new rule) | #cfd3e6 | #161a2b |

Department colors stay as in `SHIRT`.

## 2. Fonts

```css
--sans: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif;
--mono: ui-monospace, "Cascadia Mono", Consolas, "DejaVu Sans Mono", Menlo, monospace;
```

| Use | Font | Size / weight |
|---|---|---|
| Title | mono | 24px / 700, uppercase, letter-spacing 2px, gold |
| Section and department headings | mono | 14px / 700, uppercase, letter-spacing 1px |
| Tabs, chips, counters | mono | 13px / 700 |
| Body, inputs, buttons | sans | 14px / 400 (buttons 600) |
| Soft text | sans | 13px |
| Logs and report text | mono | 12px, line-height 1.5 |

## 3. Layout and controls

- Page: max width 1100px, padding 24px (12px under 600px).
- Order: header, task form, view tabs, Office or Cards, Reports.
- Spacing steps: 4, 8, 12, 16, 24px.
- Panels: `--panel`, 2px solid `--line`, radius 8px, padding 16px, shadow `0 4px 0 #080a14`.
- Inputs: `--bg`, 1px solid `--control`, radius 6px, min height 40px.
- Buttons: radius 6px, min height 40px, padding 8px 14px. Main buttons get `box-shadow:0 3px 0 #2b3a99`. On `:active`, move down 2px.
- Focus: `outline:3px solid var(--gold); outline-offset:2px`.

## 4. Header

A game-style top bar. One row. It wraps on small screens.

- Left: "AI OFFICE" title. Under it, the current line: "You are the CEO." plus `#summary`.
- Right: three counter chips (`--raised`, radius 6px, padding 6px 10px, 8px color square, then text):
  - "Working 2" (#ffe08a)
  - "Needs you 1" (#ffc48a). Counts Needs approval and Error.
  - "Done 4" (#b8f0c0)
- Counts come from `data.agents`. Do not add `aria-live` to them.

## 5. View tabs, form, reports

- Tabs: "Office" and "Cards". Active uses `--accent`. Inactive is plain. Add `aria-pressed`.
- Office canvas: keep 680x460. CSS `width:100%; max-width:1020px; min-width:560px`, centered. Wrap it in a div with `overflow-x:auto` so labels stay readable on phones. Border 2px `--line`, radius 8px.
- Form: same fields and order. "Give task" is the main button.
- Reports: plain buttons that wrap. Re-draw them only when the list of names changes. Today every update rebuilds them, so keyboard focus is lost.
- Report text: max height 320px, scrolls.

## 6. Cards

- Grid: `repeat(auto-fill,minmax(260px,1fr))`, gap 12px.
- Card: panel style, plus a 4px top border in the department color.
- Contents, top to bottom: name (15px / 700) with status chip, description, task, model with button, log.
- Button: "Give task" is plain. "Stop" uses `--danger`.
- Log: background #0a0c16, text #a6f0a6, max height 160px.

## 7. Flows and states

Flows (behavior does not change):

1. **Give task.** Pick an employee, add an optional folder and a task, press Give task. On success the task box clears and the status turns Working.
2. **Pick from Office or Cards.** Click a person or "Give task". The dropdown selects them and the task box gets focus.
3. **Stop.** In Cards, press Stop. In Office, click a running person and confirm.
4. **Read a report.** Press its name. The text shows below.

| State | What shows |
|---|---|
| Loading | `#summary`: "Connecting…". Counters show "–". Reports: "Loading reports…". Cards: "Loading the team…" (remove it when cards are built). |
| Empty reports | "No reports yet. Employees write them when they finish a task." (as now) |
| Idle office | Counters show 0. People stroll. |
| Server down | `#summary`: "Server not reachable. Run: node server.js" in `--error`. Counters show "–". Reset the color on the next update. |
| Task refused | Server message in `#problem` (as now). |
| Task not sent | `#problem`: "Could not reach the server." |
| Report fails to open | Report area: "Could not open that report." |

## 8. Game ideas

### Build NOW (only these three)

1. **Counter chips** in the header (section 4).
2. **Selection marker.** For the person under the mouse, and the one picked in the dropdown (not "main" by default, only after the CEO picks):
   - A gold diamond on the floor, 40x20px, centered on their feet, 2px line. Draw it after the floor, before desks and people.
   - A gold down arrow, 10x8px, above the head, clear of the status bubble (tip at feet y minus 58). It bobs 2px. It is still with reduced motion.
3. **Done sparkle.** When a person changes from Working to Done, show 8 small squares (3x3px, #ffd166 and #b8f0c0) rising from their head for 1.5 seconds. Compare with the last status in `seatPeople`. No sparkle on first load. No sparkle with reduced motion. The "done" bubble still shows.

### Build LATER

- Levels or XP per employee. The server keeps no history, so this needs a decision first.
- Sounds, with a mute button. Off by default.
- Coffee machine and breaks for idle people.
- Helpers walk to the CEO desk when handed work.
- Click a "Needs you" chip to jump to that person.
- Day and night windows from the local clock.

## 9. Accessibility checks

- Text contrast at least 4.5:1. Control borders and focus ring at least 3:1.
- Any CSS motion goes inside `@media (prefers-reduced-motion: no-preference)`. Canvas motion keeps using `still`.
- The canvas cannot be used by keyboard. Cards and the dropdown cover every action, so keep them.
- Keep the canvas `aria-label` and `role="alert"` on `#problem`.
