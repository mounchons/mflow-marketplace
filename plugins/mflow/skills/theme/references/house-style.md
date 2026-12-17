# House style

mflow's default look for a back-office kit: a dark navy sidebar, a white top bar, sky-blue as the brand color, a bright palette of hues that colors statuses, avatars and icons, IBM Plex Sans Thai at a dense 13px, and Font Awesome icons. It comes from a back-office UI kit the user chose on 2026-10-10 (a UI kit page, its `styles/tokens.css`, and its sample list, master-data and dashboard pages); the user asked for its colors as they are, bright and colorful. Every color, shadow and size below was read from that kit's tokens file, except those marked `[อนุมาน]`, which were read from its screenshots, and the text steps, which mflow adds (the kit has none) so that text in a color reaches 4.5:1. The type, the sizes, the filter card and the table came later, from a blue back-office sample screen the user gave on 2026-12-02 ("ใช้ font, font-size, table-style, table css, card filter ทำตามหน้าจอตัวอย่าง"); the sidebar, the colors and the hues stayed as they were.

[assets/tokens.css](../assets/tokens.css) holds these values. [visual-direction.md](visual-direction.md) says how a project starts from them: a customer's CI replaces the brand family and keeps the rest, and the `interface-design` skill (else `frontend-design`) adapts and critiques rather than inventing a new look, unless the user asks for one; every style this file does not fix follows the skill, and where they disagree this file wins. The look is the one described here, all of it: a dark sidebar, a white top bar, 32px filled inputs, 8px and 12px radii, framed secondary buttons, underlined tabs and colored avatars. A light sidebar, a frosted top bar over the content, 40px controls, larger radii, frameless soft buttons, segmented tabs or grey avatars make a different look, which the user does not want (2026-12-06); use it only when the user asks for it in words. The contracts in [component-contracts.md](component-contracts.md) say what each part does; this file says how it looks, and its rules land in the kit's stylesheet.

## Palette

| Role | Token | Value | Notes |
|---|---|---|---|
| Primary (fill) | `--app-primary` | `#0ea5e9` | buttons, active states, focus ring, icons, active nav bar |
| Primary dark | `--app-primary-hover` | `#0284c7` | hover |
| Primary text | `--app-primary-text` | `#0369a1` | links and codes on light surfaces, 5.93:1 |
| Primary 50 | `--app-primary-subtle` | `#f0f9ff` | active filter chip, selected row |
| Secondary | `--app-secondary` | `#6366f1` | indigo; secondary badges and accents |
| Sidebar | `--app-sidebar-bg` · `--app-sidebar-bg-2` | `#0f172a` · `#1e293b` | navy, and the second navy for raised parts and hairlines |
| Sidebar hover | `--app-sidebar-hover-bg` | `#334155` | |
| Success · Warning · Error · Info | `--app-success` … `--app-info` | `#22c55e` · `#f59e0b` · `#ef4444` · `#3b82f6` | fills, dots, icons |
| Their text steps | `--app-<tone>-text` | `#15803d` · `#b45309` · `#b91c1c` · `#1d4ed8` | text on white and on the tint (mflow's: Tailwind's 700 step) |
| Their tints | `--app-<tone>-subtle` | `#f0fdf4` · `#fffbeb` · `#fef2f2` · `#eff6ff` | badge and alert backgrounds |
| N-50 surface | `--app-surface-muted` | `#fafafa` | table header, hover |
| N-100 app background | `--app-bg` | `#f5f5f5` | behind cards |
| N-200 border | `--app-border` | `#e5e5e5` | |
| Control border | `--app-control-border` | `#cbd5e1` | outline buttons and button groups, 1.5px |
| N-400 hint | `--app-text-hint` | `#a3a3a3` | placeholders and decoration only (2.52:1) |
| N-500 subtext | `--app-text-muted` | `#737373` | |
| N-700 body | `--app-text` | `#404040` | |
| N-900 heading | `--app-heading` | `#171717` | |

## Hues

The kit's workflow colors, plus sky, are the house style's bright palette: `--app-hue-<name>` (fill), `-text` and `-subtle`. A customer's CI changes the brand family, never these.

