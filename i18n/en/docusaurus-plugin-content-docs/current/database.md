---
sidebar_label: Database Design
description: PostgreSQL authoritative state, table schemas, Outbox/Inbox, concurrency control, migrations, and future data models.
---

# Database Design

**Version**: v1.1
**Database**: PostgreSQL  
**Current status**: Migrations `0001`–`0015` have landed, covering definitions, runs, node executions (including start time), authorizations/leases, Worker registration, Outbox/Inbox, sandbox fields, priority, progress, Outbox retry/dead letter, control requests (including apply deadline), checkpoint references, recovery records (including ReplaySafety), and lease renewal records. Tables for human interaction, audit, and the v0.4 run inputs/results, event history, timers, Incident, and policy decisions still await supplementary migrations.

## Use Cases

- Establish the authoritative state source: PostgreSQL is the single authority for core state, while Redis only carries transport, caching, and rebuildable data.
- Understand the landed table schemas, Outbox/Inbox, concurrency control, and the migration strategy.
- Consult the supplementary migration plan and table constraints before introducing new data structures or behaviors.

## 1. Authoritative storage principles

- PostgreSQL is the single authoritative source for core state such as Workflow, Execution, Assignment, Lease, and Recovery.
- Redis handles task/event transport, caching, non-authoritative scheduling indexes, rate limiting, and rebuildable data; it must not be the sole basis for execution authorization.
- In-memory adapters (`internal/infrastructure/memory`) are used only for tests and local development and are not part of the production assembly.

## 2. Tables that have landed

Created and evolved by `migrations/0001`–`0014`:

| Table | Purpose | Key constraints and fields |
|---|---|---|
| `workflows` | Workflow definitions and metadata | PK `id`; `tenant_id` index; `revision` optimistic lock |
| `workflow_versions` | Immutable definition versions | Unique `workflow_id, version` |
| `workflow_nodes` | Node definitions | Unique `workflow_version_id, node_id`; includes `execution_trust`, `sandbox_policy`, `priority`, `timeout_ms`, `max_attempts`, `retry_backoff_ms` |
| `node_dependencies` | Node dependency edges | Composite unique; self-loops prohibited |
| `workflow_runs` | Run instances | PK `id`; `workflow_id` foreign key; at most one active run per workflow (partial unique index) |
| `node_executions` | Node run instances | Unique `run_id, node_id`; `revision` optimistic lock; includes trust/sandbox, priority, timeout/retry, `started_at`, `available_at`, and `progress_*` |
| `assignments` | Execution authorizations | Partial unique: at most one PENDING/ACCEPTED authorization per `node_execution_id`; includes `accept_deadline_at`, trust/sandbox |
| `leases` | Leases | FK `assignment_id` (unique); `status, expires_at` index |
| `fencing_counters` | Authorization generations | PK `scope_id`; atomically incremented by the database |
| `worker_instances` | Instance registration and heartbeat | PK `worker_instance_id`; unique `registration_id`; includes `sandbox_support` and active/queued execution counts |
| `outbox_messages` | Transactional Outbox | Partial index on `published_at IS NULL`; `attempts`, `next_attempt_at`, `last_error`, `dead_lettered_at` support retry and dead letter |
| `control_requests` | Control command tracking | `control_id` primary key; indexes on `run_id,status` and `assignment_id`; `apply_deadline_at` supports timeout scans; records ACK/result and revision |
| `execution_checkpoints` | Checkpoint references | `checkpoint_id` primary key; unique `execution_id, sequence`; links authorization, node execution, and run; append-only, never modified |
| `lease_renewals` | Idempotent lease renewal records | `renewal_id` primary key; linked to assignment; stores request/approval expiry, renewal count, and response payload |
| `recovery_records` | Recovery decision audit | `recovery_id` primary key; unique `request_id`, `decision_id`; records reason, decision, status, `replay_safety`, old/new generations, and timestamps |
| `inbox_messages` | Message deduplication | Unique `message_id` |

Supplementary migrations planned:

| Table | Purpose |
|---|---|
| `worker_capabilities` | Fine-grained capability declarations |
| `resource_reports` | Resource reports (can be time-partitioned) |
| `workflow_run_inputs` | Run input parameter snapshots |
| `node_results` | Node results: small JSON + Artifact references with size limits |
| `run_events` | Run event timeline, append-only; for diagnostics, audit, and state rebuild |
| `workflow_timers` | Persistent timers: timeouts, SLAs, delayed retries, and human waits |
| `incidents` | Incidents: poison messages, non-replayable failures, failures awaiting manual handling |
| `worker_versions` | Worker/task type implementation versions and the compatibility matrix |
| `human_interactions` | Human interactions |
| `artifacts` | Artifact references; stores only references and metadata |
| `domain_events` | Domain event records, append-only; for cross-service integration, not the run timeline |
| `audit_logs` | Audit, append-only; v0.9 adds hash chaining/WORM export |
| `policy_decisions` | Traces of policy engine decisions (v0.9) |

