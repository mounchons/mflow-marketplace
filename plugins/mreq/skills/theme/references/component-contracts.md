# Component contracts

Each component is built once and reused everywhere. A contract says what the component takes, which states it must show, and how it behaves. How it looks (colors, type, shape, the icon library) is the kit's visual direction, decided in [visual-direction.md](visual-direction.md) and held in `tokens.css` and `app.css`; no contract fixes it. How the kit behaves at each width, and which sizes it is checked at, is in [responsive.md](responsive.md); the "Narrow" lines below are each component's part of it.

**Where they live.** The kit is static: plain HTML pages, `app.css` for every component's look and layout, and three scripts for behaviour: `shell.js` (the shells, the current user and `kit.can`, the menu definition, `Dialog`, `QuickView`, `Toast`, `ConfirmDialog`, `Dropdown`, `SearchSelect`, `Tabs`, `Tooltip`, `StatusBadge` and the icon sets), `datatable.js` (`DataTable`, `FilterPanel`) and `datepicker.js` (`DatePicker`, `DateRangeField`, `MonthPicker`, `MonthRangeField`, the date format). Bootstrap 5.3 from a CDN is the CSS and script base, colored by the token bridge in `tokens.css`. Pages use the components through markup and `data-*` attributes the scripts read; no page carries a script or style of its own.

**A behaviour spec for the real app.** Whoever builds the real app rebuilds each contract in its own stack. Where a behaviour serves data (paging, filtering, data scope, permission checks, quick-view content), the kit shows it on sample rows in the browser, and the real app does it on the server. Those lines are marked **Real app:**.

**The kit's script surface.** `shell.js` exposes one global object, `kit`: `kit.user` (the current user from `../data/users.json`), `kit.can('<key>')` (whether the current user's roles grant a permission key, from `../data/roles.json`; see [access-data.md](access-data.md)), `kit.scope('<entity>')` (the data scope those roles give an entity), `kit.toast(tone, text)`, `kit.formatDate(iso)` and `kit.formatMoney(n)`. Any element with `data-can="<key>"` is removed from the page when `kit.can` says no. Pages never compare role names.

## AppShell

The frame of a back-office app (`Backend`). It is built once in each page's skeleton; pages only fill the main area.

- **Structure:** the `PrototypeBanner` on top, then the `SidebarMenu` beside the content column. The content column holds the top bar above the main area. A skip link "ข้ามไปเนื้อหาหลัก" is the first focusable element.
- **Top bar:** on the left the ☰ toggle and the page context: the breadcrumb when design-system.md puts it in the top bar (the house style does, and `PageHeader` then has none), otherwise the page title. On the right, in this order:
  - the global search, only when the product has one, with its shortcut shown as `Ctrl K` (`⌘K` on a Mac);
  - the notifications bell, with a dot while anything is unread;
  - the scope chip, only when data scope divides the data (a branch, a company, a tenant): the unit whose data the user sees, from `kit.user`; it opens a switcher only when the user holds more than one;
  - the current user: an initials avatar, the name and the role, opening the user's menu.
- **Fills the window:** full height (`100dvh`); the sidebar and the content scroll separately; the top bar stays on top (sticky). The main area is a size container (`container-type: inline-size`), so content reflows by its own width. Its width is capped only if design-system.md says so (`--app-content-max`).
- **Sidebar states**, switched at the breakpoints in design-system.md:
  - `expanded`: icon and label, group headings, badges.
  - `rail`: icons only. Each label becomes a tooltip and stays readable to screen readers, group headings become a thin rule, and badges sit on the icon.
  - `drawer`: off-canvas over the page, with a backdrop.
- **☰ toggle:** in the top bar at every width. On wide and medium windows it switches expanded ↔ rail, and the choice is remembered per user (responsive.md §3). Below the drawer breakpoint it opens the drawer and leaves the remembered choice alone.
- **Bottom tab bar** (optional, only when the devices in design-system.md include phones): at phone sizes, 4 or 5 shortcuts along the bottom, each an icon over a short label, from the menu items marked for it and filtered by permission like the menu. The last may be "อื่น", which opens the drawer. The active one carries `aria-current="page"`, and the main area keeps room for the bar.
- **Drawer:** Esc, a tap on the backdrop, choosing a menu item, or any navigation closes it. Build it on Bootstrap 5.3's offcanvas, which already handles focus, Esc and the backdrop.
- **Narrow:** below the drawer breakpoint the top bar keeps one line: the page title replaces the breadcrumb, the search becomes an icon button, the scope chip shows its initials only, the user's name gives way to the avatar, and text buttons become icon buttons with an `aria-label`. Main padding comes from tokens (`--app-main-pad-x`, `--app-main-pad-y`) that `app.css` reduces on narrower windows.
- **Accessibility:** as responsive.md §4.

## SiteShell

The frame of a public-facing app (`Frontend`, `Portal`, `Partner`…): a site for customers or the public rather than a back office for staff. It uses the same tokens and components as `AppShell`; only the frame differs. The kit builds it only when AGENTS.md `## Stack` lists such an app; how it looks is in house-style.md, "Site shell".

