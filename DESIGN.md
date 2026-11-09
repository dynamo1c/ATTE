---
name: MEI Attendance
description: Attendance, marks and parent alerts for MEI Polytechnic, Bengaluru, laid out like a ruled railway chart.
colors:
  coach: "#1e3a78"
  coach-deep: "#172e61"
  coach-night: "#11234b"
  coach-mist: "#b9c8e8"
  coach-tint: "#eef2fa"
  focus-blue: "#3d5da6"
  chart-ground: "#f2f3ef"
  sheet: "#ffffff"
  ink: "#16181d"
  rule: "#c7cbd3"
  rule-soft: "#e3e5e9"
  hairline: "#dde0e4"
  ink-muted: "#4d5363"
  ink-faint: "#5f6575"
  paper-grey: "#ebedea"
  alarm-red: "oklch(50.5% 0.213 27.518)"
  alarm-red-pale: "oklch(97.1% 0.013 17.38)"
  open-amber: "oklch(76.9% 0.188 70.08)"
  open-amber-pale: "oklch(98.7% 0.022 95.277)"
  open-amber-cell: "oklch(96.2% 0.059 95.617)"
  clear-green: "oklch(52.7% 0.154 150.069)"
  clear-green-pale: "oklch(98.2% 0.018 155.826)"
typography:
  figure:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "\"tnum\" 1"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
  title:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
  body:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
  body-desk:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  label:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.025em"
  small:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
  band:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
  micro:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 400
  code:
    fontFamily: "Atkinson Hyperlegible Next, Noto Sans Kannada, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    letterSpacing: "0.03em"
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
rounded:
  sm: "3px"
  md: "5px"
spacing:
  cell-gap: "4px"
  gap: "8px"
  row-y: "10px"
  sheet: "16px"
  section: "20px"
components:
  button-primary:
    backgroundColor: "{colors.coach}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.coach-deep}"
  button-primary-active:
    backgroundColor: "{colors.coach-night}"
  button-secondary:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-ghost:
    textColor: "{colors.coach}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.coach-tint}"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "44px"
  sheet:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.md}"
    padding: "{spacing.sheet}"
  status-cell-alarm:
    backgroundColor: "{colors.alarm-red}"
    textColor: "{colors.sheet}"
    typography: "{typography.code}"
    rounded: "{rounded.sm}"
    height: "28px"
    width: "56px"
  status-cell-open:
    backgroundColor: "{colors.open-amber}"
    textColor: "{colors.ink}"
    typography: "{typography.code}"
    rounded: "{rounded.sm}"
    height: "28px"
    width: "56px"
  status-cell-clear:
    backgroundColor: "{colors.clear-green-pale}"
    textColor: "{colors.clear-green}"
    typography: "{typography.code}"
    rounded: "{rounded.sm}"
    height: "28px"
    width: "56px"
  nav-rail:
    backgroundColor: "{colors.coach}"
    textColor: "{colors.coach-tint}"
    width: "240px"
  nav-rail-active:
    backgroundColor: "{colors.chart-ground}"
    textColor: "{colors.coach-night}"
    rounded: "{rounded.md}"
---

# Design System: MEI Attendance

## Overview

**Creative North Star: "The Reservation Chart"**

Every screen behaves like the printed chart pasted beside a railway coach door: a coach-blue band names where you are, and under it a white ruled sheet lists names down the left with one short status word in the same place on every row. A teacher holding a phone in a bright classroom, or the principal glancing between meetings, reads the answer from arm's length without opening anything. The college's own printed department timetable is the other source: the Attendance grid is laid out like that sheet.

The system is flat, ruled and dense. Depth comes from three tones only (blue band, pale chart-paper ground, white sheet) and 1px hairlines between rows. Colour is spent on state, not decoration: an alarm (short attendance, a missed class) is a solid red field, open work is amber, and the all-clear is pale. Atkinson Hyperlegible carries the English (drawn so 0/O, 1/l/I and 5/S never mix up on a phone in a bright room); its Mono is the chart's printed lettering for codes, register numbers and status words; Noto Sans Kannada picks up Kannada text.

This is plain Tailwind in a handful of shared components (`src/components/ui.tsx`, `filters.tsx`, `marks.tsx`). Tailwind's `slate-*` and `blue-*` scales are remapped in `globals.css` to the college palette, so any ordinary `slate`/`blue` class already speaks the system. New screens should be assembled from those components rather than new styling.

**Key Characteristics:**
- Coach-blue shell (rail on laptop, top band on phone) with the official logo on a white plate.
- Chart-paper ground; white ruled sheets with 1px hairlines; no floating cards.
- Status in a fixed-width cell at the right end of the row, same place every row.
- Flat colour fields for state: alarm solid, open amber, all-clear pale.
- Atkinson Hyperlegible Next for text, Atkinson Hyperlegible Mono caps for codes and status words, Noto Sans Kannada for Kannada; tabular figures everywhere.
- Phone first: rows reflow instead of scrolling sideways; 44px targets; bottom task bar.