`run_events` and `domain_events` serve different responsibilities: the former targets the timeline and rebuild of a single run, the latter targets cross-service integration events; the two semantics must not be mixed in one table.

## 3. Outbox

The application layer has defined the port:

```go
type OutboxMessage struct {
    ID          string
    Type        string
    Topic       string
    SubjectType string
    SubjectID   string
    OccurredAt  time.Time
    Payload     json.RawMessage
}
```

Persistence requirements:

- Written in the same transaction as the business update; must not be dispatched before the transaction commits.
- The dispatcher claims batches with `SELECT ... FOR UPDATE SKIP LOCKED` and writes `published_at` after a successful send.
- At-least-once delivery; consumers must be idempotent.
- A failed delivery is retried with exponential backoff; after the limit is exceeded the message enters the dead letter, and `next_attempt_at` controls the next eligible delivery time.
- A dead-lettered message does not block other messages in the same batch; replay must be an explicit operation and must retain an audit trail.
- In multi-instance deployments, claiming relies on row locks; an in-process queue must not be used as the sole source.
- Retention cleanup policies are required to prevent unbounded growth; cleanup must happen after the audit retention period.

## 4. Concurrency control

| Scenario | Mechanism |
|---|---|
| Aggregate updates | `revision` optimistic lock; conflicts return `ErrRevisionConflict` |
| Unique authorization | Assignment partial unique index + state-conditional update |
| FencingToken | `UPDATE fencing_counters SET value = value + 1 WHERE scope_id = $1 RETURNING value` |
| Outbox delivery | `FOR UPDATE SKIP LOCKED` |
| Heartbeat updates | Sequence numbers discard stale messages monotonically; updates carry the expected `revision` and fail on conflict |

:::warning Single source for FencingToken
FencingToken must come from an atomic database operation; local counters must not be used, and the value must not regress after a process restart.
:::

## 5. Migration strategy

- Migration files execute in version order, forward only, with no rollback; fixes are made by adding new migrations.
- Each migration runs in a single transaction, with DDL and data fixes kept separate.
- Naming: `migrations/0001_init_workflows.up.sql` with the corresponding `.down.sql` (down only for local use).
- Uses `golang-migrate`, with the version pinned in `go.mod`; migration scripts are distributed with the binary via `//go:embed`.
- Run explicitly via the `neoflow migrate` subcommand; the service does not auto-migrate on startup; CI verifies that migrations can be applied repeatedly against a PostgreSQL service.
- Manual table creation is prohibited in production; every schema change requires a new migration.

## 6. Performance and indexes

- Primary keys use UUIDv7 (time-ordered), reducing B-tree page splits and improving range-scan locality.
- High-frequency queries get composite indexes on `tenant_id`, `status`, and `created_at`.
- The READY queue is ordered by `priority DESC, available_at, created_at`; under high load, consider adding a `(state, available_at, priority)` partial index, but do not add it prematurely at the current data volume.
- Large payloads do not go into the main tables; use `result_ref` / Artifact references instead.
- Before launch, validate key queries with `EXPLAIN (ANALYZE, BUFFERS)`; do not add indexes based on guesses.

## 7. Backup and recovery

Lands in Phase 17: periodic full backups + WAL archiving, with recovery drills recorded in `docs/operations.md`. No production backup guarantee is provided at the current stage.

## Notes and Recommendations

- Redis must not be the sole basis for execution authorization; in-memory adapters are for tests and local development only.
- FencingToken must come from an atomic database operation; local counters must not be used and the value must not regress after a restart.
- Outbox messages must share the transaction with the business update; in multi-instance deployments claiming relies on row locks, and an in-process queue must not be the sole source.
- Migrations are forward-only with no rollback; fixes are made by adding new migrations, and manual table creation is prohibited in production.
- Large payloads must not go into the main tables—use `result_ref` / Artifact references; validate key queries with `EXPLAIN (ANALYZE, BUFFERS)` before launch.
- No production backup guarantee is provided at the current stage; periodic backups and WAL archiving land in Phase 17.
