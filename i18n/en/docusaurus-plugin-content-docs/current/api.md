---
sidebar_label: HTTP API
description: 'NeoFlow HTTP API: probes, metrics, Workflow Definition, run lifecycle, error codes, and middleware behavior.'
---

# HTTP API

**Version**: v1.3
**Status**: Operational probes, the Workflow Definition API, the Workflow Run lifecycle (start, query, pause, resume, cancel, history), and recovery record query/manual closure are implemented; the Execution / Human Interaction APIs are pending. v0.4 plans to add run inputs/outputs, a run event timeline, and Incident- and timer-related endpoints.

## Use Cases

- Use the `/healthz` and `/readyz` probes to integrate liveness and readiness checks into the orchestrator, driving load balancer draining and restart policies.
- Create, query, and publish Workflow definition versions, and start, query, cancel, pause, or resume a run.
- Use the validation endpoint in CI or before a release as a side-effect-free gate for definition documents.
- Scrape `/metrics` for Outbox delivery metrics and observe retry and dead-letter trends.

## 1. General Conventions

- Only JSON responses are supported, with `Content-Type: application/json; charset=utf-8`.
- Routing uses Go 1.22+ method patterns; unregistered paths or methods return 404.
- All time fields are UTC, RFC 3339.
- The error response structure is fixed:

```json
{
  "error": {
    "code": "not_found",
    "message": "resource not found"
  }
}
```

- Unknown path example: `GET /unknown` → `404`, code `not_found`.
- Responses are serialized before being written out, so a serialization failure never produces a truncated JSON body.
- The create, query, and publish endpoints require `NEOFLOW_DB_DSN` to be configured; when it is not, they return `503` with code `storage_unavailable`. Validation endpoints do not depend on storage and remain usable without a database.
- Tenant identity is read from the `X-NeoFlow-Tenant-ID` request header, injected by an upstream gateway that has completed authentication. Request bodies never carry the tenant, and client-forgeable tenant fields are not accepted. Deployments must strip any client-supplied header of the same name and must not expose NeoFlow directly to untrusted clients.
- Validation endpoints perform pure computation only and never read or write tenant data, so they do not require a tenant header.

## 2. Implemented Endpoints

### GET /healthz

Liveness probe. Returns 200 as long as the process can respond; external dependencies are not checked.

```json
{"status":"ok"}
```

### GET /readyz

Readiness probe. Aggregates all `health.Checker`s, each with its own timeout; any failure returns 503.

```json
{
  "status": "ok",
  "checks": [
    {"name": "contracts", "status": "ok"},
    {"name": "database", "status": "ok"},
    {"name": "redis", "status": "ok"}
  ]
}
```

| Check name | Source | Description |
|---|---|---|
| `contracts` | `contracts.RegistryChecker` | Number of loaded Schemas is greater than 0 |
| `database` | `postgres.PoolChecker` | Connection pool Ping; not registered when DSN is unconfigured |
| `redis` | `redisstream.Checker` | Redis Ping; not registered when transport is disabled |

Failure example (503):

```json
{
  "status": "failed",
  "checks": [
    {"name": "contracts", "status": "ok"},
    {"name": "database", "status": "failed", "error": "database unavailable"}
  ]
}
```

### GET /version

Build information and the contract load count.

```json
{
  "version": "dev",
  "commit": "unknown",
  "build_date": "unknown",
  "contract_schemas": 92
}
```

`version`, `commit`, and `build_date` are injected at build time via `-ldflags`; a local `go run` produces placeholder values.

### GET /metrics

Exposes in-process metrics in Prometheus text format; currently covers Outbox delivery:

```
# HELP neoflow_outbox_publish_attempts_total Total Outbox messages handed to the transport.
# TYPE neoflow_outbox_publish_attempts_total counter
neoflow_outbox_publish_attempts_total 42
# TYPE neoflow_outbox_publish_succeeded_total counter
neoflow_outbox_publish_succeeded_total 39
# TYPE neoflow_outbox_publish_retries_total counter
neoflow_outbox_publish_retries_total 2
# TYPE neoflow_outbox_publish_dead_lettered_total counter
neoflow_outbox_publish_dead_lettered_total 1
```

- `attempts`: Counts each call that hands a message to the transport, including failures.
- `succeeded`: Number of messages successfully marked as published.
- `retries`: Number of messages whose backoff retry was written successfully.
- `dead_lettered`: Number of messages that reached the maximum attempt count and moved to the dead letter.

Metrics are cumulative in-process values that reset to zero when the process restarts; in multi-replica deployments Prometheus aggregates them per instance.

### Workflow Definition API

