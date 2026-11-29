# read-model data

Two tables in the database: `outbox_event`, the events waiting for the broker, and `read_model_state`, one row per read model. Both are transient records of the pipeline: they write no Activity Log rows. The read model itself lives in Redis, not in these tables.

## outbox_event

One row per change of a record that has a read model, written in the same transaction as the change (RM-D02).

| Column | Type | Rule |
|---|---|---|
| id | bigint | primary key, increasing; the relay sends in this order (RM-D04) |
| event_id | uuid | unique; consumers use it to log and trace an event |
| entity | text | the read model it feeds, `{entity}` |
| record_id | text | the id of the changed record |
| version | bigint | the record's version after the change (RM-D05) |
| kind | text | `Upserted` or `Deleted` |
| payload | jsonb | the fields the read model holds, after the change; empty for `Deleted` |
| created_at | timestamptz | when the change was saved |
| sent_at | timestamptz | when the broker confirmed it; empty while waiting |
| attempts | int | publish attempts, from 0 |
| last_error | text | the last publish error, at most 2000 characters |

Index on `id` where `sent_at` is empty, for the relay; rows are deleted `{read-model.outbox_retention_days}` days after `sent_at`.

## read_model_state

One row per read model, kept by the rebuild and reconcile jobs (RM-D09).

| Column | Type | Rule |
|---|---|---|
| entity | text | primary key, `{entity}` |
| active_version | int | the key prefix version reads use, `v<n>` |
| building_version | int | the version a running rebuild writes; empty when none runs |
| built_at | timestamptz | when the active version was finished |
| reconciled_at | timestamptz | the end of the last reconcile |
| reconcile_fixed | int | records the last reconcile repaired |
