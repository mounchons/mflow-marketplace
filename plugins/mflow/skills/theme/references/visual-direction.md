# Visual direction

How theme decides what the kit looks like. The starting point is mflow's house style ([house-style.md](house-style.md)): a modern back-office look with a navy sidebar, a white top bar, sky blue, a bright palette of hues for statuses, avatars and icons, IBM Plex Sans Thai at 13px, and Font Awesome icons. A project adapts it to its customer: a CI replaces the brand family (primary and secondary, with their hover, text and tint steps) and keeps the hues, sidebar, type, icons, shape and layout. A wholly new direction is made only when the user asks for one; then the rest of this file is the method. The contracts in [component-contracts.md](component-contracts.md) say what each component does; the direction says how all of them look. It is decided once, in step 1, and lands only in the tokens and the kit's stylesheet, so every screen follows it without carrying a style of its own.

## Design skills: interface-design first

The user's word (2026-12-02): theme and screen design with the `interface-design` skill (github.com/Dammyjay93/interface-design), and every style the house style does not fix follows it. When the house style and the skill disagree, the house style wins (the user's answer, same day).

- **When the session lists `interface-design`** (under any prefix, such as `interface-design:interface-design`): invoke it with the Skill tool in step 1, before any token is written, and hand it the brief below. Its intent and domain exploration fill the brief's subject, audience and feel; its signature becomes one element of the kit, built as a component and recorded in design-system.md Decisions, never a style on one screen. Follow its discipline for everything below that the house style leaves open: one focal point per view; hierarchy from size, weight and color together; density decided in px and held; uneven spatial rhythm; quiet layering (inputs a shade darker than their surface, low-contrast borders, one depth strategy); every state of every component; polish (tabular figures, hit areas, concentric radius, `text-wrap: balance` on headings); motion under 300 ms with an ease-out curve, on `transform` and `opacity` only, dropped under `prefers-reduced-motion`. State its "before writing each component" checkpoint (intent, hierarchy, palette, depth, surfaces, typography, spacing) once for the kit, in the theme decisions, and run its checks in the critique below.
- **What the house style keeps, over the skill:**
  - the navy sidebar as the one bold place (its "sidebar the same color as the canvas" does not apply);
  - the bright hues on what carries meaning: statuses, avatars, KPI tiles, category icons and counter badges (its "one accent" and "no color for decoration" apply to actions and surfaces: one primary action per area, neutral surfaces);
  - the token names `--app-*`, which every screen reads (its token-naming test does not apply; a domain word may name a token's role in a comment);
  - the kit's components and contracts as "what exists" (its "use what exists" means the kit's `DataTable`, `FormField`, `DatePicker` and the rest, never a new primitive in a screen);
  - IBM Plex Sans Thai, Font Awesome 6 Free, the filter card and the table of [house-style.md](house-style.md).
- **Its saved system** is `.interface-design/system.md` in the project, which the skill reads before any UI work. Theme writes it in step 6 from [assets/interface-design-system.md](../assets/interface-design-system.md) and refreshes it on every `update` that changes tokens or components. It points at `docs/ui/design-system.md` and the tokens file and copies the kit's measurements, so the skill holds to the kit in later sessions. Only theme writes it: when the skill offers to save patterns during a screen, the answer is a `/mflow:theme update <what>` proposal, never an edit of that file.
- **When `interface-design` is not listed:** say so once and recommend installing it, before any design work, as one lettered question (in theme, inside the step-1 batch):
  ```
  ไม่พบ skill interface-design ซึ่ง mflow ใช้ออกแบบ theme และหน้าจอ แนะนำให้ติดตั้ง:
    ! npx skills add Dammyjay93/interface-design -g
  (ติดตั้งที่ ~/.agents/skills/ และ link เข้า ~/.claude/skills/ ทั้ง Claude Code และ Codex ใช้ได้)
  a) ติดตั้งแล้วทำต่อ (แนะนำ)   b) ไม่ติดตั้ง ใช้ frontend-design แทน
  ```
  On a), the user runs the command; check that the session now lists the skill (a new session may be needed) and go on with it. On b), use `frontend-design` and write `Design skill: frontend-design (interface-design not installed, the user's b, <date>)` in design-system.md Decisions, so later screens and updates use it without asking again; a session that lists `interface-design` later asks once whether to switch. mflow never runs the install itself: it downloads code from GitHub, so the user runs it.
