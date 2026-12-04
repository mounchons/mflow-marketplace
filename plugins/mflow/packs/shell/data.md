# Data dictionary of the shell pack

The shell stores one table, the menu settings (SHELL-D26); nothing else. Filters, sort, page and page size live in the address (SHELL-D11); the sidebar's expanded or rail choice and each filter panel's open or closed state are per-browser conveniences that the kit keeps in a cookie or in browser storage, never in the database. The menu definition is code, and the keys behind it belong to the permission pack.

Two answers add one column each to the account table of the users pack, not a table here: option c) of SHELL-D07 (a language switch) adds `preferred_language` (`text`, `th` or `en`, default the project's first language), and option c) of SHELL-D08 (a time zone per user) adds `time_zone` (`text`, an IANA zone name, default `shell.time_zone`). With the pack's answers, neither column exists.

## menu_setting

One row per `{portal}` (per tenant as well when SHELL-D28 is answered b), holding only what differs from the menu definition in code (SHELL-D27). No row means the definition as it is; Put back the defaults deletes the row's content. Each save writes an audit entry when the audit pack is selected.

| Column | Type | Rule |
|---|---|---|
| portal | text | the `{portal}`; primary key (with the tenant key under SHELL-D28 b) |
| settings | jsonb | `closed`: keys of items and groups turned off; `order`: group keys in order, and per group the item keys in order, an item listed under another group being moved there; `groups`: the groups made, `{ key, name }`, keys starting `own-`; `labels`: key → name, only where it differs from the system's; `lines`: item key → `above`, `below`, `both` or `none`, only where it differs from the item's default. A key missing from any part takes the definition's default; unknown keys are refused on save |
| version | int | raised on every save; a save with an older version is refused, so two administrators never overwrite each other unseen |
| updated_at | timestamptz | set on save |
| updated_by | uuid | the account that saved |
