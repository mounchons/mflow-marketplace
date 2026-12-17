---
paths:
  - "src/**/Views/**/*.cshtml"
  - "src/**/Pages/**/*.cshtml"
  - "src/**/wwwroot/css/**/*.css"
---

# UI rules

Read `docs/ui/design-system.md` before building or changing a screen.

- Assemble screens from the shared components only (`PageHeader`, `FilterPanel`, `DataTable`, `FormField`, `DateRangeField`, `MonthRangeField`, `Button`, `Card`, `Dialog`, `QuickView`, `Alert`, `Tabs`, `Dropdown`, `Tooltip`, `Loading`, `DetailView`, `StatusBadge`, `EmptyState`, `ConfirmDialog`, `Toast`). A missing component is added to the kit and the style guide first, then used.
- Colors, spacing, radius and fonts come from `tokens.css` variables or, if the kit uses Bootstrap, its utility classes. Text takes a text step (`--app-primary-text`, `--app-<tone>-text`), fills take a fill step. Statuses, avatars, KPI tiles and category icons get their hue from the kit (`StatusBadge`, icon sets, the `person` format, the KPI strip), never from the screen. Icons come only from the kit's icon library. Hex values, `style="..."`, and per-page `<style>` blocks belong nowhere in views.
- Every list uses `DataTable`: server-side paging in the database, the filter panel as its own panel above the table, and header search only on the columns the screen marks searchable (none is fine), with state in the query string.
- A row's actions are icon buttons side by side in the table's first column (`DataTable` `RowActions`): view first, danger last, before an icon column, a row number and the record's code, never at the row's end. The view button stays in the row at every width. Never an ellipsis `Dropdown`, unless `docs/ui/design-system.md` Decisions says `Row actions: grouped`.
- A row's details open in place through `QuickView` (a `Dialog`, always: `sm` for a few facts, `md` for one section, `lg` for the whole record, a table or tabs; picked from the content without asking, never a panel that slides in from the side), from an endpoint that checks the list's view permission and data scope. Features compared across rows use the `DataTable` icon column and an icon set from the kit, never icons picked in a screen.
- A record named in a quick view or a detail page can be opened from there: its code opens its own `QuickView` (two layers at most), and a button naming the page ("ไปหน้าใบแจ้งหนี้") goes there. It is read with its own permission and scope; a reader who may not open it sees plain text.
- Fields in a `Dialog` sit in the form grid (`.app-form-grid`): two to a row, long ones alone, fields used together side by side, sections above about 8 fields. Never the page's filter grid.
- A button that works on one field (copy a link, open it, generate, look up, scan) sits on the input's own line, after it, or before it when it is pressed first (`FormField` `action`), at every width; never under the input or on a line of its own. The input shrinks and the button does not wrap. A link to copy is the same field, read-only.
- A choice among at most 5 fixed options, the empty choice ("ทั้งหมด", "ไม่ระบุ") counted, shows them all as radio buttons (`ChoiceButtons`, through `FormField` type `select`): separate buttons, colored pills for statuses, cards when the options need a description. A header search row, a field inside a table row and the page-size select stay plain selects.
- Checkboxes are the kit's `CheckButtons`, through `FormField` type `multiselect` (fixed options, at most 10 in a form and 5 in a filter) and `checkbox`: the same buttons with a square box. In a table, a permission grid or a dropdown list the box stands alone (`.app-check`). Never a `<select multiple>` or an unstyled checkbox.
- A choice among more than 10 options, or from a list that grows with the data (customers, products, users), is a dropdown list with a search box (`SearchSelect`, which `FormField` type `select` and `multiselect` bring by themselves). Never a long plain `<select>`, a `<datalist>` or a text box that suggests values. 6 to 10 fixed options stay a plain select.
- A month with its year is entered only through `FormField` type `month` or `MonthRangeField` (the kit `MonthPicker`, value `YYYY-MM`), never `<input type="month">`, a pair of selects, or a date field whose day is ignored.
- Dates are entered only through `FormField` type `date` or `DateRangeField`, never `<input type="date">`, and shown only through the kit's date format. The server receives ISO `YYYY-MM-DD`.
- Screens contain no media or container queries, fixed pixel widths or page-level grids. Forms, filters and dashboards use the kit's grids, which reflow with the content width. A screen that must look different when narrow needs a kit change first (`/mflow:theme update`).
- Menu items and buttons are shown or hidden only through `ICurrentUser.Can(Permissions.X)`; never by comparing role names. Hiding is not protection: the endpoint checks the same key (see `docs/ui/design-system.md`).
- Labels, messages and validation text are Thai and come from the page's ViewModel or resource file, so wording is reviewable in one place. The exception is the kit's own date-picker text (the English and Thai calendar names, "Today · วันนี้", "This month · เดือนนี้", "Clear · ล้าง" and its English · Thai messages), which lives in the kit, not in screens.