## Colors

A cool ink-and-paper neutral set with one institutional blue, plus three state colours that only ever mean state.

### Primary
- **Coach Blue** (`coach`, Tailwind `blue-700`): the shell band and rail, primary buttons, links, the active tab underline, the browser theme colour. It is the college's frame around the work.
- **Coach Deep / Coach Night** (`coach-deep`, `coach-night`; `blue-800` / `blue-900`): hover and pressed primary buttons, rail hover, active rail text.
- **Coach Mist** (`coach-mist`, `blue-200`): text selection and the rail's group labels.
- **Coach Tint** (`coach-tint`, `blue-50`): hover on rows, row links and ghost buttons; the selected item in the phone Menu; a filter select that has a value.
- **Focus Blue** (`focus-blue`, `blue-500`): the one 2px focus ring, offset 2px, on everything.

### Neutral
- **Chart-Paper Ground** (`chart-ground`): the page background behind every sheet, and the active rail item, so the current section visibly joins the page.
- **Sheet White** (`sheet`): tables, cards, filter fields, the bottom bar.
- **Ink** (`ink`, `slate-900`): body and headings.
- **Ink Muted** (`ink-muted`, `slate-600`): subtitles, secondary row lines, counts.
- **Ink Faint** (`ink-faint`, `slate-500`): table header labels, placeholders, outline status cells.
- **Rule** (`rule`, `slate-300`): sheet borders, header underlines, button and input strokes.
- **Hairline** (`hairline`, `slate-200`): the line between rows and under a card header.
- **Rule Soft** (`rule-soft`): the row divider when a chart table reflows on a phone.
- **Paper Grey** (`paper-grey`, `slate-100`): the neutral Badge and disabled fields.

### Tertiary (state only)
- **Alarm Red** (`alarm-red`, Tailwind `red-700`) / pale (`red-50`): short attendance, absent, a missed (locked) class, low marks.
- **Open Amber** (`open-amber`, `amber-500`) / cell (`amber-100`) / pale (`amber-50`): work still to do: not taken, being entered, waiting for a decision.
- **Clear Green** (`clear-green`, `green-700`) / pale (`green-50`): done, present, nothing waiting; solid only for marks shown to parents.
- Blue and violet tones exist on Badge and StatusCell for neutral facts (editable until, substitute marking); they never signal alarm.

### Named Rules
**The State-Only Colour Rule.** Red, amber and green mean alarm, open and clear, and nothing else. Never use them for decoration, category colour or branding.

**The Alarm-Is-Solid Rule.** A count that needs action is a solid field (white on red, ink on amber); when the same count is zero it turns pale green. The eye finds the solid cells first. The marks strip is the one place green is solid: a test shown to parents is finished.

**The Light-Only Rule.** `color-scheme: light`. There is no dark mode; screens are read in bright classrooms and on projectors.

## Typography

**Display Font:** none (no display face)
**Body Font:** Atkinson Hyperlegible Next (Latin), then Noto Sans Kannada (Kannada subset), loaded by `next/font`. **Code Font:** Atkinson Hyperlegible Mono.
**Label/Mono Font:** the same face; `font-mono` is mapped to it too

**Character:** one plain, slightly narrow sans that renders English and Kannada with equal weight, so a parent page in both languages looks like one document. Tabular figures are on globally (`tnum`), so numbers line up down every column.

### Hierarchy
- **Figure** (600, 1.875rem, line-height 1): the number in a report summary strip; the dashboard headline line uses 2.25rem. Red or amber only when it needs action.
- **Headline** (600, 1.5rem, 1.25, balanced wrap): the page title in PageHeader. One per page.
- **Title** (600, 0.9375rem): a sheet's header.
- **Body** (400, 0.9375rem on phones, 0.875rem from 768px): rows, forms, buttons. Subtitles cap at `max-w-prose`.
- **Label** (600, 0.75rem, uppercase, 0.025em): table column headers only.
- **Code** (Mono 700, 0.75rem, 0.02em, uppercase): the `.code` class. Status words, class and department codes, test short names (T1, P2, Final), rail group labels.

### Named Rules
**The Legibility Rule.** Two cuts of one family: Atkinson Hyperlegible Next for reading, its Mono for anything a person copies or matches (codes, register numbers, statuses, marks). No third family; hierarchy comes from size and weight. Pale status cells carry a 1px edge in their own hue so they read as a box on white.

**The Condensed Code Rule.** Anything that is a code or a status word uses `.code`; running text never does.

