---
sidebar_label: Operations Manual
description: NeoFlow probes, metrics, logs, background loops, fault handling, dead letter replay, and shutdown procedures.
---

# Operations Manual

**Version**: v1.2
**Applies to**: v0.3 single control plane deployment. Basic Prometheus metrics are available; distributed tracing and auditing are not yet implemented.

## Use Cases

- Understand probe, metric, log, and background-loop semantics to establish a daily monitoring baseline.
- Quickly locate problems using the startup-failure and runtime-fault tables.
- Perform manual dead-letter replay, graceful shutdown, configuration changes, and upgrade/rollback.

## 1. Probe Semantics

| Probe | Endpoint | Criterion | Failure action |
|---|---|---|---|
| Liveness | `GET /healthz` | 200 as long as the process can respond | Consecutive failures cause the orchestrator to restart the container |
| Readiness | `GET /readyz` | 200 only when all checks pass, otherwise 503 | Removed from the load balancer; no restart |

Readiness checks:

- `contracts`: the number of registered Schemas is greater than 0.

## 2. Metrics

`GET /metrics` outputs in-process cumulative metrics in Prometheus text format:

| Metric | Meaning |
|---|---|
| `neoflow_outbox_publish_attempts_total` | Number of times Outbox messages were handed to the transport layer; failures included |
| `neoflow_outbox_publish_succeeded_total` | Number of messages successfully marked as published |
| `neoflow_outbox_publish_retries_total` | Number of messages retried with write backoff |
| `neoflow_outbox_publish_dead_lettered_total` | Number of messages that reached the maximum attempts and entered dead letter |

Metrics reset to zero after a process restart; in multi-replica deployments, scrape per instance and aggregate. If retries and dead letters keep growing, investigate with the `worker reconciled after heartbeat expiry` and `publish outbox message` logs and `outbox list`.
- `database`: connection pool Ping; present only when a DSN is configured.
- `redis`: Redis Ping; present only when `NEOFLOW_REDIS_URL` is configured.

Unavailable dependencies should not cause the process to exit; readiness failure only means traffic is temporarily not accepted. When Redis is unreachable, registration/heartbeat messages accumulate in the Stream and are pulled by consumers after recovery.

## 3. Logs

Output is JSON on stdout with fixed fields:

| Field | Description |
|---|---|
| `time` | Timestamp |
| `level` | Log level |
| `msg` | Message |
| `service` | Fixed to `neoflow` |
| `env` | Runtime environment label |

Request logs add `method`, `path`, `status`, `duration_ms`; panic logs add `panic`, `stack`.

Common queries:

```bash
# 5xx requests
docker logs neoflow 2>&1 | jq 'select(.status >= 500)'
# panic
docker logs neoflow 2>&1 | jq 'select(.msg == "panic recovered")'
# slow requests
docker logs neoflow 2>&1 | jq 'select(.duration_ms > 1000)'
```

Logs do not record request bodies, DSNs, or credentials. New logs must never contain secret material.

## 4. Startup Failure Troubleshooting

| Symptom | Possible cause | Action |
|---|---|---|
| Process exits immediately with a configuration error in the logs | Unknown YAML field, invalid duration, invalid log level, out-of-range connection count | Fix according to `configs/config.example.yaml` |
| Process exits immediately with a contract error in the logs | Explicit `NEOFLOW_CONTRACTS_DIR` does not exist, contains no `*.schema.json`, or Schema compilation fails; or a source build without an embedded bundle fails to fetch or verify contracts from the site | Unset `NEOFLOW_CONTRACTS_DIR` to fall back to the embedded bundle; check `NEOFLOW_CONTRACTS_BASE_URL`/`VERSION` and network access, or pre-generate the embedded bundle / external directory; verify the external directory layout and contract version |
| Process starts but `/readyz` returns 503 | Database or Redis unreachable, or contract check failed | Inspect `checks[].error` |
| Logs contain `redis transport requires a database dsn` | `NEOFLOW_REDIS_URL` is configured but the DSN is missing | Add `NEOFLOW_DB_DSN` or remove the Redis configuration |
| 404 with a JSON error body | Path or method mismatch | Use `GET` with registered paths |

Startup failure follows a fail-fast design with no degraded retries.

## 5. Runtime Faults

| Scenario | Observation | Handling |
|---|---|---|
| Database temporarily unavailable | `/readyz` 503, the `database` check reports an error; the process stays alive | Readiness recovers automatically once the database recovers |
| Redis temporarily unavailable | `/readyz` 503, the `redis` check reports an error; the consumption loop reconnects with backoff | Consumption resumes automatically after Redis recovers; no restart needed |
| Consumption backlog | Stream length grows and Pending entries increase | Scale out consumers or increase `delivery_batch`; first confirm there are no slow queries in the downstream database |
| Scheduler loop failure | Log `scheduler dispatch failed` | Check the database connection and READY node/Worker data; the loop retries every second |
| Assignment expiry scan failure | Log `assignment expiry scan failed` | Check the database connection; scanning resumes automatically after recovery |
| Active Lease expiry scan failure | Log `lease expiry scan failed` | Check the database connection; scanning resumes automatically after recovery |
| Active Lease expiry | Log `lease expired; node requeued` or `lease expired; node exhausted attempts` | Nodes with retry budget return to READY automatically; exhausted nodes fail the run and require the recovery process |
| Heartbeat expiry | Logs `workers marked unavailable after heartbeat expiry` and `worker reconciled after heartbeat expiry` | Accepted authorizations are requeued automatically or escalated to manual handling per ReplaySafety; check the `manual`/`failed` counts and recovery records |
| Execution inventory reconciliation | Log `execution inventory reconciled` | Check the `missing`/`terminal`/`mismatched`/`requeued`/`manual` counts; terminal and generation conflicts require manual review of pending results |
| Outbox publish failure | Log `publish outbox message`; the message enters backoff or has `dead_lettered_at` | Check Redis and the target topic; after fixing, retries happen automatically per `next_attempt_at`; dead letters require manual replay |
| Node not ready for a long time | The node stays in `PENDING`/`READY` without progress | Check capability matching, Worker heartbeat and capacity, and whether `available_at` has been reached |
| Execution proof validation failure | The run enters `FAILED` with `rejection_code` `SANDBOX_ATTESTATION_INVALID` | Check the Worker sandbox configuration and policy digest; degraded retries are forbidden |
| Messages repeatedly fail and enter dead letter | Records appear in the `dlq` Stream with `failure_reason` | Fix the Handler or the data after reviewing the cause, then replay manually |
| Contract directory unmounted | Already loaded into memory at startup; runtime is unaffected | Ensure the mount exists on redeployment |
| Persistent 5xx | Log `internal_error` or a panic stack | Preserve logs and the version number, then roll back or fix |
| Slow shutdown | In-flight requests exceed `NEOFLOW_SHUTDOWN_TIMEOUT` | Increase the termination grace period or the shutdown timeout |