| Hue | Fill | Text step | Tint | In the kit's job pipeline |
|---|---|---|---|---|
| sky | `#0ea5e9` | `#0369a1` | `#f0f9ff` | (the brand color) |
| blue | `#3b82f6` | `#1d4ed8` | `#eff6ff` | Open |
| indigo | `#6366f1` | `#4338ca` | `#eef2ff` | In transit |
| violet | `#8b5cf6` | `#6d28d9` | `#f5f3ff` | Pickup |
| cyan | `#06b6d4` | `#0e7490` | `#ecfeff` | Delivered |
| emerald | `#10b981` | `#047857` | `#ecfdf5` | Closed |
| green | `#22c55e` | `#15803d` | `#f0fdf4` | Receipt |
| yellow | `#eab308` | `#a16207` | `#fefce8` | Billed |
| amber | `#f59e0b` | `#b45309` | `#fffbeb` | Paid |
| red | `#ef4444` | `#b91c1c` | `#fef2f2` | Cancelled |

The fills are the kit's (sky and the four semantic hues from its brand and status colors; violet, cyan, yellow and emerald from its workflow colors), and so are the sky, blue, green, amber and red tints; the other tints are Tailwind's 50 step to match. Every text step reaches 4.5:1 on white and on its tint.

**Where color lives.** The house style is colorful through what carries meaning, while surfaces stay neutral (white cards on `--app-bg`), so the colors read as information:
- **Statuses:** each status of a pipeline takes a hue of its own in the `StatusBadge` dictionary, chosen by meaning, as the kit does: new or open in blue; moving through the work in violet, indigo and cyan; money and waiting in amber and yellow; done in green and emerald; cancelled or rejected in red. Two statuses never share a hue, and the dot plus the label carry the meaning, never the color alone.
- **People and companies:** an initials avatar in a gradient of two hues, the same colors for the same name every time.
- **KPI cards:** each card's icon tile takes a different hue.
- **Categories:** an icon set may give each key a hue (the kit colors each cost type: freight, driver, fuel, toll, loading), so a kind of thing has one color on every screen.
- **Counts:** counter badges on the bell, messages and cart are solid hues.

Actions stay calm next to them: one solid primary button per area, the others outline or ghost.

## Contrast

Each color has two jobs. The fill step (the kit's own hue) colors fills, dots, icons, focus rings, tints and the sidebar's active state. The text step colors text on light surfaces. So a code link in a table is `--app-primary-text`, never `--app-primary`, which would read at 2.77:1.

Solid fills with white text are the one place the house style sits below WCAG AA: white on primary is 2.77:1, on success 2.28:1, on warning 2.15:1, on danger 3.76:1, on info 3.68:1, and counter badges and avatar initials sit on the hues the same way. The kit's look uses them as they are, the user chose that brightness (2026-10-10), and the shipped tokens keep them. design-system.md Decisions records the choice:
- a) the kit's fills exactly, below AA for white text on a fill (the shipped default, and the user's choice);
- b) solid buttons and counter badges filled with the text step (`#0369a1`, `#15803d`, `#b45309`, `#b91c1c`, `#1d4ed8`), which pass, darker than the kit; only when a customer asks for AA there.

`--app-text-muted` is 4.74:1 on white and 4.35:1 on `--app-bg`; under b) it becomes `#6b6b6b` (4.89:1 on `--app-bg`).

## Type

- **Families:** `IBM Plex Sans Thai` for Thai, Latin and digits in one family (`--app-font`, with Sarabun only as a fallback); `IBM Plex Mono` for record codes and plate numbers (`--app-font-mono`). Google Fonts: IBM Plex Sans Thai 400, 500, 600; IBM Plex Mono 400, 500. Nothing is set in 700, so no weight is faked. Both are under the SIL Open Font License 1.1; record them in the Libraries table of `## Stack`.
- **Scale:** body 13 / 400, line height 1.5 (`--app-font-size`); display 28 / 600 / -0.02em (KPI values); page title 22 / 600 / -0.015em; panel and section title 15 / 600 (the table card's title); card title 13 / 600; small 12 / 400 in `--app-text-muted` (subtitles, a cell's second line, the table footer); label 11 / 500 / 0.02–0.04em in `--app-text-muted` (field labels, table headers, menu group headings) (`--app-fs-*`). Codes in the mono face sit one step smaller, 12px (`--app-fs-mono`). Headings in `--app-heading`, body in `--app-text`.
- **Numbers:** amounts, counts and times in tables and KPI cards use tabular figures (`font-variant-numeric: tabular-nums`), right-aligned, so digits line up; codes and plate numbers use the mono face.
- **Labels:** sidebar group headings, field labels and table headers are the 11px label step, muted and tracked; Thai has no case, so they are not uppercased. Content headings are never uppercase.