## Layout

- **Shell.** From 768px: a fixed 240px coach-blue rail on the left (logo plate, grouped sections Daily work / Records / College / Administration, account at the foot); content in a `max-w-6xl` column with 24–40px side padding. Under 768px: a 56px sticky blue top band with the logo plate and the current section name, content at 16px side padding, and a fixed white bottom bar (Dashboard + three main tasks + Menu). The parent portal uses a blue header band and bilingual Tabs in a `max-w-4xl` column.
- **Page rhythm.** PageHeader, then Tabs (or a FilterBar on search-heavy lists), then sheets stacked 20px apart (`space-y-5`). Inside a sheet: 16px padding, rows 10px tall padding with hairlines between.
- **Chart tables.** A `Table` is a ruled table on a laptop. On a phone (under 768px) every row becomes an entry: the first cell is the name in Ink, other cells become small lines beneath it (prefixed by their `label`), and the `status` cell is pinned to the right. Cells marked `hide` drop out on phones. Nothing scrolls sideways.
- **Matrices on phones.** Registers and mark sheets (students × subjects, subjects × tests) keep their ruled table on a laptop. On a phone each row becomes a chart entry: the name, then a `ValueStrip` of equal cells (code on top, value under, red when short or low, amber when not shown to parents yet), and the total in the status cell. The per-column cells take `cell="hide"`; the strip sits in a `md:hidden` cell. Nothing in the app scrolls sideways.
- **Day timetable.** Classes down the side and periods across on a laptop, with a narrow vertical Lunch column; on a phone it turns round (periods down, one column per class) and fits the width.
- **Phone rules.** Every tap target is at least 44px (buttons `h-11`, inputs `min-h-11`, tabs `min-h-11`, bottom tabs 56px; on coarse pointers links inside rows get extra hit area). Main content keeps 96px bottom padding to clear the bottom bar. Fixed action bars sit above the bottom bar.
- **Print.** A4, 12mm margins: navigation, buttons and `.no-print` vanish, tables print in full, rows do not break.

## Elevation & Depth

Flat. Depth is three tonal layers (coach band, chart-paper ground, white sheet) and 1px rules. Sheets, rows, buttons and the menu sheet carry no shadow.

### Shadow Vocabulary
- **Action bar** (`box-shadow: 0 -2px 8px rgb(22 24 29 / 0.06)`): only on the fixed save bar at the bottom of attendance marking and mark entry, so it reads as lying over the list that scrolls under it.

### Named Rules
**The Ruled-Not-Raised Rule.** Separate things with a hairline or a tone step, never a shadow. The save bar is the single exception.

## Shapes

Nearly square. Status cells, badges and marks-strip cells use 3px corners; sheets, buttons, inputs and the rail's active item use 5px. No pills, no circles, no fully rounded chips. Borders are 1px (`rule` for a sheet's outline, `hairline` between rows); emphasis borders are 2px (active tab underline, focus ring) or 3px (bottom-bar active marker).

**The No-Pill Rule.** Nothing is fully rounded. A cell is a cell.

## Components

### Buttons
Plain and firm. `buttonClass(variant, size)` / `LinkButton`.
- **Shape:** gently squared (5px), 44px tall on phones, 40px from 768px; `sm` is 36px.
- **Primary:** white on Coach Blue, deeper blue on hover and press. One per area: Save, Done, Import.
- **Secondary:** white with a Rule stroke, ink text; for Cancel, Print, Download.
- **Danger:** white with a pale-red stroke and red text; never a solid red button.
- **Ghost:** Coach Blue text, Coach Tint on hover; for in-row actions.
- **Focus / disabled:** the global focus ring; disabled at 60% opacity.

### Status cell vs Badge
- **StatusCell:** the row's answer, in a fixed box (28px tall, at least 56px wide, `.code` caps), placed in the `Td cell="status"` column or at the right of a RowLink. One or two words: Short, Take, Shown, Not started. Use `solid` for an alarm count above zero and for the finished marks state; pale for in-progress or clear; `outline` for not started.
- **Badge:** a small pale tag inside running text or a header (Inactive, Waiting, Editable until 12 Nov, substitute marking). Never the row's main status and never in the status column.

### Sheets (Card)
- **Corner Style:** 5px. **Background:** white on the ground. **Border:** 1px Rule. **Shadow:** none.
- **Header:** optional title row (min 48px) with a hairline under it; actions sit on the right.
- **Internal Padding:** 16px, or `flush` when the body is a Table or a list of RowLinks.

