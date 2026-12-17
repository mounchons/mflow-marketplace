# Interface design system

<!-- Written by /mflow:theme from the kit; refreshed by every /mflow:theme update that changes tokens or
     components. The interface-design skill reads this file before UI work. Do not edit it by hand or from a
     screen session: propose /mflow:theme update <what> instead, and theme rewrites it.
     Source of truth: docs/ui/design-system.md (decisions, components) and the Tokens file of AGENTS.md ## Stack. -->

## Precedence

- The kit decides; this file only mirrors it. The house style of mflow wins where it and the interface-design skill disagree: the navy sidebar is the one bold place, the bright hues (`--app-hue-*`) color what carries meaning (statuses, avatars, KPI tiles, category icons, counter badges), and token names stay `--app-*`.
- Screens are assembled only from the kit's components (`docs/ui/design-system.md`). No CSS, inline style, hex value or media query in a screen. A need the kit cannot express is a kit change first.
- Dates go through `FormField` type `date` or `DateRangeField`, never `<input type="date">`; months with their year through `FormField` type `month` or `MonthRangeField`, never `<input type="month">`.

## Direction and feel

- Look: TODO (copy `Look:` from design-system.md Decisions)
- Feel: TODO (the intent in words that mean something, e.g. "dense like a dispatch desk: many rows, read at a glance, act fast")
- Signature: TODO (the kit's one element that belongs to this product, and the component that carries it)

## Depth and spacing

- Depth: borders-only in the page flow (1px `--app-border`); the filter card and the table card are flat (radius 8px, no shadow); only what floats has a shadow (`--app-shadow-md` dropdowns and tooltips, `--app-shadow-float` dialogs and the drawer).
- Spacing: base 4px; steps 4 · 8 · 12 · 16 · 24 · 32. Panels pad 12px 16px; the main area pads per `--app-main-pad-x` and `-y`.
- Radius: 4px small controls and chips · 8px buttons, inputs, filter and table cards · 12px other cards, dialogs · full for badges and avatars.

## Hierarchy

- Type: IBM Plex Sans Thai; IBM Plex Mono for codes and plate numbers. Body 13 / 400 / line height 1.5.
- Scale: display 28 / 600 (KPI values) · page title 22 / 600 / -0.015em · panel title 15 / 600 · card title 13 / 600 · small 12 / 400 muted · label 11 / 500 muted, tracked.
- Three tiers in a cell or a card: value 500–600 in `--app-text` or `--app-heading` · label 11 / 500 `--app-text-muted` · meta 12 / 400 `--app-text-muted`. Numbers in tabular figures, right-aligned.
- One focal point per page: the list page's focal point is the table; a KPI strip or a work queue above it only when the screen row in `docs/ui/screens.md` asks for one.

## Component patterns

- Button: 32px high (`--app-control-height`), 28px small, radius 8px, 600; one solid primary per area, the rest outline or ghost.
- Input: 32px, radius 8px, filled everywhere (`--app-control-bg`, no frame until hover); focus white + primary border + 3px focus ring; invalid white + danger border.
- Field with a button (`FormField` `action`): copy, open, generate, look up: input and button on one line at every width, 8px apart, same height; the button outline with its icon, after the input (before it when pressed first); icon only when the line is at most 320px wide. Never under the input, never joined into one bar.
- Short choice (`ChoiceButtons`): at most 5 fixed options, the empty one counted, are radio buttons in view: separate 32px buttons with a ring that becomes a tick, the picked one in the primary tint with the same 1px border as the others, never thicker; statuses as pills in their hues; cards with an icon and a line when a description helps. Never a solid fill or a joined bar.
- Checkbox (`CheckButtons`): the same buttons, pills and cards with a 16px square box, radius 4px, instead of the ring; one yes or no is one button; in a table the box alone, with a dash for some of the rows.
- Select: 6 to 10 fixed options plain; more, or a list that grows with the data, a dropdown list with a search box on top (`SearchSelect`): closed it looks like the plain one; open a white box, 1px border, radius 8px, `--app-shadow-md`, rows 32px, about 8 in view, the picked row in the primary tint.
- FilterPanel: white card, 1px border, radius 8px, no shadow, pad 12px 16px; grid 4 → 3 → 2 → 1, gap 12px, keyword box spans two cells, buttons after the last field; labels 11 / 500 above fields; active filters as 24px chips (radius 4px, primary tint, primary text) in the same card.
- DataTable: a second card; head strip (title 15 / 600, meta 12 muted, tools right); header 34px white, sticky, labels 11 / 500 tracked muted; header search row 40px on `--app-bg` with white inputs; rows 52px, 12px side padding, hairline between, hover `--app-surface-muted`, selected `--app-primary-subtle`; second line 12px muted; codes mono 12 / 500 `--app-primary-text`; footer: page size, "แสดง 1–20 จาก N รายการ", pager of 32px squares, current page in primary.
- Row actions: icon-only buttons side by side in the first column (before the icons, row number and code; never at the row's end), 28px, no frame, muted icon, `--app-bg` hover, 4px apart, tooltip each; view, edit, others, danger last. Not grouped into a dropdown until the user asks.
- SidebarMenu: navy; items 32px on a wide screen (40px in the rail and the drawer), icon 16px, label 13 / 500, radius 4px, padded 0 8px, 2px apart; group headings 11 / 500 tracked muted, 16px 20px 4px. Breadcrumb 12px, current page 500.
- Dialog: 448, 640 or 896px, by its content; details and forms open here, never in a panel from the side; fields in the form grid, two to a row (one when the form's box is under 480px), gap 14px 16px, long fields alone, sections with a heading above about 8 fields.
- StatusBadge: a pill in the status's hue (tint, dot, label); two statuses never share a hue.
- Motion: 250ms for dialogs and the drawer; 120–150ms for hover and press; ease-out; nothing on page load.

## Project additions

<!-- Theme adds a line here when the kit gains a reusable pattern (used twice or more, with measurements). -->
