# Design system

<!-- Written by /mreq:theme. Agent-facing: which component for which need.
     Change the kit with /mreq:theme update <what>; every page follows automatically. -->

The kit is static (HTML, CSS and JavaScript in `mreq/ui/theme/`) and is the reference for the real app. For the builder: `tokens.css` and `app.css` carry over unchanged when the real app keeps Bootstrap 5.3, and `tokens.css` alone when it does not; every component contract below is rebuilt in the app's stack with the same inputs, states and behaviour; where a behaviour serves data (paging, filters, data scope, permission checks, quick-view content), the real app does it on the server. The full contracts are in `mreq/ui/contracts/` (`component-contracts.md`, `responsive.md`, `access-data.md`); the table below names each component and its rules.

## Decisions
- Look: the house style (navy sidebar, white top bar, sky blue, bright hues, Inter + Noto Sans Thai, Font Awesome 6 Free). Adapted: TODO (the customer's CI in the brand family, or none; any other change and why)
- Button contrast: a) the kit's bright fills with white text, below AA for white text on a fill [ยืนยัน] (the user chose the bright fills, 2026-10-10; the other option, b) text-step fills that pass AA, is for a customer who asks for it)
- Breadcrumb: in the top bar (house style), so `PageHeader` has none
- Palette: TODO (values in `mreq/ui/theme/tokens.css`)
- Hues: the house style's bright palette (`--app-hue-*`: sky, blue, indigo, violet, cyan, emerald, green, yellow, amber, red) for statuses, avatars, KPI tiles and category icons
- Status colors: (none yet) <!-- one line per StatusBadge dictionary: status → hue, e.g. jobs: เปิดงาน blue · กำลังส่ง indigo · ส่งแล้ว cyan · ปิดงาน emerald · ยกเลิก red -->
- Font: Inter + Noto Sans Thai, JetBrains Mono for codes and amounts (house style), or TODO
- Density: TODO
- Apps and shells: TODO (each app with screens from AGENTS.md `## Stack` and its shell, e.g. `Web.Backend`: AppShell · `Web.Frontend`: SiteShell)
- Devices: TODO (desktop and laptop only / plus tablet / every size including phones), per app when they differ; acceptance sizes: TODO (e.g. 1366×768, 1920×1080)
- Breakpoints: TODO (default: ≥ 1280 px expanded menu · 768–1279 px icon rail · < 768 px drawer opened by ☰; the site navigation folds behind ☰ below 768 px)
- Layout: fills the window; sidebar and content scroll separately; the top bar stays on top
- Quick view: always in a `Dialog`, never in a panel from the side; its size is picked from the content (`sm` a few facts · `md` one section · `lg` the whole record, tables, tabs)
- Icon sets: (none yet) <!-- one line per set when a page adds one: its keys, icons and Thai state words, e.g. coverages: คุ้มครอง / คุ้มครองบางส่วน / ไม่คุ้มครอง -->
- Date format: TODO (default `DD/MM/YYYY`, ค.ศ., today in Asia/Bangkok). One setting in `datepicker.js` drives the DatePicker, table columns and every displayed date; values sent to a server are ISO `YYYY-MM-DD`
- Users and roles: `mreq/ui/data/users.json` and `roles.json` (source in `mreq/ui/data/README.md`)
- Style guide: `mreq/ui/theme/index.html` (`/mreq:theme open`)
- Kit lives in: `mreq/ui/theme/`

