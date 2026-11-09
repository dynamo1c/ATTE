---
version: 1
slug: "src-app-app-layout-tsx"
primary_target: "src/app/(app)/layout.tsx"
related_targets: ["src/app/parent/layout.tsx"]
---

Scope: the whole staff app (src/app/(app)/**), sign-in pages and parent portal. Mode: Operate. Phone first (375px) for teachers, HOD, principal, parents; laptop for office.

Job: take attendance from the department day grid, enter marks and show them to parents, decide leave, oversee departments. Constraints: no UI library, permissions on the server, Kannada for parents, official logo, formal plain copy.

## Direction contract

THESIS: Every list reads like the reservation chart beside a train door: a name, then a short status word in a fixed cell, readable at arm's length. Refuses the category default of white cards, KPI tiles and wrapping chips that scroll sideways on phones.

OWN-WORLD: Coach-blue shell band (#1E3A78) with the logo on a white plate; pale chart-paper ground (#F2F3EF); white ruled sheets with 1px hairlines as the only dividers; ink #16181D, never pure black. Status cells: flat fields in green (done/present/shown), amber (waiting/being entered), red (absent/short/missed), outline (not started). One face, Anek Kannada (Latin + Kannada), condensed width for codes.

STORY: Staff open the app and see their own next action first (class to take, leave to decide, departments short); they filter any long list by department, semester, class and status, and the chart rows tell state without reading sentences.

FIRST VIEWPORT: Phone: blue band (logo plate, page title, user), then the role's first job: teacher's next classes; HOD's department grid status and decisions; principal's department strip (7 code cells with % and red count) and needs-action rows. Bottom bar with 4 main tasks + More sheet. Desktop: blue left rail, same content wider.

FORM: Reservation chart (candidate 7 of 7; raises: fixed columns, cancelled stays struck, whole-cell marks strip, one face + hairlines, flat colour fields, active section joins the ground). seed:81f0b6f912683bf1

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
