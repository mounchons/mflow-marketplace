# read-model: requirements

A busy list screen reads from a read model in Redis; the database stays the source of truth. A save writes the database and an outbox row in one transaction; a relay sends the event to RabbitMQ; a consumer updates Redis by the record's version. Example people: `clerk01` saves records and works in branch B1; `clerk02` works in branch B2; `admin01` holds `{job_manage_key}`. Example records: `{entity}` rows `J-100` and `J-101`. The values below are the defaults of `params.md`.

### Requirement: Writes go to the database first
A save of `{entity}` SHALL write the record and one `outbox_event` row in the same database transaction, and SHALL answer the user from that save: its result, or the error of a rule, a duplicate or a changed version. No write SHALL go to the broker before it is in the database. (RM-D02)

#### Scenario: A save that breaks a rule
- **WHEN** `clerk01` saves `J-100` with a value a rule refuses
- **THEN** the answer names the field at once, and no `outbox_event` row is written

#### Scenario: The broker is down at the save
- **WHEN** `clerk01` saves `J-100` while RabbitMQ is down
- **THEN** the save succeeds, and its `outbox_event` row waits unsent

### Requirement: The outbox relay
A relay service that runs all the time (not a scheduled job of the catalog of the pack `jobs`) SHALL read unsent `outbox_event` rows in `id` order, at most {read-model.relay_batch} at a time, publish each to RabbitMQ, wait for the publisher confirm, and only then set `sent_at`. A row that could not be published SHALL be tried again on a later pass. When no row waits, the relay SHALL look again after {read-model.relay_poll_ms} milliseconds. A job of the catalog SHALL delete sent rows {read-model.outbox_retention_days} days after `sent_at`. An event MAY be published more than once. (RM-D03, RM-D04)

#### Scenario: The broker comes back
- **WHEN** RabbitMQ comes back after ten minutes down
- **THEN** every row saved in those ten minutes is published in `id` order and gets its `sent_at`

### Requirement: Consumers apply events by version
Each event SHALL carry `event_id`, the record id and the record's `version`. A consumer SHALL write the record to Redis only when the event's version is greater than the version Redis holds, checked and written in one Redis script, and SHALL acknowledge the message only after that write or after deciding to skip it. A delete SHALL leave a tombstone with its version. (RM-D05)

#### Scenario: An event comes twice
- **WHEN** the event of `J-100` version 7 is delivered twice
- **THEN** Redis holds version 7 once, and the second delivery is acknowledged without a change

#### Scenario: An older event comes late
- **WHEN** the event of `J-100` version 6 arrives after version 7 was applied
- **THEN** Redis keeps version 7

### Requirement: Failed events
A consumer that cannot apply an event SHALL retry it after each delay of {read-model.retry_delays_seconds} seconds, then SHALL move it to the consumer's dead-letter queue. An event in the dead-letter queue SHALL not stop the others. `admin01` SHALL see the dead-letter count on the job screen and SHALL be able to send those events back to be applied again. (RM-D06)

#### Scenario: One broken record
- **WHEN** the event of `J-101` fails on every retry
- **THEN** it lands in the dead-letter queue, the job screen counts one, and the events of other records go on being applied

### Requirement: Reading the list from the read model
`{list_screen}` SHALL read its rows from the Redis read model: its filters, sort and page go to the Redis index, and the answer holds one page of at most {read-model.page_size_max} rows with the total. The read model SHALL hold only the fields the list shows, filters and sorts, with `{scope_fields}` and `version`. The detail page SHALL read the database. (RM-D07)

#### Scenario: Filter and sort
- **WHEN** a user filters `{list_screen}` by status and sorts by date
- **THEN** the page comes from Redis and the database receives no query for the list

### Requirement: Scope on every read
Every read of the read model SHALL add the caller's data scope on `{scope_fields}` to the Redis query on the server; a scope sent by the client SHALL be ignored. A result for one caller SHALL never be served to another. A caller without the list's view key SHALL get 403. (RM-D08)

#### Scenario: Another branch
- **WHEN** `clerk01` of branch B1 asks for the list with a filter for branch B2
- **THEN** no row of branch B2 is in the answer

### Requirement: Rebuilding the read model
A rebuild job SHALL read the database in batches of {read-model.rebuild_batch} and write a new version of the key prefix; while it runs, new events SHALL be written to both versions; when it ends, reads SHALL switch to the new version and the old one SHALL be deleted. It SHALL run when the read model is empty at start-up, when its shape changes, and when `admin01` starts it. A reconcile job SHALL run on {read-model.reconcile_cron}, compare counts and versions with the database, and repair the records that differ. (RM-D09)

#### Scenario: Redis lost its data
- **WHEN** Redis restarts empty
- **THEN** the rebuild runs, the list answers from the database meanwhile, and switches to Redis when the rebuild ends

### Requirement: When Redis or RabbitMQ is down
While Redis does not answer, `{list_screen}` SHALL read the database with the same filters and at most {read-model.fallback_page_size} rows a page, and the job screen SHALL warn. While RabbitMQ is down, saves SHALL go on and their events SHALL wait in the outbox. (RM-D10)

#### Scenario: Redis down
- **WHEN** a user opens `{list_screen}` while Redis is down
- **THEN** the list shows a page of at most {read-model.fallback_page_size} rows from the database, and the job screen shows the warning

### Requirement: After a save
The screen that saved SHALL show the record from the save's answer, not from the read model. The read model SHALL normally follow within {read-model.max_lag_seconds} seconds. When the read model of `{entity}` changes, open pages of `{list_screen}` SHALL be told to read again, and the list SHALL show when its data was last updated. (RM-D11)

#### Scenario: Back to the list
- **WHEN** `clerk01` saves `J-100` and opens `{list_screen}` two seconds later
- **THEN** the detail showed the saved values at once, and the list shows them once the read model has the new version

### Requirement: Health of the pipeline
The job screen SHALL show, for the read model: unsent outbox rows, each queue's length, the dead-letter count, the latest lag (Redis write time less save time), the last reconcile result, and whether Redis and RabbitMQ answer. It SHALL warn when the lag passes {read-model.max_lag_seconds} seconds or the dead-letter queue is not empty. (RM-D12)

#### Scenario: A consumer stopped
- **WHEN** the consumer of `{entity}` stops for five minutes
- **THEN** the job screen shows the queue growing and the lag warning