## Which component for which need
| Need | Component | Notes |
|---|---|---|
| Page frame of a back-office app, ☰ menu toggle, top bar | `AppShell` | in every page skeleton; pages fill the main area |
| Page frame of a public-facing app, top navigation, footer | `SiteShell` | same tokens and components; menu folds behind ☰ when narrow |
| Page title, breadcrumb, main actions | `PageHeader` | one per page |
| Filters above a list | `FilterPanel` | a panel of its own, never inside the table; collapsible; redraws only the list |
| See a row's details without leaving the list | `QuickView` | an icon (one section) or the eye action (the whole record) opens a `Dialog` in the size its content needs; real app: its endpoint checks the list's permission and scope |
| Features people compare across rows (coverages, options, documents) | `DataTable` column format `icons` | icons from one icon set; state by shape and color; each icon can open its section in a `QuickView` |
| Any list of records | `DataTable` | pager ‹ 1 … 4 5 6 … 20 ›, sort, page size; header search only on columns marked searchable (none: no search row); wide tables scroll inside their own box; the kit pages sample rows in the browser, the real app pages in the database |
| Any input with label + validation | `FormField` | text, number, money, date, select, multiselect, textarea, checkbox, switch, file |
| A button that works on one field (copy a link, open it, generate, look up, scan) | `FormField` with `action` | on the input's own line, after it, or before it when it is pressed first; never under it; a link to copy is the same field, read-only |
| A choice among at most 5 | `FormField` type `select` | fixed options, the empty choice counted: the kit `ChoiceButtons`, radio buttons all in view; statuses as pills in their hues, options with a description as cards |
| Ticking several of a few, or one yes or no | `FormField` type `multiselect` or `checkbox` | the kit `CheckButtons`: the same buttons with a square box; fixed options, at most 10 in a form and 5 in a filter; in a table the box alone (`.app-check`) |
| A choice from a long list | `FormField` type `select` or `multiselect` | more than 10 options, or a list that grows with the data: the kit `SearchSelect`, a dropdown list with a search box; 6 to 10 fixed options: a plain select |
| One date | `FormField` type `date` | the kit `DatePicker`: typed in the project date format or picked from an English and Thai calendar; value ISO |
| One month with its year (a tax month, a period, the month of a report) | `FormField` type `month` | the kit `MonthPicker`: the 12 months of a year, English over Thai; shown "ธันวาคม 2026" (or พ.ศ.); value `YYYY-MM`; a select of months is only for a month without a year |
| A From and To pair of months | `MonthRangeField` | To offers no month before From; the range runs to the last day of To |
| A From and To pair of dates | `DateRangeField` | To earlier than From is refused under To |
| Any action | `Button` | one primary per area; danger always behind `ConfirmDialog`; loading state |
| Grouped content, KPI | `Card` | never a grid of cards for a back-office list of records |
| A record's details, a short form or a picker over the page | `Dialog` | `sm` 448, `md` 640 or `lg` 896 px, picked from the content (contract, "Size"); header and footer stay, the body scrolls; focus kept inside; backdrop does not close a form |
| A message in place (load error, warning, note) | `Alert` | the result of an action is a `Toast` instead |
| Sections of one record | `Tabs` | active tab in the URL |
| More actions | `Dropdown` | items filtered by permission key |
| Label for an icon-only button or a cut-off text | `Tooltip` | never the only place important information lives |
| Waiting for content | `Loading` | spinner in a button, bar on a table or card, skeleton on first load |
| A read-only record | `DetailView` | label and value pairs in the kit grid, grouped in cards |
| Status of a record | `StatusBadge` | status → hue mapping lives in one place; two statuses never share a hue |
| A person or company in a list | `DataTable` column format `person` | initials avatar beside the name; its colors come from the name, never from the page |
| Nothing to show | `EmptyState` | message + primary action |
| Destructive or irreversible action | `ConfirmDialog` | always states what will happen |
| Result feedback | `Toast` | success/error after an action |
| Side navigation | `SidebarMenu` | items from the menu definition in `shell.js`; visibility by permission key only |
| Prototype marker | `PrototypeBanner` | on every kit page; holds the user switcher |

## Page patterns
| Page | Built from |
|---|---|
| List | `PageHeader` · optional KPI `Card`s · `FilterPanel` · `DataTable` (icons where rows are compared) · `QuickView` for details |
| Detail (when a quick view cannot hold it) | `PageHeader` with actions · `Tabs` · `DetailView` in `Card`s |
| Form | `PageHeader` · `Card` per section · `FormField`s in the form grid · one primary `Button` |
| Dashboard | KPI `Card`s · `Card`s holding short `DataTable`s |
| Public page (SiteShell) | `PageHeader` · `Card`s in the kit grid for offers to choose from, or a `DataTable` · `QuickView` |

## Do / don't
- Do show a row's details in place with `QuickView` before building a separate detail page.
- Do build new needs as a component first, add it to the style guide, then use it.
- Do write Thai labels, messages and empty-state text in the page markup or the kit's dictionaries, so wording is reviewable in one place.
- Do color text with the text step (`--app-primary-text`, `--app-<tone>-text`) and fills with the fill step (`--app-primary`, `--app-<tone>`); a light fill color never sets text on a light surface.
- Do take every icon from the kit's icon library (Font Awesome 6 Free, solid, in the house style).
- Do let color carry meaning, brightly: statuses, avatars, KPI tiles and category icons take their hues from the kit's dictionaries (`StatusBadge`, icon sets, the `person` format, the KPI strip); a page never picks a hue.
- Don't put hex colors, inline styles, page-level CSS or page-level scripts in pages.
- Don't build a table by hand, even a small one.
- Don't open a record or a form in a panel that slides in from the side (SidePanel, offcanvas, drawer): it is a `Dialog` in the size its content needs, or a page.
- Don't put a field's button (copy, open, generate, look up) under the field or on a line of its own; give it to `FormField` as `action`, which keeps the two on one line at every width.
- Don't hide 5 fixed options or fewer in a dropdown; `FormField` shows them as radio buttons. Don't fill the picked one in solid primary: that is an action button.
- Don't put more than 10 options in a plain select, and don't use `<datalist>`; `FormField` brings the searchable dropdown list.
- Don't use the browser's `<input type="date">` or `<input type="month">`, and don't format a date or a month in a page; dates go through `FormField` type `date`, months with their year through type `month`, and both show in the kit's format.
- Don't write media or container queries, fixed pixel widths or page-level grids in pages. Forms, filters and dashboards reflow through the kit's grids.
- Don't compare role names. Show or hide through a permission key (`kit.can('<key>')`, `data-can="<key>"`); the real app's endpoint checks the same key, because hiding is not protection.

## Adding a component
1. Write its contract in this file (parameters, states, behaviour).
2. Implement it in `app.css` and the kit script it belongs to.
3. Show every state on the style guide (`index.html`).