- **Structure:** the `PrototypeBanner` on top, then the top navigation, the page body and the footer. A skip link "ข้ามไปเนื้อหาหลัก" is the first focusable element. The navigation and the body sit in a centred column no wider than `--app-site-max`; the body is a size container like `AppShell`'s main area.
- **Top navigation:** the logo and product name on the left (a link to the home page); the menu items as text links (from the menu definition, filtered by `kit.can` like `SidebarMenu`, the active one with `aria-current="page"`); on the right the search when the product has one, then the user block: the initials avatar and name opening the user's menu, or, with no user signed in, a "เข้าสู่ระบบ" `Button` (primary). The navigation stays on top (sticky).
- **Signed out:** a public-facing app often has pages for visitors. The kit's users list may hold a visitor (a user with no roles and only the public permission keys); choosing it in the switcher shows the signed-out navigation.
- **Footer:** contact details, links (terms, privacy policy, help) and the copyright line; optional columns of links on wide windows.
- **Page body:** `PageHeader` and the same components as the back office. A list for the public is still a `DataTable` or, where the rows are offers to choose from (packages, products), a grid of `Card`s with the kit's grid; a record opens in a `QuickView` or its own page.
- **Narrow:** below the drawer breakpoint the menu items fold behind ☰, which opens a drawer from the left (Bootstrap's offcanvas, as `AppShell`); the user block becomes the avatar, or an icon button when signed out; footer columns stack. The bottom tab bar is available here too when the devices include phones.
- **Accessibility:** as responsive.md §4; the drawer behaves as `AppShell`'s.

## DataTable

The most important component; most back-office screens are a DataTable plus a FilterPanel.

- **Input:** a table definition that `datatable.js` reads from a `<script type="application/json">` block beside the table (data, not code): `columns` (key, Thai header, width, align, sortable, searchable (default off), format: text/number/money/date/month/status/person/icons), `rows` (inline sample rows, or a JSON file under `mreq/ui/data/`), `pageSize`, `rowUrl` (optional), `rowActions` (optional, each with its permission key), `quickView` (optional: what a row and its icons open, see `QuickView`). A list has `rowUrl` or `quickView`, never both: `rowUrl` goes to another page, `quickView` opens in place, and a list with a quick view reaches a full page only through the quick view's "เปิดหน้าเต็ม".
- **Paging:** in the kit, `datatable.js` filters, sorts and pages the sample rows in the browser, to show the behaviour; enough sample rows (about 60) that the pager shows its gaps. **Real app:** server-side only, to keep database load and page weight low: the server receives `page`, `pageSize` (10/25/50/100), `sort`, `dir` and the filters, applies the filters and the sort, takes one page inside the database query, counts with the same filters, and returns the page with its total count. Never load all rows into memory or to the browser.
- **Search:** `FilterPanel` is a separate panel above the table, for structured filters; it is never inside the table. The header search is optional: a search input under the header of each column marked `searchable`, debounced 400 ms. A page marks some columns, or none; with none, the search row is not rendered at all. **Real app:** both run on the server.
- **State in the URL:** every filter, sort and page value is a query-string parameter (the script updates it with the History API), so a filtered view can be bookmarked, shared and reloaded.
- **Redraw:** filters, column search, sort and paging redraw only the table body and the pager; the page never reloads.
- **Formats:** money right-aligned with 2 decimals and thousands separators; dates in the project date format (see `DatePicker`) and months as `MonthPicker` shows them, never formatted by a page; status via `StatusBadge`; a person or company (`person`) as an initials avatar beside the name, with an optional second line (a code or a role), the avatar's colors picked by the kit from a stable hash of the name, never by the page; icons as below.
- **Icon column** (format `icons`): a row of small icons for the features people compare across rows, such as the coverages of an insurance package. The column names an icon set; the row gives each key's state.
  - **Icon set:** one dictionary per kind, in `shell.js` like `StatusBadge`: each key has an icon from the kit's icon library, a Thai label, and the Thai words for its three states (for coverages: คุ้มครอง, คุ้มครองบางส่วน, ไม่คุ้มครอง). A set may also give each key a hue (`--app-hue-*`), used where the key stands for a kind of thing (a cost type in a list, a category in a menu); in the icon column the state colors below win. Pages pass keys and states, never icons or colors.
  - **States:** `yes`, `partial` and `no`, told apart by shape as well as color, never by color alone: `yes` filled in `--app-primary`, `partial` outlined with a small mark in `--app-warning`, `no` outlined, struck through and in `--app-text-muted`. Every key of the set keeps its place on every row, so the eye can run down one coverage; a `no` stays in place, muted.
  - **Each icon** carries `aria-label` and a `Tooltip` of "<label>: <state words>". When the column has a quick view, each icon is a `<button>` that opens it on that key's section; otherwise it is `role="img"`. A click on an icon opens only its own section, never the row's whole-record quick view.
  - **Narrow:** the icons wrap inside their cell; on tablet and phone sizes each one keeps a tap area of `--app-touch-target`. The quick view is how touch reaches the tooltip's text.
- **States:** loading (indicator on the table, not the page), empty (`EmptyState`), no results for filter (message + "ล้างตัวกรอง"), error (inline alert with retry). The style guide shows each one.
- **Footer:** "แสดง 1–25 จาก 1,234 รายการ" + pager + page-size select.
- **Pager:** ‹ and › around the page numbers. Up to 7 pages, every number shows. Beyond that it shows the first page, the last page, the current page and one page on each side of it; each gap becomes `…`, except that a gap of a single page shows that page's number instead.

  | Pages | Current | Pager |
  |---|---|---|
  | 5 | 3 | ‹ 1 2 **3** 4 5 › |
  | 20 | 1 | ‹ **1** 2 … 20 › |
  | 20 | 4 | ‹ 1 2 3 **4** 5 … 20 › |
  | 20 | 5 | ‹ 1 … 4 **5** 6 … 20 › |
  | 20 | 20 | ‹ 1 … 19 **20** › |

  ‹ is off on the first page and › on the last. The current page is not a link and carries `aria-current="page"`; ‹ and › carry the labels "หน้าก่อน" and "หน้าถัดไป". Each page is a link with its page in the query string. Paging keeps the filters, sort and page size. A change of filter, sort or page size returns to page 1, and a page past the end (after a filter) shows the last page. Build it on Bootstrap's `.pagination`, which `tokens.css` already colors.
- **Narrow:** a table wider than its box scrolls sideways inside its own box, never the page. The footer wraps under the table, and at the narrowest content step the pager shrinks to ‹ 5 / 20 ›.

## FilterPanel

- **Input:** list of filter fields (each rendered as a `FormField`), a keyword box, "ค้นหา" and "ล้างตัวกรอง" buttons.
- **Behaviour:** a panel of its own above the table, never inside it. Collapsible, remembers open/closed per page; applies to the `DataTable` below it (in the kit, `datatable.js` filters the sample rows; **Real app:** the same list endpoint the table pages from); shows active filters as removable chips above the table. Dates use `FormField` type `date` or `DateRangeField`, and months type `month` or `MonthRangeField`. Search does not run while a field inside is invalid (`aria-invalid="true"`, such as a wrong date or To before From); focus goes to the first such field, and the browser's own validation bubble is never used.
- **Narrow:** fields sit in a grid of 4 columns that steps down to 3, 2 and 1 as the content narrows. On phones the panel starts collapsed, and the chips still show what is filtered.

## FormField

- **Input:** name, label (Thai), type (text, number, money, date (the kit `DatePicker`), month (the kit `MonthPicker`), select, multiselect, textarea, checkbox, switch, file), placeholder, help text, required, disabled, options (for selects), `action` (a button that works on this field) and its side.
- **States:** default, focus, disabled, read-only, invalid with message, required marker. **Real app:** the server validates again; the browser's checks are a convenience, never the guard.
- **Rules:** label always visible (no placeholder-as-label); money and number inputs right-aligned; type `date` is the kit `DatePicker` everywhere, never the browser's `<input type="date">`; a month with its year is type `month`, the kit `MonthPicker`, never a `select`; a `select` of at most 5 fixed options, the empty choice counted, is the kit `ChoiceButtons`, all of them in view; a short fixed `multiselect` and every `checkbox` are the kit `CheckButtons`; a choice among more than 10 options, or from a list that grows with the data, is the kit `SearchSelect`.
- **Narrow:** a form lays its fields in the kit's form grid, which becomes one column at the narrowest content step. There, the form's action buttons stretch to full width.

### A field with a button

A button that works on the value of one field, such as copy, open the link, generate, look up or scan, is part of that field. Pages give it to `FormField` as `action`; a page never lays out an input and its button by itself.
- **One line, at every width:** the label on top, then the input and its button side by side, then the help text or the message under both. The button is never under the input, above it, or on a line of its own. The input takes the room that is left and shrinks; the button keeps its width and its text never wraps.
- **Side:** after the input by default. Before it (`actionSide`: `start`) only when the button is pressed first and fills the input (scan, pick from a map). The same action is on the same side in the whole app, and Tab follows the order on the screen.
- **How many:** at most two, side by side on the same side (copy, then open).
- **The button:** a kit `Button`, `type="button"` (open is an `<a>` with the same look, since it only navigates), variant `outline`, with its icon, as tall as the input (`sm` beside a small one); never `primary`, which belongs to the form. Its `aria-label` names the action and the field ("คัดลอกลิงก์ของรอบ"), since a page may hold several.
- **Copy:** the input is read-only and its text can be selected. The result is a `Toast` ("คัดลอกลิงก์แล้ว"). A browser refuses the clipboard on a page without https; then the text is selected for the user and the `Toast` says to copy it by hand.
- **States:** a read-only field keeps the buttons that only read it (copy, open) and has none that change it; an empty value disables copy and open; a disabled field disables its button; while the button's action runs it shows loading and keeps its width; an invalid field has the danger border on the input only. A button the user has no permission for is not rendered, and the input takes the whole line.
- **Room:** in the form grid a link, or any value longer than half a row, takes the whole row.
- **Not this:** "ค้นหา" and "ล้างตัวกรอง" of `FilterPanel` and the action row of a form, which work on many fields; and the icons an input draws inside its own box (the calendar of `DatePicker` and `MonthPicker`, the arrow of `SearchSelect`).
- **Narrow:** still one line. When the line is at most 320 px wide, a button with an icon shows the icon only, with its `Tooltip`. The full-width buttons of a form's action row are not a rule for this one.
- **Style guide:** a read-only link with copy, the same with copy and open, a button before the input, an invalid field with a button, and the first one in a box of 300 px.
- **Look:** a flex line in `app.css` that does not wrap: `gap` 8px, the input `flex: 1 1 0` with `min-width: 0`, the button `flex: none` and `white-space: nowrap`. Copying is done by the kit's script, never by a page.

## ChoiceButtons

A radio button list drawn as buttons, for one choice among a few: every option is in view and one click picks it, where a select takes two. Pages use it only through `FormField` type `select`, in forms and in `FilterPanel`. It is not `Tabs`, and it is not a row of action buttons.

- **When:** a `select` of at most 5 options whose list is fixed or rarely changes (a status, a type, a payment channel). The empty choice ("ทั้งหมด", "ไม่ระบุ") is a button too, so it counts. 6 to 10 fixed options are a plain select; more, or a list that grows with the data, is `SearchSelect`. The number of options decides, never the page's taste. **Real app:** `FormField` makes the choice, so a list that gains a sixth option becomes a select by itself.
- **Stays a plain select** however few the options: the header search row of a table, a field inside a table row, and the page-size select, where there is no room for buttons. A `multiselect` is never ChoiceButtons: a short one is `CheckButtons`.
- **Three looks, one markup**, picked by `FormField` from what the options are:
  - `buttons`, the default: separate buttons, each with a ring that becomes a tick when picked.
  - `status`: the options are statuses of a `StatusBadge` dictionary. Pills, each in the hue of its status; "ทั้งหมด" takes the primary.
  - `cards`: the options carry a description the user needs to choose. An icon tile, the label and one short line under it. Forms only; a filter shows the same options as `buttons`, or as `status` when they are statuses.
- **Empty and first value:** a radio cannot be unpicked, so a field that is not required has "ไม่ระบุ" as its last button, and a filter has "ทั้งหมด" as its first, picked at the start. A required field with no default starts with nothing picked; the kit never picks the first option for the user.
- **Markup:** a `<fieldset>` with the label as its `<legend>`, and in it one `<label>` per option around a real `<input type="radio">`, which covers its button and is invisible, never `display: none`. So binding, reset, validation, Tab (one stop) and the arrow keys are the browser's own. No `<button>` or `<div role="radio">`, and no script.
- **Room:** buttons wrap to the next line and labels are never cut. In the form grid a field of 4 or 5 options, and every `cards` field, takes the whole row (`.app-form-full`); in `FilterPanel` a field of 4 or 5 options takes two cells.
- **States:** nothing picked, picked, hover, focus, invalid (danger borders and the message under the group; focus goes to the first button), disabled, and read-only, which looks disabled and sends its value in a hidden input. The picked one shows by its tick as well as its color. A picked value that is no longer offered stays as a button until the user picks another.
- **Narrow:** buttons are at least `--app-touch-target` tall on touch screens; cards stack in one column.
- **Style guide:** each look in each state, a field of 5 options beside one of 6.
- **Look:** house-style.md "Short choices", in `app.css`. Pages write the markup above; no script turns a select into it.

## CheckButtons

Checkboxes drawn like `ChoiceButtons`: the same buttons, with a square box where a radio has a ring. Round means pick one, square means tick any number. Pages use it only through `FormField` type `multiselect` (a list) and `checkbox` (one yes or no).

- **List:** a `multiselect` whose options are fixed or rarely change (days, document types, channels): at most 10 in a form, at most 5 in `FilterPanel`. More, or a list that grows with the data, is `SearchSelect`, and so is every `multiselect` in a header search row or inside a table row, where there is no room for buttons. Never a `<select multiple>`.
- **Looks:** the three of `ChoiceButtons` (`buttons`, `status`, `cards`), picked by the same rules.
- **Nothing ticked** means none in a form and all in a filter, so there is no "ทั้งหมด" or "ไม่ระบุ" box. A required list needs at least one ticked.
- **One checkbox:** a single button whose text says what a tick means ("ยกเว้นภาษีมูลค่าเพิ่ม"), with no label above it; a sentence wraps inside the button, and a description goes in a `<small>` under the text. It is saved with the form. A `switch` keeps its track and is for a setting that takes effect at once.
- **Without a button:** a table's row and select-all boxes, a permission grid, a checkbox in a table row and the options of a `SearchSelect` multiselect are the box alone (`.app-check`), 16px, each with an `aria-label` unless its option or label already names it. Where a table has a select-all box, it shows a dash when only some rows are ticked. On touch screens the cell or the label around the box is the tap area.
- **Markup:** that of `ChoiceButtons` with a real `<input type="checkbox">` per option, all with one name; a single checkbox sits in a `<div class="app-choice">`, without `<fieldset>` and `<legend>`. Each box is a Tab stop and Space ticks it. No `<div role="checkbox">`.
- **Binding and validation:** an unticked box sends nothing, so the server reads a missing list as empty and a missing single value as false (`asp-for` adds the hidden `false` itself). The browser's `required` cannot say "at least one of these": `FormField` checks it, and the server checks it again, as it does a box that must be ticked.
- **Room:** as for `ChoiceButtons`; a list of 4 or more takes the whole row of the form grid, and in `FilterPanel` a list of 4 or 5 takes two cells.
- **States:** none, some and all ticked, hover, focus, invalid (the message under the group; focus goes to the first box), disabled (the whole list or one option), and read-only, which looks disabled and sends one hidden input per ticked value. A ticked value that is no longer offered stays until the user unticks it.
- **Narrow:** as for `ChoiceButtons`.
- **Style guide:** each look in each state, a checkbox list beside a radio list, one checkbox with and without a description, and the box alone unticked, ticked, with the dash and disabled.
- **Look:** house-style.md "Checkboxes", in `app.css`. Pages write the markup; only the "at least one" check and the select-all dash need a script.

## SearchSelect

The dropdown list with a search box, for choosing from a long list. Pages use it only through `FormField` type `select` or `multiselect`, in forms and in `FilterPanel` alike. It is not `Dropdown`, which is a menu of actions.

- **When:** a `select` or `multiselect` with more than 10 options (the empty choice, such as "ทั้งหมด", is not counted), and every list that grows with the data (customers, products, users), however short it is today, so the field does not change its form on the day the eleventh record is added. A fixed `select` of 6 to 10 stays a plain select, and one of at most 5 is `ChoiceButtons`. A fixed `multiselect` of at most 10 in a form, or 5 in a filter, is `CheckButtons`; a longer one is SearchSelect. `FormField` makes the choice from the options it gets; a page never does.
- **Pick only:** what is typed searches the list and is never the value. No `<datalist>`, and no text box that suggests values, stands in for it.
- **Closed:** looks like the kit's select: the picked label or the empty text, the arrow, and × to clear when the field is not required. A multiselect shows the first label and "+N".
- **Open:** a click, Enter, Space or ↓ opens a list under the field (above it when there is no room), as wide as the field or wider, with the search box on top, focused and empty, and the picked option marked and in view. The list scrolls inside itself, about 8 rows tall.
- **Search:** matches any part of the label, and of the code when options have one, ignoring upper and lower case. Nothing found says "ไม่พบ “<คำค้น>”".
- **Keyboard and screen readers:** ↑ and ↓ move, Enter picks, Tab closes and goes on to the next field. Esc closes the list only, never the `Dialog` around it, and leaves the value as it was. A pick closes the list and returns focus to the field; in a multiselect the list stays open and each option has a checkbox. The closed field is a button named by the label and the value (`aria-haspopup="listbox"`, `aria-expanded`); the search box is a `combobox` that points at the active option (`aria-activedescendant`) of a `listbox`.
- **Value:** the real `<select>` stays in the form, visually hidden, out of the tab order and `aria-hidden`, and holds the key; the kit follows its `change` and `reset`.
- **In the kit:** `shell.js` turns every such select into a SearchSelect on load, and again whenever a `Dialog` fills its body, with the list placed inside that element. It searches the sample options in the browser. **Real app:** a list that grows with the data is searched and read on the server one page at a time, within the user's data scope, never loaded whole.
- **States:** empty, picked, open, nothing found, invalid, disabled, read-only. The style guide shows each, and a select of 10 options beside one of 11.
- **Narrow:** the list stays inside the window, and its rows are at least `--app-touch-target` tall.

## DatePicker

The one date input of the kit. Pages use it only through `FormField` type `date` or `DateRangeField`, which show its messages. It is a text field typed in the project's date format, plus a calendar that shows English and Thai. It never uses the browser's `<input type="date">`, whose look and format follow the browser's locale, and it never formats dates with `Intl` and a Thai locale, which can print the Buddhist year where the Gregorian one is meant.

- **Date format: one setting for the whole kit.** design-system.md Decisions records it, and one config in `datepicker.js` holds it. The picker, its placeholder and messages, the DataTable `date` column, `kit.formatDate` and every date the kit displays read that config; pages never format dates themselves.
  - Pattern, from a closed set: `DD/MM/YYYY` (default), `DD-MM-YYYY`, `DD.MM.YYYY`, `YYYY-MM-DD`.
  - Year: ค.ศ. (default) or พ.ศ. (the Gregorian year + 543). Only what people see and type changes; the stored and exchanged value stays Gregorian.
  - Today: in Asia/Bangkok unless the decision names another time zone, never the browser's.
- **Value:** an ISO calendar date `YYYY-MM-DD` (Gregorian) in and out, or empty. A hidden input carries the field's `name` with the ISO value, so a submitted form or `FilterPanel` sends `2026-09-27` whatever the display pattern. The change event gets the ISO date as soon as the text is a whole date, and empty while the text is empty or not a date.
- **Input:** value or default value (ISO), name, label (it names the calendar button and the calendar), min and max (ISO), required, disabled, read-only.
- **Typing:** the placeholder is the pattern (`DD/MM/YYYY`). The field accepts the configured order with `/`, `-` or `.` between the parts, one- or two-digit day and month, eight digits with no separator in the configured order, and a pasted ISO date (year first, when the pattern is not year first; always Gregorian). On blur or Enter it rewrites the text in the pattern. No `maxlength`, so a pasted date with spaces still fits. Gregorian years 1900 to 2399 only.
  - Parse with integer year, month and day arithmetic only: never `new Date(text)` or `toISOString()`, which read the browser's time zone and can shift the day.
  - The parser is checked against this table. The style guide runs every row through `datepicker.js` and shows the result with ✓ or ✗; the real app turns the table into a unit test:

    | Setting | Typed | Result |
    |---|---|---|
    | `DD/MM/YYYY`, ค.ศ. | `27/09/2026` | `2026-09-27` |
    | `DD/MM/YYYY`, ค.ศ. | `1/9/2026` | `2026-09-01` |
    | `DD/MM/YYYY`, ค.ศ. | `27-09-2026` or `27.09.2026` | `2026-09-27` |
    | `DD/MM/YYYY`, ค.ศ. | `27092026` | `2026-09-27` |
    | `DD/MM/YYYY`, ค.ศ. | `2026-09-27` (pasted ISO) | `2026-09-27` |
    | `DD/MM/YYYY`, ค.ศ. | `29/02/2028` | `2028-02-29` |
    | `DD/MM/YYYY`, ค.ศ. | `29/02/2027` or `31/02/2026` | format message |
    | `DD/MM/YYYY`, ค.ศ. | `27/09/26` (two-digit year) | format message |
    | `DD/MM/YYYY`, ค.ศ. | `27/09/2569` | wrong-year message (2400 or later is refused, never converted) |
    | `DD/MM/YYYY`, พ.ศ. | `27/09/2569` | `2026-09-27` |
    | `DD/MM/YYYY`, พ.ศ. | `27/09/2026` | wrong-year message (below 2400 is refused, never converted) |
    | `DD/MM/YYYY`, พ.ศ. | `2026-09-27` (pasted ISO) | `2026-09-27` |
    | `YYYY-MM-DD`, ค.ศ. | `2026-9-27` or `20260927` | `2026-09-27` |
    | any | empty | empty, no message |

    Rows written for another setting than the project's are run with that setting passed in, so every row is checked whatever the project chose.
- **Messages,** English · Thai, under the field. They appear on blur or Enter and clear as soon as the text is fixed; `FormField`'s own error takes precedence:
  - format: "Enter a date as DD/MM/YYYY · กรอกวันที่เป็น วว/ดด/ปปปป", in the configured pattern;
  - wrong year: "Use the Gregorian year, such as 2026 · ใช้ปี ค.ศ. เช่น 2026" under ค.ศ., or "Use the Buddhist year, such as 2569 · ใช้ปี พ.ศ. เช่น 2569" under พ.ศ.;
  - outside min or max: "Must not be before <date> · ต้องไม่ก่อน <date>" or "Must not be after <date> · ต้องไม่หลัง <date>", the date in the pattern.
- **Calendar:** the calendar button inside the field, or Alt+↓ in the text, opens a popover (`role="dialog"`) under the field, or above it or right-aligned when it would not fit. It opens on the field's month, or on today's.
  - **Days:** the title shows the English month and year on one line and the Thai month under it ("October 2026" over "ตุลาคม"; under พ.ศ. the year reads 2569). « and » move a year, ‹ and › a month. The week starts on Sunday, and each weekday shows its short English name over the short Thai one: Su อา, Mo จ, Tu อ, We พ, Th พฤ, Fr ศ, Sa ส.
  - **Months:** a click on the title shows the 12 months, English over Thai, three per row, with the year as the title and ‹ › for the year.
  - **Years:** a click on the year shows a page of 12 years, with ‹ › for the page. Picking a year opens its months, and picking a month opens its days, on the same day number cut to the month's length (31 → 30).
  - Month and weekday names are written out in the kit, not taken from `Intl`.
  - The selected day, month or year is filled with `--app-primary`, its text in `--app-on-primary`; today's has a ring in `--app-primary`. Anything wholly outside min and max is struck through in `--app-text-muted` and cannot be picked.
  - Footer, in every view: "Today · วันนี้" (off when today is outside min and max) and "Clear · ล้าง".
  - Keyboard: the arrows move one cell or one row; Home and End go to the ends of the week; PageUp and PageDown move a month (with Shift, a year) in days, a year in months, and 12 years in years; Enter picks. Esc steps back years → months → days, then closes and returns focus to the calendar button.
  - It closes on a pick of a day, Today, Clear, Esc in the days view, a click outside, or Tab out of it. After a pick, focus returns to the text.
- **Reset:** the owning form's reset (FilterPanel "ล้างตัวกรอง") returns the field to its default value and clears its message.
- **States:** empty, filled, focus, invalid, with min and max, disabled, read-only; disabled and read-only turn the calendar button off. The style guide shows each state and the three calendar views.
- **In the kit:** `datepicker.js` turns every date field into a DatePicker on load, and again whenever a `Dialog` fills its body, so a date field inside it gets it too.
- **Real app:** the same behaviour in its stack. The visible text input carries the validation and its single message element; the hidden ISO input carries the value that binds, never the display text, whatever the server's culture; and the server checks the ISO value again (required, min, max).

## DateRangeField

A From and To pair: two `FormField` date cells that the filter and form grids lay out as two fields. Input: an id (the inputs are `<id>-from` and `<id>-to`), the two names (default `from` and `to`), labels (default "วันที่เริ่มต้น" and "วันที่สิ้นสุด"), values, min and max, required, disabled, read-only. A To earlier than From shows "Date To must not be before Date From · วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่มต้น" under To; the same day is allowed. **Narrow:** the two cells follow the grid, side by side while there is room and stacked at the narrowest step.

## MonthPicker

The calendar that picks a month with its year and no day: a tax month, a billing period, the month of a report. It is the `DatePicker`'s calendar opened on its months. Pages use it only through `FormField` type `month` or `MonthRangeField`.

- **Use:** wherever the day does not matter. Never a date field whose day is thrown away, never two selects for the month and the year, and never the browser's `<input type="month">`, whose look and language follow the browser. A month without a year ("every March") and a year alone stay a `select`.
- **Value:** `YYYY-MM` (Gregorian) in and out, or empty, in a hidden input that carries the field's `name`. It is text: compared as text and split into two whole numbers, never turned into a date in the browser. **Real app:** the server binds it as text, checks the pattern, required, min and max again, and makes its own first and last day of it.
- **Shown:** the Thai month in full and the year, "ธันวาคม 2026", or "ธันวาคม 2569" when the kit's year setting is พ.ศ. (`DatePicker`, "Date format"). `datepicker.js` writes it, for the field, a `DataTable` column of format `month` and everywhere else.
- **Input:** value or default value, name, label, min and max (`YYYY-MM`), required, disabled, read-only.
- **Field:** a button with the look and the height of an input, the calendar icon at its end, and "เลือกเดือน" as its placeholder. Nothing is typed, so there is no wrong format to report. A click, Enter, Space or ↓ opens the calendar; its accessible name is the label and the month picked.
- **Calendar:** a popover placed as the DatePicker's. It opens on the year of the month picked, or on this year, or on the nearest year min and max allow.
  - **Months:** the 12 months, the short English name over the Thai one, three per row. The title is the year, with ‹ › to the year before and after.
  - **Years:** a click on the title shows a page of 12 years, with ‹ › for the page. Picking a year returns to its months.
  - The month picked, this month and the months outside min and max look as the same cells of `DatePicker` do, and a month outside cannot be picked.
  - Footer, in both views: "This month · เดือนนี้" (off when it is outside min and max) and, unless the field is required, "Clear · ล้าง".
  - Keyboard: the arrows move one month or one row, and go on into the next or the previous year at the ends; PageUp and PageDown move a year in months and 12 years in years; Enter picks. Esc steps back from years to months, then closes the calendar only, never the `Dialog` around it.
  - It closes on a pick of a month, This month, Clear, Esc in the months view, a click outside, or Tab out of it. Focus then returns to the field.
- **Required:** `FormField` checks it, since a button has no `required` of its own.
- **Reset:** as `DatePicker`.
- **States:** empty, picked, open, invalid, with min and max, disabled, read-only. The style guide shows each, with the months and the years view, beside a date field so that both look like one family.
- **In the kit:** `datepicker.js` turns every month field into a MonthPicker on load, and again whenever a `Dialog` fills its body. **Real app:** the same behaviour in its stack.

## MonthRangeField

A From and To pair of months: two `FormField` month cells that the filter and form grids lay out as two fields. Input: an id (the fields are `<id>-from` and `<id>-to`), the two names (default `from` and `to`), labels (default "เดือนเริ่มต้น" and "เดือนสิ้นสุด"), values, min and max, required, disabled, read-only. To offers no month before From, and the same month is allowed. When From moves past To, "Month To must not be before Month From · เดือนสิ้นสุดต้องไม่ก่อนเดือนเริ่มต้น" shows under To, and `FilterPanel` does not search. The range runs to the last day of the To month. **Narrow:** as `DateRangeField`.

## PageHeader

Title, optional subtitle (counts and freshness, such as "รวม 1,247 ราย · อัปเดตล่าสุด 2 นาทีที่แล้ว"), the breadcrumb unless design-system.md puts it in the `AppShell` top bar (one home, never both), up to one primary `Button`, a few secondary actions as outline or icon buttons, and the rest in a `Dropdown`. An optional KPI strip of `Card`s may follow it. **Narrow:** the actions move under the title; the secondary actions stay in the dropdown.

## StatusBadge

`StatusBadge(status)` maps each domain status to a Thai label and a hue (`--app-hue-*`, as house-style.md "Hues" orders them by meaning) in one dictionary in `shell.js`. Two statuses of one dictionary never share a hue; a pipeline longer than the palette pairs a reused hue with an icon. The chip shows a dot and the label, so a status reads without its color. Pages never choose badge colors themselves.

## EmptyState

Icon, short Thai message, optional primary action ("สร้างรายการแรก").

## ConfirmDialog

A `Dialog` with a title, a sentence stating exactly what will happen ("ยกเลิกงาน JOB-0012 และคืนรถให้ว่าง"), confirm button in danger style for destructive actions, cancel. Opened by the kit's script from a `data-confirm` attribute on the trigger, so no page writes its own. **Narrow:** never wider than the window minus 32 px.

## Toast

Success, error, info. Raised by `kit.toast(tone, text)`, so any action can raise one without page-specific script; **Real app:** an action's response can raise one the same way. Toasts stack in the bottom right, at most 380 px wide. **Narrow:** never wider than the window minus 32 px.

## Button

- **Input:** Thai text, variant, size (default, or `sm` in tables and toolbars), an optional icon on the left, icon-only (then an `aria-label` and a `Tooltip` are required), loading, disabled, type (`button` or `submit`), an optional permission key.
- **Variants:** `primary` for the one main action of a page, form or dialog; `secondary` and `outline` for the others; `danger` for destructive actions, always behind `ConfirmDialog`; `link` for a quiet action inside text. A `<button>` acts; an `<a>` only navigates.
- **Behaviour:** while loading, the button shows a spinner in place of its icon, keeps its width, and is disabled, so a double click submits once. A button the user has no permission for is not rendered (`data-can`); it is never shown disabled as a hint.
- **States:** default, hover, focus (ring from `--app-focus-ring`), active, disabled, loading.
- **Narrow:** at least `--app-touch-target` high on tablet and phone sizes. In a form's action row at the narrowest step, buttons stretch to full width, as `FormField` says.
- Bootstrap's `.btn` classes, which the token bridge colors.

## Card

- **Input:** an optional header (title, optional subtitle, optional actions on the right), a body, an optional footer.
- **Use:** groups related content on a detail page, a form section or a dashboard. A KPI card is a Card variant: a label, a value in the kit's number or money format, an optional change against the previous period, and an optional icon in a tinted tile. A strip of KPI cards gives its tiles hues in a fixed order (sky, violet, emerald, amber, then the rest of the palette), so a page never picks one. A list of records in the back office is a `DataTable`, never a grid of cards.
- **States:** default, loading (a `Loading` skeleton in the body), empty (`EmptyState` in the body).
- **Narrow:** cards sit in the kit's grid and stack to one column at the narrowest step; header actions wrap under the title.
- Bootstrap's `.card`.

## Dialog

A modal over the page with content: a record's details, a short form, a picker. Records and forms that open over a page open here only: the kit has no panel that slides in from the side, because a narrow strip at the edge makes a record hard to read (the user's rule, 2026-12-17). "Drawer" means the sidebar's state in `AppShell` only. `ConfirmDialog` is a Dialog that holds one sentence.
- **Input:** title, body, footer buttons (the main action last, Cancel before it), size, busy.
- **Size:** whoever builds the page picks it from the content, without asking the user, and writes it in the page's row of the screen list (`Dialog lg`), where the user can change it in a word.

  | Size | Width | For |
  |---|---|---|
  | `sm` (เล็ก) | 448 px | a question to confirm, a form of one or two short fields, a summary of about six facts |
  | `md` (กลาง), the default | 640 px | a form of 3 to 8 fields, one section with more facts than that, a short list of up to three columns |
  | `lg` (ใหญ่) | 896 px | a whole record, content with sections, `Tabs`, a table of four columns or more or a document, a form of more than 8 fields |

  Between two sizes, take the larger: easy reading comes first. The same content has the same size in the whole app, and the size does not change while the dialog is open (loading, another tab). What `lg` cannot hold without scrolling sideways, or a record of several large tables, is a page.
