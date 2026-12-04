# The cases a screen's tests cover, and the review before they are done

A test of the path where everything is right misses most regressions. Before writing a screen's tests, read each
sentence of its spec scenarios (and the screen's `Role(s)`, actions and acceptance lines) and list the cases below
that apply to it, each as its own test with its own arrange. Then write them, and before running, read every file
again against "Review".

A flow across screens (`/mflow:e2e flow`) keeps its one long test with a `test.step` per step, as chain.md says, and
checks as it goes; the cases below apply to its other paths and to each screen it passes through only where the
user asked for them. "Act on the second row" and "Review" apply to flows too.

## Cases

- **A limit the spec states** (a length, an amount, a count, a date range): the smallest and the largest allowed
  value, the first value outside each end, and, where a value is required, empty, spaces only, zero and a negative
  number.
- **A rule that compares records** ("already exists", "at most N per company", "only one open"): break it with a
  record the test made itself, not only with seed data.
- **A row action** (edit, delete, approve, cancel, tick): see "Act on the second row". When the list has a filter,
  a search or a sort, repeat the action with each one switched on alone, on the second row shown after it hid or
  moved an earlier row.
- **An action that can be undone** (tick, lock, open and close, activate): one test does it, another starts from
  the done state and undoes it.
- **A sum, a count or a progress figure**: at least three counted records with different values, and one more in a
  state the figure leaves out (cancelled, draft, another company) when it leaves any out. Assert the figure
  computed from the test's own values.
- **A filter or a search**: a list where every record matches, one where none does, and a mixed one.
- **A sort**: records made out of that order, then the whole order asserted.
- **A refusal** (a form the server rejects, a sign-in that fails, a button a role may not press): the message, that
  what the refusal protects held (no record made or changed, the protected page still closed), and a valid try
  right after the refused one that goes through.
- **A state the spec says is kept or ended** (saved, approved, signed out, removed): in its own test, wait for the
  confirmation, reload or open the page again, and check it there; for a state that ended, also open the page
  that needed it.
- **A fixed set** (the options of a select, the seeded statuses, the columns of an export): assert the whole list,
  in order when the spec promises an order; when each member behaves differently, one test per member
  (`test.each` or a loop of tests), never only the first two.

## Act on the second row

When a test changes one record of a list (edit, delete, approve, tick, move), arrange two records, A then B, act on
the second one shown (B when new records go last, A when the newest shows first), and assert both that the change
happened to it and that the first one is unchanged. Acting on the first row cannot tell a correct action from one
that always hits the first row. Use a third record when both neighbours need checking. Only a spec that is about
position one (pin to top, the first row is the default) acts on the first.

## Review: before the tests run

Read every file as its reviewer and fix what you find:

- **A locator by CSS class, test id or DOM shape** where a role, a label or the visible text finds the same
  element: use the accessible one, unless the project's E2E conventions say otherwise.
- **An assertion another row could satisfy**: scope it to the named row, card or dialog.
- **A refusal checked by its message alone**: also check the state it protects.
- **A saved change checked only on the screen that made it**: add the reload or reopen.
- **A value the system makes** (a document number, an id, a time): read it from the page or the API response
  rather than predicting it; when the spec gives the calculation (VAT, a total), assert the literal the test's
  inputs give.
- **A test that needs another to run first, or that changes records another test reads**: give it its own
  records, so it passes when run alone, twice in a row. A project whose E2E tests are one ordered story on one
  database keeps that order, as the skill says.
- **Setup written twice**: move it into the project's helper or fixture.