Request and response structures follow the Shared Contracts `workflow` domain (0.4.0). Definition documents are passed as YAML text, and their internal structure is governed by the NeoFlow definition document specification.

| Method | Path | Purpose | Request Schema | Success response |
|---|---|---|---|---|
| `POST` | `/v1/workflows` | Create a Workflow and its first definition version | `workflow-definition-create-request` | `201` + `workflow-definition-summary`, with `Location` pointing to the new resource |
| `GET` | `/v1/workflows/{workflow_id}` | Query the current summary and definition projection | — | `200` + `workflow-definition-view` |
| `POST` | `/v1/workflows/{workflow_id}/definition-versions` | Publish a higher definition version | `workflow-definition-publish-request` | `200` + `workflow-definition-summary` |
| `POST` | `/v1/workflow-definition-validations` | Validate a definition document without side effects | `workflow-definition-validation-request` | `200` + `workflow-definition-validation-response` |

Create example:

```bash
curl -X POST http://localhost:8080/v1/workflows \
  -H 'X-NeoFlow-Tenant-ID: tenant-1' \
  -H 'Content-Type: application/json' \
  -d '{"definition_format":"yaml","definition_document":"apiVersion: neoflow.io/v1alpha1\nkind: Workflow\nmetadata:\n  name: demo\n  version: 1\nspec:\n  nodes:\n    - id: a\n      taskType: noop\n  edges:\n    - from: START\n      to: a\n    - from: a\n      to: END\n"}'
```

Validation always returns `200`; pass or fail is expressed through `valid` and the stable `issues`:

```json
{
  "valid": false,
  "node_count": 0,
  "edge_count": 0,
  "issues": [
    {"code": "api_version_unsupported", "message": "apiVersion \"\" is not supported, want \"neoflow.io/v1alpha1\""}
  ]
}
```

The `workflow_id` in a publish request body must match the path, otherwise a `400` with code `workflow_id_mismatch` is returned. When the definition is invalid on create or publish, `422` is returned, and the response code uses a stable definition validation code (such as `yaml_invalid` or `edge_endpoint_unknown`).

| Status code | code | Scenario |
|---|---|---|
| `400` | `invalid_request` | Invalid request body, unknown field, format other than `yaml`, or empty document |
| `401` | `unauthenticated` | Missing gateway tenant header |
| `404` | `not_found` | Workflow does not exist or does not belong to the current tenant |
| `409` | `conflict` / `version_conflict` / `invalid_state` | Concurrency conflict, version not incremented, or current state disallows publishing |
| `413` | `payload_too_large` | Request body or definition document exceeds the limit |
| `422` | Definition validation code / `definition_name_mismatch` | Invalid definition, or published name inconsistent with the existing workflow |
| `503` | `storage_unavailable` | Database not configured |

### Workflow Run API

Run endpoints require the tenant header and a database. Starting a run freezes the current definition version and initializes node execution states: entry nodes become `READY`, and the rest become `PENDING`.

| Method | Path | Purpose | Success response |
|---|---|---|---|
| `POST` | `/v1/workflows/{workflow_id}/runs` | Start a run; if an active run already exists, idempotently return that run | `201` + run view, with `Location` pointing to the run |
| `GET` | `/v1/workflows/{workflow_id}/runs` | Query recent runs; `limit` defaults to 20 and is capped at 100 | `200` + `{"runs":[...]}` |
| `GET` | `/v1/workflows/{workflow_id}/runs/{run_id}` | Query a run and its node execution states | `200` + run view |
| `POST` | `/v1/workflows/{workflow_id}/runs/{run_id}/cancel` | Cancel a run; repeated cancels are idempotent | `200` + run view |
| `POST` | `/v1/workflows/{workflow_id}/runs/{run_id}/pause` | Request a pause; enters PAUSING when there is an active assignment, and PAUSED after confirmation | `200` + run view |
| `POST` | `/v1/workflows/{workflow_id}/runs/{run_id}/resume` | Resume a PAUSED run and issue RESUME | `200` + run view |
| `GET` | `/v1/workflows/{workflow_id}/runs/{run_id}/recoveries` | List recovery audit records for the run | `200` + `{"recoveries":[...]}` |
| `GET` | `/v1/workflows/{workflow_id}/runs/{run_id}/recoveries/{recovery_id}` | Get one recovery audit record | `200` + recovery record |
| `POST` | `/v1/workflows/{workflow_id}/runs/{run_id}/recoveries/{recovery_id}/resolve` | Close an open `MANUAL` recovery with `REQUEUE` or `ABORT` | `200` + `{"applied":true,"recovery":{...}}` |

Run view fields:

```json
{
  "run": {
    "run_id": "01a23c2e-5694-72bc-a4a7-829a9426a1fe",
    "workflow_id": "01a23c2e-555c-730c-9e0c-d5dce97f452b",
    "definition_version": "1",
    "state": "RUNNING",
    "revision": 1,
    "created_at": "2026-12-03T13:53:19Z",
    "started_at": "2026-12-03T13:53:19Z",
    "updated_at": "2026-12-03T13:53:19Z"
  },
  "nodes": [
    {
      "node_execution_id": "01a23c2e-5694-7b0f-9a91-9020d18a228a",
      "node_id": "a",
      "task_type": "noop",
      "state": "READY",
      "attempt": 0,
      "fencing_token": 0,
      "progress_percent": 0,
      "updated_at": "2026-12-03T13:53:19Z"
    }
  ]
}
```

Run states: `RUNNING`, `PAUSING`, `PAUSED`, `CANCELLING`, `CANCELLED`, `SUCCEEDED`, `FAILED`, `TIMED_OUT`. Node states: `PENDING`, `READY`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `TIMED_OUT`. A workflow has at most one active run at a time; an operation not allowed in the current state returns `409` with code `invalid_state`.

Cancel/pause/resume writes a control message for the active assignment (carrying the assignment and the FencingToken); a PAUSE only moves the run to PAUSED after the execution plane ACKs or completes its result. Cancel ACK/result records are stored in control_requests.

### Workflow Recovery API

Recovery record queries and manual closure require the tenant header and a database. Record fields include `decision`, `recovery_status`, `reason`, `message`, `replay_safety`, previous/new `assignment`/`fencing_token`, checkpoint reference, and timestamps.

Manual resolution request body:

```json
{"action": "REQUEUE", "message": "worker recovered"}
```

- `REQUEUE`: only for open `MANUAL` records; revokes the old authorization, dispatches a new Assignment and FencingToken, and records the new generation.
- `ABORT`: fail-closed terminates the run and aborts other open `MANUAL` records in the same run.
- Repeating the same action is idempotent (`applied: false`); conflicts in action, state, checkpoint, or Worker availability return stable `409`/`422` error codes.

The current run start does not accept business input, and the `task_input` dispatched to the execution plane is empty. Node inputs/outputs, result queries, and the run event timeline fall under the v0.4 "execution semantics and run history" scope.

## 3. Middleware Behavior

| Middleware | Behavior |
|---|---|
| `Recover` | Catches panics, logs them, and returns 500 with the unified error structure |
| `LogRequests` | Logs method, path, status, and duration |

## 4. Planned External API

The following groups come from Section 14 of the internal implementation plan. Workflow definition management and the run lifecycle (start, query, cancel, history) are implemented; the remaining operations must also complete fine-grained authorization and auditing when implemented:

- Run Inputs / Outputs: start parameters, input snapshots, node results, and Artifact references (v0.4).
- Run History: run event timeline, state reconstruction, and replay foundations (v0.4).
- Incident / Timer: Incident queries and handling, timers and long waits (v0.4 ~ v0.5).
- Execution: query executions, node executions, progress, and results.
- Human Interaction: todo queries, result submission, and cancellation.
- Operations: instances, health, scheduling, recovery records, and system status.
- OpenAPI 3.1, idempotency keys, cursor pagination, and Webhooks (v0.5 ~ v0.9).

Paths, request bodies, and response fields for unimplemented endpoints must first be aligned with Shared Contracts; this document does not presume paths that are not yet finalized.

## 5. Interface with NeoTask

Message types and fields between NeoFlow ↔ NeoTask follow the contract specification **HEPX-SC-INT-002** (maintained by the authoritative contract source repository). Transport adapters are not implemented inside the `api` package.

## Notes and Recommendations

- The create, query, and publish endpoints require `NEOFLOW_DB_DSN`; without it they return `503` (`storage_unavailable`). Validation endpoints do not depend on storage and remain callable.
- Tenant identity is injected by the upstream gateway via `X-NeoFlow-Tenant-ID`; deployments must strip a client-supplied header of the same name and must not expose NeoFlow directly to untrusted clients.
- The `workflow_id` in a publish request body must match the path, otherwise `400 workflow_id_mismatch` is returned; a workflow has at most one active run at a time, and operations not allowed in the current state return `409 invalid_state`.
- Metrics are in-process cumulative counters that reset on restart; in multi-replica deployments Prometheus aggregates per instance, so do not infer global totals from a single instance.
- The current run start does not accept business input, and the `task_input` dispatched to the execution plane is empty; node inputs/outputs and the run event timeline fall under the v0.4 scope.
