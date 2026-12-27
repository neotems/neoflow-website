---
sidebar_label: Quick Start
description: 'Start the NeoFlow control plane from scratch: environment variables, Compose/local runs, definition validation, API smoke tests, and common failure troubleshooting.'
---

# Quick Start

Goal of this page: start NeoFlow locally, validate a definition, create a run, and confirm that probes and metrics are healthy. The examples assume PostgreSQL and Redis provided by Docker Compose.

## Use Cases

- Start dependencies, run migrations, and bring up the control plane locally from scratch.
- Validate a workflow definition and complete a create/start run API smoke test.
- Troubleshoot first-startup and readiness issues using the common failure table.

## 1. Prerequisites

| Dependency | Version/Notes |
|---|---|
| Go | 1.26+ |
| Docker | Docker Compose runnable; can be skipped when using a local database only |
| PostgreSQL | 15+, schema migration required |
| Redis | 7+, with Streams enabled |
| Shared Contracts | [`v0.4.0`](https://contracts.helpenx.com/): packaged artifacts fetch and embed it at build time (NeoFlow profile, 92 Schemas); source runs fetch and cache it when no bundle is embedded; set `NEOFLOW_CONTRACTS_DIR` to override with an external directory |

## 2. Start Dependencies

Pull the prebuilt image from either Docker Hub or GHCR:

```bash
docker pull neotems/neoflow:latest
# or
docker pull ghcr.io/neopen/neoflow:latest
```

Run from the repository root:

```bash
docker compose up -d postgres redis
```

The default ports are `5432` and `6379`; they can be overridden with `POSTGRES_PORT` and `REDIS_PORT`. Continue once the containers are healthy.

You can also start the full stack (including migrations and the control plane):

```bash
docker compose up -d
```

Images and release binaries embed the contracts; no contract repository checkout or external directory mount is required. Source `go run` fetches and caches the pinned contracts from the versioned site on first start when no bundle is embedded.

## 3. Configure Environment Variables

A database DSN is the minimum required for local runs:

```bash
export NEOFLOW_DB_DSN='postgres://neoflow:neoflow@localhost:5432/neoflow?sslmode=disable'
export NEOFLOW_REDIS_URL='redis://localhost:6379/0'
```

Common variables:

| Variable | Default | Purpose |
|---|---|---|
| `NEOFLOW_HTTP_ADDR` | `:8080` | HTTP listen address |
| `NEOFLOW_ENV` | `development` | Logging and runtime environment identifier |
| `NEOFLOW_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |
| `NEOFLOW_CONTRACTS_DIR` | empty | Optional external contract directory; overrides the embedded and fetched bundle |
| `NEOFLOW_CONTRACTS_PROFILE` | `neoflow` | Contract profile |
| `NEOFLOW_CONTRACTS_BASE_URL` | `https://contracts.helpenx.com` | Versioned contracts site |
| `NEOFLOW_CONTRACTS_VERSION` | `0.4.0` | Pinned contracts version |
| `NEOFLOW_CONTRACTS_CACHE_DIR` | OS user cache | Root for runtime-fetched contracts |
| `NEOFLOW_DB_MAX_CONNS` | `10` | Connection pool limit |
| `NEOFLOW_DB_CONNECT_TIMEOUT` | `5s` | Database connection timeout |
| `NEOFLOW_REDIS_PREFIX` | `neoflow` | Redis key prefix |
| `NEOFLOW_REDIS_CONSUMER_GROUP` | `neoflow` | Streams consumer group |
| `NEOFLOW_SHUTDOWN_TIMEOUT` | `10s` | Graceful shutdown timeout |

## 4. Run Migrations

```bash
go run ./cmd/neoflow migrate
```

:::warning Migrations must be run explicitly
Startup does not migrate automatically; migrations cover Workflow, runs, nodes, assignments/leases, Worker, Outbox/Inbox, control requests, checkpoints, and recovery records.
:::

## 5. Start the Control Plane

```bash
go run ./cmd/neoflow
```

After seeing `neoflow started`, check:

```bash
curl -s http://localhost:8080/healthz
curl -s http://localhost:8080/readyz
curl -s http://localhost:8080/version
curl -s http://localhost:8080/metrics | head
```

| Endpoint | Expected |
|---|---|
| `/healthz` | `200`, `{"status":"ok"}` |
| `/readyz` | `200`; `contracts`, `database`, and `redis` all pass |
| `/version` | Version, commit, build time, and `contract_schemas` |
| `/metrics` | Prometheus text; Outbox attempt/success/retry/dead-letter counters |

## 6. Validate a Workflow Definition

```bash
go run ./cmd/neoflow validate workflow.yaml
```

A valid definition returns a JSON report; an invalid definition returns `issues` with stable `code` values and exits with a non-zero code, making it suitable as a CI gate. Minimal example:

```yaml
apiVersion: neoflow.io/v1alpha1
kind: Workflow
metadata:
  name: demo
  version: 1
spec:
  nodes:
    - id: a
      taskType: noop
  edges:
    - from: START
      to: a
    - from: a
      to: END
```

## 7. Create and Start a Run

Create a Workflow:

```bash
curl -s -X POST http://localhost:8080/v1/workflows \
  -H 'X-NeoFlow-Tenant-ID: tenant-1' \
  -H 'Content-Type: application/json' \
  -d '{"definition_format":"yaml","definition_document":"apiVersion: neoflow.io/v1alpha1\nkind: Workflow\nmetadata:\n  name: demo\n  version: 1\nspec:\n  nodes:\n    - id: a\n      taskType: noop\n  edges:\n    - from: START\n      to: a\n    - from: a\n      to: END\n"}'
```

Record the `workflow_id` from the response, then start a run:

```bash
curl -s -X POST http://localhost:8080/v1/workflows/<workflow_id>/runs \
  -H 'X-NeoFlow-Tenant-ID: tenant-1'
```

:::note Nothing is dispatched without a Worker
The entry node in the run view starts as `READY`. When no Worker is registered the scheduler does not dispatch, which is expected behavior; `execution.assign` is only produced after NeoTask 2.0 `neotask[flow]` or a contract-compatible Worker registers. See [HTTP API](api.md) for the run lifecycle and state fields.
:::

## 8. Optional: Outbox Dead Letters

```bash
go run ./cmd/neoflow outbox list --limit 20
go run ./cmd/neoflow outbox replay --ids <id-1>,<id-2>
```

Replay resets the attempt count and makes the message immediately due; repeated execution returns 0; it only affects unpublished dead-letter messages.

## 9. Common Failures

| Symptom | Cause | Resolution |
|---|---|---|
| Startup reports `database dsn is required` | DSN not set, or no `database.dsn` in the configuration file | Set `NEOFLOW_DB_DSN` |
| `/readyz` returns 503, `database` fails | PostgreSQL unreachable or not migrated | Check the container and run `migrate` |
| `/readyz` returns 503, `redis` fails | Redis unreachable | Check `NEOFLOW_REDIS_URL` and the port |
| Startup reports `redis transport requires a database dsn` | Redis is configured but the DSN is missing | Add the DSN or remove the Redis configuration |
| Creating a definition returns 422 | Invalid YAML, edges referencing unknown nodes, illegal definition version | Run `validate` first and inspect `code` |
| Starting a run returns 409 | An active run already exists, or the state does not allow it | Query the current run, cancel if necessary, then retry |
| Node stays `READY` | No matching Worker, capacity full, heartbeat expired, or sandbox capabilities unmet | Check Worker registration, heartbeats, and advertised capabilities |

## Notes and Recommendations

- Startup does not migrate automatically; you must run `migrate` first.
- Configuring Redis without a DSN fails startup with `redis transport requires a database dsn`.
- When no Worker is registered, the scheduler not dispatching is expected behavior; `execution.assign` is only produced after NeoTask 2.0 `neotask[flow]` or a contract-compatible Worker registers.
- On a `422` when creating a definition, run `validate` and inspect the stable `code`; a `409` on starting a run means an active run already exists or the state does not allow it.

For more runtime failures and background loops, see the [Operations Guide](operations.md).