### Tables
- `Th`: uppercase Label in Ink Faint over a Rule underline. `Td`: 10px vertical padding, hairline under.
- Use plain `Table` (chart) for every list of people, classes or subjects. Mark the status column `cell="status"`, give secondary columns a `label`, and `cell="hide"` for columns a phone can do without.
- Use `ValueStrip` (in a `md:hidden` cell) for matrix rows on phones; hide the per-column cells there with `cell="hide"`.

### RowLink
A chart row that opens something: text on the left, an optional StatusCell, a drawn Chevron on the right, at least 56px tall, Coach Tint on hover. Use it for lists on dashboards and in sheets.

### Inputs / Fields
- **Style:** white, 1px Rule stroke, 5px corners, 44px tall on phones (40px from 768px), 0.9375rem text on phones so iOS does not zoom.
- **Focus:** stroke turns blue with a soft 2px blue ring.
- **Disabled:** Paper Grey fill.
- Width and vertical padding given by the caller replace the defaults (`fieldClass`).

### Browse first
Long catalogue lists (Classes, Subjects, the Shortage and Low marks reports) open on one ruled row per department with its key figure (and a status cell when something is wrong); a tap opens that department, with a back link and semester Tabs. People click down to what they want instead of filtering a long list. A single-department user skips straight to their department.

### FilterBar
Every long list gets one. A plain GET form, so filters live in the URL and the page renders on the server: a changed select or checkbox applies at once, search applies on Enter, and without JavaScript a Show button does both. Two columns on phones, one wrapping row from 640px. A select that is filtering turns Coach Tint with a blue stroke; a count line and "Clear filters" link sit under the bar.

### Tabs
Views of one page, kept in the URL. Text links with a 2px Coach Blue underline on the current one; an amber `.code` count marks views with open work. The parent portal uses the same Tabs with the Kannada label under the English.

### Navigation
- **Rail (laptop):** Coach Blue, 240px, grouped with mono caps group labels in Coach Mist; items 40px tall in pale text, deeper blue on hover. The current item takes the ground colour with a 5px left-rounded edge, so it reads as joined to the page.
- **Phone:** blue top band with the section name (pages using PageHeader `section` hide their own title on phones because the band already shows it). White bottom bar with four tasks and Menu; the current one has a 3px Coach Blue marker on top. Menu opens a modal dialog sheet listing every section in two columns, grouped like the rail, with the account at the foot.

### PageHeader
Title, optional subtitle and actions; `back` adds a drawn left Chevron link above. Pass `section` when the title equals the nav section name.

### Stats
A report summary: figures in one ruled strip joined by 1px rules (two columns on phones, one row from 1024px), not separate boxes. Only on report-style pages; dashboards use a single headline line and chart rows instead.

### Marks strip (PartStrip)
A subject's tests as a row of equal 44px cells (T1, T2, P1, P2, Act, Final): solid green with white text when shown to parents, amber cell with the number of marks in when being entered, white outline with a dash when not started. Each cell links to its test when the viewer may open it. Show `PartLegend` once above the list.

### Day timetable cell
Each class period is a small ruled cell: subject in mono bold, teacher, then a state line. Done is pale green, Take / Not taken is amber with an amber stroke, Missed is pale red, Later is white, and Not held / Cancelled stay in the grid in grey with the subject struck through. The viewer's own periods get a 2px blue ring.

### Chevron
The only arrow: a drawn 16px SVG stroke (right, left, down). Used for row links, back links and "see all" links.

## Do's and Don'ts

### Do:
- **Do** build lists as `Table` rows with the status in `Td cell="status"`, or as `RowLink`s with a StatusCell on the right.
- **Do** open long catalogue lists on a department list and click down (Browse first); keep a FilterBar for search-heavy lists (Students, Marks, Leave, Messages, Audit). State lives in the URL either way.
- **Do** use `.code` mono caps for status words and codes, and keep them to one or two words.
- **Do** keep every tap target at least 44px tall on phones and check the screen at phone width.
- **Do** use the existing `slate-*` / `blue-*` classes and the shared components; they already carry the palette.
- **Do** keep a cancelled or not-held period visible and struck through rather than removing it.
- **Do** show the official logo on its white plate in the blue band; never recolour or redraw it.

### Don't:
- **Don't** build rows of separate KPI tiles or boxed number cards; use one ruled Stats strip on reports, a headline line on dashboards.
- **Don't** use pill shapes or fully rounded chips; corners stay at 3px or 5px.
- **Don't** use text glyph arrows (→, ›, ») as navigation; use the drawn Chevron.
- **Don't** add shadows; the fixed save bar is the only shadowed element.
- **Don't** make a table scroll sideways on a phone; reflow matrix rows into a `ValueStrip`.
- **Don't** use red, amber or green for anything except state.
- **Don't** add a second typeface or a dark mode.
- **Don't** use Badge as a row's main status; that is StatusCell's job.