## Icons

Font Awesome 6 Free, solid style, one library for the menu, buttons, table actions and icon columns. 14px in body text, 16px in buttons, 18px in KPI and icon cards. An icon the free set lacks is an inline SVG drawn to match. Licence: icons CC BY 4.0, fonts SIL OFL 1.1, code MIT; record it in the Libraries table of `## Stack`. Load it from cdnjs, or self-host `@fortawesome/fontawesome-free`.

Common icons: house, gauge (dashboard), truck, file-invoice, receipt, users, user, magnifying-glass, filter, bell, gear, pen, trash, plus, check, xmark, eye, download, print, calendar, clock, circle-check, circle-exclamation, triangle-exclamation, arrow-right, chevron-down, ellipsis.

## Shape and depth

- Radius: 4px small controls, 8px buttons and inputs, 12px cards and dialogs, full for chips, badges and avatars.
- Spacing on a 4-point scale (4, 8, 12, 16, 24, 32, 48).
- Cards in the page flow: white, 1px `--app-border`, `--app-shadow-sm` (the kit's `--sh-sm`). The filter card and the table card are flatter: 1px border, radius 8px, no shadow. Only what floats has a deeper shadow: dropdowns and tooltips `--app-shadow-md` (`--sh-md`); dialogs and the drawer `--app-shadow-float` (`--sh-lg`).
- Gradients are identity marks only: the brand tile and the initials avatars. Never on cards, buttons or page backgrounds.
- Motion: dialogs fade in and the menu drawer slides in over 250ms; the backdrop is navy at 50%.

## Navigation

**Sidebar** (expanded, 240px): full height in `--app-sidebar-bg`.
- Brand block on top: a 28px rounded square logo (when the customer has no logo, a gradient tile with the product's initial, like the kit's "B" mark, from primary to secondary `[อนุมาน]`) and the product name in white, 600; a hairline in `--app-sidebar-border` under it.
- Groups (MAIN, MASTER DATA, SETTING): heading in the 11px label step (500, tracked) in `--app-sidebar-muted`, padded 16px 20px 4px, so a group sits close under its heading; Latin headings uppercase.
- Items: 32px tall on a wide screen (`--app-nav-item-height`), icon 16px and label in the body size, 13 / 500, in `--app-sidebar-text`, 12px between icon and label, padded 0 8px, radius 4px, 2px apart and inset 12px from the edges; hover `--app-sidebar-hover-bg`. In the icon rail and the drawer, used by touch, items keep `--app-touch-target` (40px). Sized as in the blue sample screen (2026-12-02).
- Active item: `--app-sidebar-active-bg`, a 3px bar in `--app-sidebar-accent` at the sidebar's left edge, label in `--app-sidebar-active-text`, icon in the accent.
- Count badge on the right: a small pill, muted on dark; on the active item it takes the primary tint.
- Footer: the app version and a status dot ("v1.0.0 · Online").
- Scrollbar: 6px, the thumb in `--app-sidebar-hover-bg` on a transparent track, no arrow buttons, shown on hover and keyboard focus (`SidebarMenu`, "Scroll").
- **Rail** (mflow's medium state, not in the kit): the same colors and active bar, icons only, labels in tooltips.

**Top bar** (60px, white, 1px `--app-border` underneath):
- Left: ☰, then the breadcrumb (house icon for the first crumb, chevrons between crumbs, 12px (`--app-fs-small`), the current page in 500 and `--app-heading`). In the house style the breadcrumb lives here, so `PageHeader` shows no breadcrumb of its own.
- Right, in order: the global search (a field in `--app-bg`, radius 8px, placeholder "ค้นหาทั้งระบบ…", a shortcut hint `Ctrl K`, shown as `⌘K` on a Mac), the bell with a red dot for unread items, the scope chip (an initials square and the current branch or tenant), and the user (initials on a gradient circle, name over role in small muted text).

**Page header** (on `--app-bg`, under the top bar): page title, a muted subtitle with counts and freshness ("รวม 1,247 ราย · อัปเดตล่าสุด 2 นาทีที่แล้ว"), actions on the right: icon buttons (refresh), outline buttons (import, an export dropdown), then the one primary button with its icon. A KPI strip may follow: cards with a small label, a 28px value (mono for money), a change line in the success or danger text step with an arrow, and a tinted icon square in the corner.

**Narrow** (below the drawer breakpoint):
- Top bar 56px `[อนุมาน]`: ☰, the page title instead of the breadcrumb, search and bell as icons.
- Drawer: the same navy sidebar slides in from the left over the backdrop.
- Phone sizes, when the devices include phones: an optional bottom tab bar of 4 or 5 shortcuts (icon over an 11px label; active in primary), as `AppShell` describes.
- The kit switched to the drawer at 980px and had no rail; mflow keeps its three states and takes the breakpoints from the project's decision.

## Components

- **Buttons:** solid with the icon on the left, 600 weight, radius 8px. Outline and ghost buttons have a 1.5px `--app-control-border` frame, text in the tone's text step, and a tinted hover. Sizes small, default and large. Icon-only buttons are square. A button group shares one frame.
- **Inputs:** 32px tall (`--app-control-height`; 28px for the small size, `--app-control-height-sm`), radius 8px, filled everywhere (forms, the filter card, the header search): `--app-control-bg`, a shade below the card, with no visible frame; a `--app-control-border` frame on hover; on focus white with a primary border and the focus ring; an invalid field white with a danger border; disabled in `--app-surface-muted` with a `--app-border` frame. On tablet and phone sizes a control keeps a tap area of `--app-touch-target`. Switches 2.6em by 1.4em.
- **A field with a button** (`FormField` `action`; the user's rule, 2026-12-16): the input and its button on one line, 8px apart, the same height, each with its own 8px corners; the button is `outline` with its icon, the input keeps its fill and takes the rest of the width. Never under the input, and never joined into one bar.
- **Short choices** (`ChoiceButtons`): at most 5 fixed options, chosen by the user on 2026-12-07 from five samples. `buttons`: white, 1px `--app-control-border`, radius 8px, as tall as an input, 8px apart, a 16px ring before the label; picked: `--app-primary-subtle`, a primary border, label and ticked circle in `--app-primary-text`; the picked button keeps the same 1px border as the others, never a thicker border, an inset shadow or a second ring. `status`: the same as pills, in the three steps of the status's hue. `cards`: a 32px icon tile in a hue, the label, a 12px description, the ring on the right. Never a solid primary fill, which reads as an action button, and never a joined bar.
- **Checkboxes** (`CheckButtons`): the short choices' buttons, pills and cards with a 16px square box, radius 4px, in place of the ring; ticked: the box in `--app-primary-text` (a status in its hue's text step) with a white tick, the button in the tint and its 1px border. One yes or no in a form is one such button. In a table, a permission grid or a dropdown list the box stands alone (`.app-check`: 1.5px `--app-text-muted` border, white), with a white dash when only some rows are ticked. Never the browser's own checkbox.
- **Long choices** (`SearchSelect`): more than 10 options, or a list that grows with the data. Closed it is the same filled select; open it is a white list under the field, 1px `--app-border`, radius 8px, `--app-shadow-md`, the search box on top, rows 32px, the picked one in `--app-primary-subtle` and `--app-primary-text`.
- **Filter card** (`FilterPanel`): a white card of its own above the table card, 1px `--app-border`, radius 8px (`--app-panel-radius`), no shadow, padded 12px by 16px. The fields sit in the panel's grid with a 12px gap, aligned to their bottom edge; the keyword box takes two cells; "ค้นหา" (primary) and "ล้างตัวกรอง" follow the last field. Each label is the 11px label step above its field; the inputs are the kit's filled inputs. The active filters show as chips in the same card, under the fields.
- **Table** (`DataTable`): a second white card like the filter card. On top, a head strip: the list's title (15 / 600), a muted count or freshness note in 12px, and the table's own tools on the right, with a hairline under it. The header row is white like the body, 34px (`--app-table-head-height`), 11px labels tracked in `--app-text-muted`, a hairline under it, and it stays in view while the rows scroll (sticky). A sortable header is a button: its arrow appears on hover and stays on the sorted column, which turns `--app-primary-text`. The header search row, when a column is searchable, is 40px on `--app-bg` with 28px white inputs, and sticks under the header. Body rows are 52px (`--app-table-row-height`) with 12px side padding, a hairline between rows, no zebra stripes, hover in `--app-surface-muted` and a selected row in `--app-primary-subtle`. A cell may hold a second line in the small muted step (the distance under a job code, the driver under a plate). Record codes and plate numbers are in the mono face, 500, `--app-primary-text`; amounts and counts in tabular figures, right-aligned; no value shows a dash in `--app-text-hint`; a person or company shows an initials avatar beside the name. Row actions are icon-only buttons side by side in the first column, before the icons, the row number and the record's code, so they are reached without scrolling the table sideways; never at the row's end and never grouped behind an ellipsis: 28px squares with no frame, the icon in `--app-text-muted`, a `--app-bg` hover with the icon in `--app-heading` (a danger action's hover in the danger tint and text step), 4px apart, each with its `Tooltip` and `aria-label`, in a fixed order: view (eye), edit (pen), the other actions, then the danger one (trash) last. They are grouped into a `Dropdown` only when the user asks (design-system.md Decisions, `Row actions`). The footer under a hairline holds the page-size select, "แสดง 1–20 จาก 248 รายการ" in 12px muted, and the pager on the right. [assets/data-list.css](../assets/data-list.css) is this filter card and this table in CSS, on the tokens.
- **Status chip** (`StatusBadge`): a pill in the status's hue: the tint behind, a 1px border in the hue at about a third of its strength, a dot in the fill, and the label in `--app-text` `[อนุมาน]`, as the kit draws it.
- **Tag pill** (a type or a label, not a status): the hue's tint behind and the label in its text step (the kit set it in the fill, which reads at about 2:1; the text step keeps the color and passes).
- **Initials avatar:** a rounded square (radius 8px, 32px in tables, 40px in cards) with white initials, 600, on a diagonal gradient of two neighbouring hues; the kit's pairs are sky to blue, emerald to cyan, amber to red, violet to indigo and cyan to sky `[อนุมาน]`. A stable hash of the name picks the pair, so a customer keeps its colors on every screen. The name always sits beside it, so the initials are decoration. The current user in the top bar is the same in a circle.
- **KPI card:** the icon tile in the corner is a 40px rounded square in a hue's tint with the icon in its fill; each card of a strip takes a different hue. The change line uses the success or danger text step with an arrow.
- **Counter badge:** a small solid pill in a hue (red for unread alerts) with a white count, 600, on the corner of an icon or beside a menu label.
- **Tabs:** underlined; the active tab in `--app-primary-text` with a primary underline; a count pill beside each label.
- **Filter chips:** an active filter is a 24px chip, radius 4px, `--app-primary-subtle` behind it, the label in `--app-primary-text` 12 / 500, and a × button to remove it.
- **Pager:** 32px squares with no frame, each on its own (not a joined bar): the current page filled in primary, the other pages in `--app-text` with a `--app-bg` hover, ‹ and › muted when off.
- **Dialog:** radius 12px, `--app-shadow-float`, the navy backdrop; 448, 640 or 896px wide by its content (the user's rule, 2026-12-17: details open in a modal, never in a panel from the side); their fields sit in the form grid of assets/form.css, 14px between rows and 16px between columns, section headings with a hairline under them.