- **Using `frontend-design` in its place:** the same way (adapt and critique; a new look only when the user asked for one), with the same precedence: the house style wins. Its own scope is marketing pages, so it is the fallback.
- **When neither is there** (`frontend-design` is not listed either, or a tool that cannot load skills): say so in one line, name `/plugin install frontend-design@claude-plugins-official` as the other choice, and follow the same process from this file alone. Nothing below depends on either skill.
- The README names `interface-design` as the recommended companion and `frontend-design` as the fallback.
- **Questions stay decisions.** A skill may want to confirm the subject, the audience or the direction with the client ("Does that direction feel right?"). The user's step-1 answers are that confirmation: the user speaks for the customer. Anything still open goes to the user as a lettered choice in the same batch as step 1, never as a question parked for the customer.

## The brief

Write it from what step 1 collected, so the skill has nothing left to ask:

```
Subject: <system name>: <one line from docs/vision.md>, for <customer and industry>.
Audience: back-office staff (<roles from the access-control doc or docs/ui/screens.md>), all day, on <devices>.
Primary job: find records fast, read a record's details without leaving the list (quick views), act on it.
Look: mflow's house style (house-style.md: palette, hues, type, icons, sidebar, top bar), adapted to this customer; in the user's words: "<their words>".
      Bright and colorful, as the kit is: statuses, avatars, KPI icon tiles and category icons each take a hue
      (house-style.md, "Where color lives"); surfaces stay neutral. Don't tone the hues down.
      Consistency and density over novelty. A new look only if the user asked for one.
Brand: <primary color or CI guide, logo>. Mockup: <path in docs/source/, or none>.
Thai: every stack that sets Thai text has a Thai face in it (IBM Plex Sans Thai, then Sarabun); line height at least 1.5.
Fixed: <CSS base: Bootstrap 5.3 in mvc-htmx>, the token names in tokens.css, every component contract and its states,
       the AppShell frame (sidebar, top bar, main area), AA contrast for text (fill and text steps), one icon library.
Deliver: palette (4 to 6 named hex values) mapped to the token names, the hue for each status and KPI, type roles and scale, density, the radius and
         shadow scale, the one bold place, and wireframes of the shell, a list page with an icons column and a quick
         view open, and a form page.
```

## What the direction decides