The Redis key layout is `{prefix}:{environment}:{topic}`, and dead letters are at `{prefix}:{environment}:dlq`. Common troubleshooting commands:

```bash
# backlog length per topic
redis-cli XLEN neoflow:production:in:runtime.register
redis-cli XLEN neoflow:production:in:runtime.heartbeat
redis-cli XLEN neoflow:production:in:execution.assignment
redis-cli XLEN neoflow:production:in:execution.progress
redis-cli XLEN neoflow:production:in:execution.result
# consumer group Pending overview
redis-cli XPENDING neoflow:production:in:runtime.heartbeat neoflow
# dead letter contents
redis-cli XRANGE neoflow:production:dlq - + COUNT 20
```

Control-plane background loops all run at 1-second intervals: scheduler dispatch, assignment acceptance timeout scan, active Lease expiry scan, and Outbox dispatch. Loop failures only log a warning and retry on the next round without exiting the process. Individual Outbox failures use exponential backoff and enter dead letter after the limit without blocking other messages in the same batch.

### Manual Replay of Outbox Dead Letters

First list the dead letters and confirm the failure reason and target topic:

```bash
go run ./cmd/neoflow outbox list --limit 50
```

After fixing Redis, the topic, or the message data, replay by message ID or replay in batches chronologically:

```bash
go run ./cmd/neoflow outbox replay --ids <id-1>,<id-2>
go run ./cmd/neoflow outbox replay --all --limit 100
```

Replay resets `attempts` to zero, sets `next_attempt_at` to the current time, and clears `last_error` / `dead_lettered_at`; the Outbox dispatch loop then redelivers with normal backoff. Replay only affects messages that are unpublished and still dead-lettered, and repeated execution returns 0. The command requires a database DSN and does not modify published messages.

:::warning Authoritative state lives in PostgreSQL
Redis only handles transport and caching; the authoritative state is always PostgreSQL. Do not derive execution authorization or task state from Redis data.
:::

## 6. Graceful Shutdown

After SIGTERM is sent:

1. Cancel the run context and stop the consumption loop, scheduling loop, acceptance timeout scan, active Lease expiry scan, and Outbox dispatch; in-flight messages finish processing before the loops exit, and messages not yet XACKed remain Pending to be reclaimed by consumers after restart.
2. HTTP stops accepting new connections.
3. Wait for in-flight requests within `NEOFLOW_SHUTDOWN_TIMEOUT`.
4. Close the Redis client.
5. Close the database connection pool.
6. The process exits.

The orchestrator's termination grace period must be longer than the shutdown timeout; for example, set a 30s grace period for a 10s shutdown timeout. If transactions are still uncommitted during shutdown, messages are not marked as processed, and they are redelivered after restart and deduplicated by Inbox.

## 7. Configuration Changes

- After changing environment variables or YAML, the process must be restarted; hot reload is not supported.
- Changing the contents of the contract directory also requires a restart; the Registry loads once at startup.
- Before production changes, verify the `contract_schemas` count of `/readyz` and `/version` in staging.

## 8. Upgrade and Rollback

1. Build a versioned image and verify the `/version` output.
2. For single-instance deployments, replace the container directly; database migrations must run backward-compatible migrations first, then roll the application.
3. Roll back with the previous image version; if irreversible migrations have been applied, follow the migration contingency plan.

## 9. Current Observability Gaps

- Limited metric coverage: only Outbox publish counters; request volume, readiness failures, and scheduling/recovery/consumer group backlog metrics are missing.
- No distributed tracing: cross NeoFlow / NeoTask traces cannot be correlated.
- No audit log: state change auditing depends on the future `audit_logs`.

:::note Stage note
The above will land in Phase 16. Until then, troubleshooting relies primarily on structured logs, probes, and basic metrics.
:::

## Notes and Recommendations

- An unavailable dependency must not cause the process to exit; a readiness failure only means traffic is temporarily not accepted. Startup failures follow a fail-fast design with no degraded retries.
- Redis only handles transport and caching; authoritative state always lives in PostgreSQL, so do not derive execution authorization or task state from Redis data.
- Logs never record request bodies, DSNs, or credentials; new logs must not contain secret material.
- The orchestrator's termination grace period must be longer than `NEOFLOW_SHUTDOWN_TIMEOUT`.
- Control-plane background loops run at 1-second intervals; a loop failure only logs a warning and retries on the next round without exiting the process.