- **Height:** as tall as its content, at most the window less 64 px. The header and the footer stay, and the body scrolls inside, at every width.
- **Behaviour:** on opening, focus goes to the first control inside, or to ×, and stays inside the dialog; on closing, it returns to the element that opened it. ×, Esc and Cancel close it; with unsaved changes in a form they ask first, through `ConfirmDialog`. A click on the backdrop closes it only when it holds no form, so typed input is never lost by a stray click. While busy (its action runs), Esc and × do nothing and the main button shows loading. The page behind does not scroll.
- **Use:** a record with several parts to edit, or a form that edits a table of lines, is a page instead.
- **Narrow:** never wider than the window minus 32 px. On phone sizes every size fills the width.
- Bootstrap's modal (`modal-dialog-scrollable`, its width from the size); the kit's script fills its body.

## QuickView

A record, or one section of it, shown over the page the user is on, so a list keeps its place while its details are read. On a list page it is the default way to see a row's details. A separate detail page is for what an `lg` Dialog cannot hold, a link to share, or printing.

- **Openers:** an icon in an `icons` cell (opens that key's section), the row action "ดูรายละเอียด" with an eye icon (the whole record), or a link in a cell such as the record's name. A click elsewhere on the row may open the record too (the list then has no `rowUrl`), but the link or the eye action is always there, because a row is not a keyboard target.
- **Where it opens:** always in a `Dialog`, in the size its content needs (`Dialog`, "Size"): one section or a short summary (a coverage's limit and conditions; about six facts, no table) is `sm`, a longer section `md`; the whole record, or content with a table or `Tabs`, is `lg`.
- **Content:** built from the kit: `DetailView`, and in an `lg` Dialog also `Tabs` or a small `DataTable`. In the kit, `shell.js` fills it from the sample row (or a sample JSON file) after a short `Loading` skeleton. A section the user may not see (`kit.can` says no) has no icon, and restricted fields are left out, as `DetailView` says. **Real app:** the content comes from an endpoint of the list's page, one per opener kind (`GET <route>/<id>/quick` for the record, `GET <route>/<id>/quick/<section>` for a section); it checks the list's view permission and applies the same data scope, so a typed URL for a row outside the scope gets 403, and a hidden section's endpoint returns 403 too.
- **Behaviour:** the body shows a `Loading` skeleton, then the content. A load error shows an `Alert` with "ลองใหม่" inside the Dialog, never a `Toast`. The list behind keeps its filters, sort, page and scroll, and closing returns focus to the opener. The title repeats what was opened ("ความคุ้มครองอุบัติเหตุ · แพกเกจ PKG-0012") and, for an icon, its state. The footer holds the record's main action when `kit.can` grants it (such as "แก้ไข" or "เลือกแพกเกจนี้") and "เปิดหน้าเต็ม" when a detail page exists. A quick view of the whole record is in the URL (`?view=<id>`, plus `&section=<key>` when opened at a section of it), so a reload or a shared link reopens it; one of a single section adds nothing to the URL.
- **States:** loading, content, load error with retry, and an empty section ("—" values, or `EmptyState` for a section with nothing in it). The style guide shows the error state with a sample that fails on purpose.
- **Narrow:** as `Dialog`.

## Alert

An inline message in a page or a section.
- **Input:** tone (`info`, `success`, `warning`, `danger`), optional title, text, an optional action (such as "ลองใหม่"), optional close button.
- **Use:** something the user must see in place: a load error with retry, a warning about this record, a note at the top of a page. The result of an action is a `Toast`, not an Alert.
- **Behaviour:** `danger` carries `role="alert"`; a waiting state carries `role="status"`; the others no role. Background from the tone's `--app-*-subtle` token, border and icon from its `--app-*` token. Every alert has an icon and text, never color alone.
- **Narrow:** the full width of its container; the action wraps under the text.
- Bootstrap's `.alert`.

## Tabs

- **Input:** the tabs (Thai label, optional count badge, permission key) and the active one, held in the URL (`?tab=history`) so a reload keeps it.
- **Behaviour:** for the sections of one record (ข้อมูลทั่วไป, ประวัติ, เอกสารแนบ). A tab's content loads when it is first opened. The arrow keys move between tabs, as the ARIA tabs pattern says. A tab the user has no permission for is not rendered.
- **Narrow:** the tab list scrolls sideways inside its own box; it never wraps into two rows.
- Bootstrap's `.nav-tabs`.

## Dropdown

- **Input:** a trigger button and items (Thai label, icon, permission key, `danger`, divider).
- **Use:** a row's "more actions", and `PageHeader`'s secondary actions. A `danger` item goes through `ConfirmDialog`.
- **Behaviour:** Enter, Space or ↓ opens it; the arrows move; Esc closes it and returns focus to the trigger. Items the user has no permission for are not rendered, and a dropdown with no visible item is not rendered either.
- **Narrow:** the menu stays inside the window, aligned to the trigger's end when it would overflow.
- Bootstrap's dropdown.

## Tooltip

A short label on hover and on keyboard focus: an icon-only button, the sidebar rail, a cut-off cell. It is never the only place important information lives, and never sits on a disabled element (wrap it). Screen readers get the same text through `aria-label` or `aria-describedby`. **Narrow:** touch has no hover, so the information must also be reachable another way (a `QuickView`, or the full text on the detail page). Bootstrap's tooltip, set up by `shell.js` on load and whenever a `Dialog` fills its body.

## Loading

Three forms: a spinner inside a `Button` while its action runs; a thin bar at the top of a `DataTable` or `Card` while its content reloads, with the old content kept and dimmed; a skeleton for the first load of a `Card` or a detail page. Never a full-page overlay for a partial update. It appears only after about 300 ms, so quick responses do not flicker, and the loading region carries `aria-busy="true"`. The kit's scripts set it while they fill content; the style guide can hold each form in place to show it. **Narrow:** the same.

## DetailView

The read-only view of one record: label and value pairs in the kit's grid, grouped into `Card`s by section. Values use the kit's formats (money, the project date format, `StatusBadge`); an empty value shows "—". A field the user may not see is left out, never blanked (in the kit through `data-can`; **Real app:** the server leaves it out of the response). In a `Dialog` the pairs follow the dialog's own box, whose body is a size container: one column in `sm`, two in `md`, three in `lg`. A link or a code the user takes elsewhere has its copy button on the same line: a link is a read-only `FormField` with `action` over the whole row, a short code is its text with an icon-only button right after it ("A field with a button"). **Narrow:** one column, each label above its value.

## SidebarMenu

- **Input:** the menu definition in `shell.js` (groups, then items with a Thai label, the page, an icon and the permission key that shows it) and the current user (see [access-data.md](access-data.md)).
- **Behaviour:** shows only the items whose key `kit.can` grants; a group with no visible item is hidden; the active item follows the current page and carries `aria-current="page"`. Pages never add menu items in their own markup. A new page adds its item, with its permission key, to the menu definition. **Real app:** the endpoint behind each item checks the same key; hiding a menu item is not security.
- **Icons:** every item has an icon, because the rail shows nothing else. An optional badge shows a pending count.
- **Groups and footer:** items sit in named groups (such as หลัก, ข้อมูลหลัก, ตั้งค่า); an optional footer line shows the app version and its status. The active item is marked by more than color (the house style adds a bar at the sidebar's edge).
- **States:** expanded, rail and drawer, as `AppShell` describes.

## PrototypeBanner

- A slim warning-colored bar at the top: "PROTOTYPE – ข้อมูลจำลอง ยังไม่บันทึกข้อมูลจริง".
- On the right, the user switcher: a select that lists every user in `../data/users.json` as "ชื่อ · ตำแหน่ง (role)", with the current user selected. Changing it remembers the chosen id (local storage, wrapped as responsive.md §3 says) and reloads the page, so the menu, rows, buttons and fields change to that user's roles. With one user only, the select shows that user and changes nothing.
- **Narrow:** the label shortens to "PROTOTYPE"; the switcher stays.
- Always shown in the kit, which is a prototype by nature. **Real app:** the banner, the fake users and the switcher exist only in a development or demo environment, never in production; the real sign-in replaces them.