| Decision | Lands in | Rule |
|---|---|---|
| Palette | `--app-primary` and its hover, active, text, subtle and emphasis steps; the same steps for success, warning, danger and info; `--app-bg`, `--app-surface`, `--app-surface-muted`, `--app-border`, `--app-heading`, `--app-text`, `--app-text-muted` | Each color has a fill step and a text step. The fill (the brand's own hue, however light) colors fills, dots, icons, focus rings, tints and active states; the text step colors text on light surfaces and reaches 4.5:1 there, so a light brand never makes links or codes hard to read. Body text on every surface reaches 4.5:1. White text on a solid fill is a recorded decision when it falls below 4.5:1 (house-style.md, "Contrast"). The semantic colors stay recognisable (green success, amber warning, red danger, blue or teal info) and are tuned to sit with the palette, not replaced by it. The hues (`--app-hue-*`) stay as the house style has them under any CI; when the CI's color is close to one of them, statuses skip that hue so a status never looks like an action. |
| Type | `--app-font`, `--app-font-heading`, `--app-font-mono`, `--app-font-size`, `--app-line-height`, `--app-fs-*` | The house style's stack: IBM Plex Sans Thai for Thai, Latin and digits, body 13px, and IBM Plex Mono for codes and plate numbers; weights 400 to 600. Another choice is either one family that covers Thai and Latin (IBM Plex Sans Thai, Noto Sans Thai, Sarabun, Anuphan, Bai Jamjuree, Prompt, Kanit, Chakra Petch) or a Latin face followed by a Thai face designed to sit with it (Inter with Noto Sans Thai, IBM Plex Sans with IBM Plex Sans Thai), so every Thai character comes from a Thai face. A Latin-only face alone only where no Thai appears, such as a wordmark. Clear steps for page title, section title, body and small text. Numbers in tables and KPI cards use tabular figures. |
| Density | `--app-font-size`, `--app-control-height`, `--app-table-head-height`, `--app-table-search-height`, `--app-table-row-height`, the spacing scale, `--app-main-pad-x` and `-y` | From step 1's density answer. Dense back-office is the default: body 13px, 32px controls, a 34px table header and 52px rows. |
| Shape | `--app-radius-sm`, `--app-radius`, `--app-radius-lg`, `--app-radius-pill`, `--app-shadow-float` | The radius grows with the surface (controls, then cards and panels; pills for badges and chips) instead of one radius on everything. Shadows only on what floats over the page (dropdowns, dialogs, side panels); cards in the page flow get a border. |
| The bold place and color | the sidebar tokens (`--app-sidebar-*`) for the brand; the hue tokens (`--app-hue-*`) for meaning | One place carries the brand strongly: the navy sidebar with its active item. In the content area the brand color marks actions and state: the one primary action, the active item, links, selected rows and focus. Everything that carries meaning is in color, from the hues: status chips, initials avatars, KPI icon tiles, category icons and counter badges (house-style.md, "Where color lives"). Surfaces stay neutral (white cards on the app background), so the color reads as information, not decoration. |
| Icons | the kit's icon library (Font Awesome 6 Free, solid, in the house style) | One library and one weight for the menu, buttons and the `icons` column; its licence goes in the Libraries table of `## Stack` (Font Awesome Free: icons CC BY 4.0, fonts SIL OFL 1.1, code MIT). Each icon set (`DataTable` icon column) picks icons a newcomer would recognise for that subject. |
| Motion | `--app-motion` | Only in answer to an action: a dialog or side panel opening, a drawer sliding. Nothing animates on page load, and the kit's stylesheet drops motion under `prefers-reduced-motion`. |

Nothing of the direction goes into screens. A value the tokens lack becomes a new `--app-*` token in the tokens file, used by the kit's stylesheet.

## Avoiding the stock look

Each of these makes a kit look generated, or like every other admin template (adapted from the frontend-design skill's list of generated-design tells and the interface-design skill's "Avoid" list, without its one-accent and sidebar rules, which the house style overrides). Use one only when it is chosen for this customer, and say so in the theme decisions:
- Bootstrap left as it ships: the default blue, and the same radius and shadow on every card.
- Every block of the page in an identical rounded card with the same soft shadow, and gradients as decoration (the house style's only gradients are identity marks: the brand tile and the initials avatars).
- A grey page with one accent color when the subject has statuses, people and categories: color what carries meaning with the hues, as the house style does.
- A warm cream background with a terracotta accent, or near-black with one neon accent.
- Tracked capital labels above content headings; numbered markers on content that is not a sequence. (Small tracked labels for sidebar groups and table headers, as in the house style, are navigation, not decoration.)
- Entrance animations on every section, hover effects on every card.

Check the plan against this list before building, and change what reads as a default. Write what was chosen instead in design-system.md Decisions (`Look:`).

## Three directions when there is no CI

Instead of three bare palettes, propose three directions: a) the house style as it is (recommended), and b) and c) two adaptations of it, each changing the brand family, and at most one more thing (the sidebar color, or the type), for this subject. All three keep the hues and use them the same way. Each has a short name, its palette, its type, its bold place, and one sentence on why it suits this subject and audience. Render all three on the style guide, then let the user pick one by letter. The others are not kept.

## Critique

With tokens and components built, take screenshots of the style guide and of the sample list page with a quick view open, at the acceptance sizes in `docs/ui/design-system.md` (as §5 of [responsive.md](responsive.md) describes), and check:
- the hierarchy reads at a glance: page title, then section, then body;
- in each area one solid primary button is the only strong action color, and the rest of the color comes from the hues: every status, avatar, KPI tile and category icon shows its hue, two statuses never share one, and the colors stay as bright as the kit's;
- numbers in tables line up, and Thai vowels and tone marks are never clipped, in table rows or in buttons;
- the `icons` column reads without color (filled, outlined, struck through), a status reads by its label, and focus is visible everywhere;
- every text and icon meets the contrast in the table above;
- the interface-design checks: **squint** (blurred, the hierarchy still reads and nothing jumps out harshly, no border is the first thing seen), **swap** (where swapping the type or layout for a stock template would change nothing, the kit defaulted), and **signature** (five places where the kit's signature element shows).

Fix what fails, then remove one decoration that does not earn its place. Record the direction in design-system.md Decisions: its name, the bold place, and its source tag (`[เสนอ]` until the user approves the style guide, `[ยืนยัน]` after).

## Screens

`/mflow:screen` adds no look of its own. When `interface-design` is listed (or, without it, `frontend-design`), a screen uses it after reading `.interface-design/system.md`, for composition, hierarchy and wording only: the page's one focal point and how the kit's parts make it win (which column leads, a KPI strip or none, what the filter card shows open), the value, label and meta tiers inside cells through the kit's classes, every state on the page (loading, empty, no results, error), and which facts the table shows and which wait in a quick view, the order of columns, the icon set's labels, and plain Thai labels, buttons and empty-state text. Anything visual the kit cannot express is a kit change through `/mflow:theme update look` or `update <component>`, never a style on one page.
