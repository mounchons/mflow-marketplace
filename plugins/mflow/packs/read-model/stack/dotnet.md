---
pack: read-model
stack: dotnet
---

# read-model on ASP.NET Core

Applies when the back end is ASP.NET Core with EF Core: profiles `mvc-htmx` and `react-vite`. Guidance for /opsx:propose and apply, not code to paste. The relay and the jobs follow the pack `jobs` and its stack file. `BackgroundService`, `IServiceScopeFactory` and EF Core names are checked against Microsoft Learn; the RabbitMQ and Redis client calls are from the clients' own documentation as remembered and are marked (unverified) where a version matters: check them when the change is proposed, and check each licence for the pinned version, as the tech-stack topic requires.

## Building blocks

| Concern | Use | Note |
|---|---|---|
| Outbox row in the same transaction | A `SaveChangesInterceptor` (or an override of `SaveChangesAsync`) that adds an `OutboxEvent` entity for every tracked change of an entity with a read model | One `SaveChanges`, one transaction: the change and its event commit together. Map the payload with a hand-written mapper to the read model's fields only |
| Version | The entity's concurrency token (`[ConcurrencyCheck]` or `IsConcurrencyToken()` on a `version` column the code raises on every save) | The same number goes into the event (RM-D05); it also gives the save its 409 on a changed version |
| Relay | Its own `BackgroundService` (a hosted service that runs all the time, not a job of the pack `jobs` catalog): open `CreateAsyncScope()` per pass, read `outbox_event` where `sent_at` is null ordered by `id`, take `read-model.relay_batch` rows | With several instances take rows with `FOR UPDATE SKIP LOCKED` (PostgreSQL) or `WITH (UPDLOCK, READPAST, ROWLOCK)` (SQL Server) so two relays never send the same batch in parallel |
| RabbitMQ client | `RabbitMQ.Client` 7.x: `ConnectionFactory.CreateConnectionAsync`, `CreateChannelAsync` with publisher confirms enabled, `BasicPublishAsync` with persistent delivery mode (unverified: the 7.x API is async-only and changed names from 6.x) | One long-lived connection per process; a channel per publisher or consumer, not shared across threads |
| Consumer | `AsyncEventingBasicConsumer`, `BasicQosAsync(prefetchCount: read-model.prefetch)`, `BasicAckAsync` after the Redis write, `BasicNackAsync(requeue: false)` to the dead-letter exchange after the last retry (unverified) | Retries with delays: a delay queue per step with a message TTL that dead-letters back to the work queue, or a counter header; do not block the consumer thread with sleeps |
| Redis client | `StackExchange.Redis`: one `ConnectionMultiplexer` as a singleton | The version check and the write go in one Lua script (`ScriptEvaluateAsync`) so they are atomic |
| Redis index and query | The Redis query engine through `NRedisStack` (`FT.CREATE` on the key prefix, `FT.SEARCH` with filters, `SORTBY`, `LIMIT`) (unverified: package version and the licence of the Redis server build that has the query engine) | Option b of RM-D07: sorted sets per sortable field and sets per filter value through `StackExchange.Redis` alone |
| Push to open pages | The project's push channel (server-sent events by default), fed by the consumer after a write | One notice per batch of changes, not per record |
| Health | Counts from `outbox_event`, the management API of RabbitMQ for queue lengths (unverified), `PING` to Redis | Shown on the job screen of the pack `jobs` |

## Decision by decision

| Decision | .NET | Write yourself |
|---|---|---|
| RM-D02 | `SaveChangesInterceptor` adds `OutboxEvent` in the same `SaveChanges` | The mapper from entity to read model payload |
| RM-D03 | `RabbitMQ.Client`, publisher confirms, durable queues, persistent messages | Declaring the exchange, queues and dead-letter queues at start-up, idempotently |
| RM-D04 | `BackgroundService` relay with `PeriodicTimer` | Batch read with row locks, `sent_at` after the confirm, the purge of sent rows as a job |
| RM-D05 | Lua script through `ScriptEvaluateAsync` | The script: compare `version`, write the hash or the tombstone |
| RM-D06 | Delay queues or retry headers, dead-letter exchange | The job-screen action that moves dead-lettered events back |
| RM-D07 | `NRedisStack` `FT.*` (unverified) or sorted sets | The index definition and the translation of the list's filters and sort into the query |
| RM-D08 | The current user's scope from the project's permission service | Adding the scope filter in the read service; never from the request |
| RM-D09 | Two jobs of the pack `jobs`: rebuild and reconcile | Dual write during a rebuild, the switch of `active_version`, the compare-and-repair |
| RM-D10 | A read service with two implementations (Redis, database) behind one interface | Choosing the database one when Redis does not answer, with the smaller page |
| RM-D11 | The save's answer holds the saved record | The "last updated" line and the push notice |
| RM-D12 | Queries for the counts | The read model section of the job screen |

## Pitfalls

- Sending to RabbitMQ inside the request after `SaveChanges` instead of through the outbox: a crash between the two loses the event.
- Acknowledging before the Redis write: a crash then loses the change.
- Trusting the order of delivery: retries reorder messages; only the version decides.
- Caching a page result by its filters alone: two users with different scopes get each other's rows.
- Storing whole records in Redis: memory grows with fields the list never shows.
- MassTransit and other wrappers: check the licence of the pinned version before adding one (unverified: recent major versions of some wrappers moved to a commercial licence).
