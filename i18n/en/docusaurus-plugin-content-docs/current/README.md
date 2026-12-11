---
id: index
title: NeoFlow Documentation
slug: /
sidebar_label: Documentation Overview
description: 'Official documentation entry for the NeoFlow distributed workflow control plane: capability overview, quick start, architecture, API, deployment, and operations.'
---

# NeoFlow Official Documentation

NeoFlow is HelpenX's distributed workflow control plane, implemented in Go. It is responsible for workflow definition and lifecycle, DAG orchestration, global scheduling, execution authorization (Assignment / Lease / FencingToken), state reconciliation, and failure recovery, and it drives the NeoTask execution plane through Shared Contracts.

If you are trying to answer the following questions, this documentation is the entry point:

- How is a long-running process or an Agent task reliably split, scheduled, retried, and recovered?
- How does the control plane guarantee that a node is not overwritten by stale execution results?
- What messages, contracts, and failure semantics exist between NeoFlow and NeoTask?
- How do you start, validate, deploy, and troubleshoot NeoFlow locally?

:::info Current status
Control-plane capabilities have advanced to v0.3: definition management, scheduling, leases, timeouts, the control channel, checkpoints, recovery decisions, heartbeat reconciliation, execution state inventory reconciliation, Outbox dead letters, and basic metrics are all available. **NeoTask 1.x has not yet integrated the NeoFlow consumer/reporter, so the real execution-plane loop still relies on validation with a contract-compatible Worker stand-in**; run inputs/outputs, event history, and Incident handling are planned for later versions.
:::

## 30-Second Overview

| Question | How NeoFlow does it |
|---|---|
| How are workflows expressed | Strictly validated YAML definitions, immutable once versioned; invalid DAGs are rejected at the entry point |
| Does scheduling only look at the queue | It also considers dependency waves, node priority, Agent capability, Worker capacity, sandbox requirements, and health status |
| How is duplicate execution avoided | Each dispatch creates a new Assignment / Lease / FencingToken; results from older generations are always rejected |
| What happens when execution fails | Reconcile first, then decide per ReplaySafety: `SAFE` re-queues automatically, everything else goes to manual handling or abort |
| How are state and events kept consistent | PostgreSQL authoritative state + transactional Outbox; Redis Streams provides at-least-once delivery |
| Where do cross-service fields come from | Shared Contracts JSON Schema; private extensions are prohibited |

## Capability Overview

| Capability | Status | What you get | Detailed docs |
|---|---|---|---|
| Workflow definition and versions | Delivered | Create, query, publish, side-effect-free validation; definition versions are immutable | [Workflow Definition](workflow-definition.md) |
| DAG orchestration | Delivered | Dependency wave progression, fan-out/fan-in, invalid graph rejection | [Workflow Definition](workflow-definition.md) |
| Scheduling and priority | Delivered | READY queue, node/tenant priority, Worker capacity and capability matching | [Scheduling and Dispatch](scheduling.md) |
| Assignment / Lease / Fencing | Delivered | Atomic dispatch, acceptance deadline, lease renewal, expiry reclamation, stale generation rejection | [Execution Authorization](execution-authorization.md) |
| Execution timeout and retry | Delivered | Node timeout, maximum attempts, backoff re-queue, no timing while paused | [Execution Authorization](execution-authorization.md) |
| Cancel/pause/resume | Delivered | Control commands carry fencing; reject, fail, or fail-closed on timeout | [Execution Authorization](execution-authorization.md) |
| Checkpoints | Delivered | Reference reporting/acknowledgement, generation and monotonic sequence validation, recovery context delivered on re-queue | [Recovery and Reconciliation](recovery.md) |
| Failure recovery | Delivered (control plane) | Heartbeat expiry reconciliation, ReplaySafety evaluation, automatic re-queue/manual/abort | [Recovery and Reconciliation](recovery.md) |
| Sandbox and execution proof | Delivered (control plane) | Trust level, sandbox policy admission, fail-closed for incapable instances, proof validation | [Sandbox and Proof](sandbox.md) |
| Outbox / dead letters / metrics | Delivered | Backoff retry, dead-letter query/replay CLI, `/metrics` delivery counters | [Operations Guide](operations.md) |
| Run inputs/outputs and event history | Planned | v0.4 completes the data foundation and diagnosability | [Roadmap](roadmap.md) |
| Execution state inventory reconciliation | Delivered (control plane) | After instance recovery, report in-flight/unacknowledged terminal states; missing authorizations are re-queued per ReplaySafety; terminal/generation conflicts go to manual handling | [Recovery and Reconciliation](recovery.md) |
| HA and production-grade observability | Planned | Multiple replicas, splitting, scheduling/recovery metrics, and fault injection | [Roadmap](roadmap.md) |

## Quick Start

Bring up PostgreSQL, Redis, and the control plane on your machine in 5 minutes:

```bash
docker compose up -d postgres redis
export NEOFLOW_DB_DSN='postgres://neoflow:neoflow@localhost:5432/neoflow?sslmode=disable'
export NEOFLOW_REDIS_URL='redis://localhost:6379/0'
go run ./cmd/neoflow migrate
go run ./cmd/neoflow
```

Then check `http://localhost:8080/healthz`, `/readyz`, and `/metrics`. For complete local setup, definition validation, API calls, and troubleshooting, see [Quick Start](quickstart.md).

## Reading by Role

| Role | Read first | Then |
|---|---|---|
| New to NeoFlow | [Quick Start](quickstart.md) | [Architecture](architecture.md) → [Capability Overview](#capability-overview) |
| Backend/platform developer | [HTTP API](api.md) | [Domain Model](domain-model.md) → [State Machine](state-machine.md) |
| Integrating the execution plane (NeoTask / Worker) | [Transport and Messaging](transport.md) | [State Machine](state-machine.md) → [Database](database.md) |
| Operations/SRE | [Deployment](deployment.md) | [Operations Guide](operations.md) → [Database](database.md) |
| Evaluating versions and boundaries | [Roadmap](roadmap.md) | [Architecture](architecture.md) → [Database](database.md) |

## Documentation Map

| Document | Content | Audience |
|---|---|---|
| [Quick Start](quickstart.md) | Environment variables, Compose/local startup, definition validation, API smoke test, common failures | All new users |
| [Workflow Definition](workflow-definition.md) | YAML structure, node fields, DAG rules, version freezing, error codes, and complete examples | Orchestration authors |
| [Scheduling and Dispatch](scheduling.md) | READY queue, priority, capability/capacity/sandbox matching, dispatch transactions, retry backoff | Platform and troubleshooting |
| [Execution Authorization](execution-authorization.md) | Assignment/Lease/Fencing states, renewal, expiry, revocation, and control commands | Execution-plane integration |
| [Recovery and Reconciliation](recovery.md) | Heartbeat loss, ReplaySafety, decision matrix, automatic re-queue, and checkpoint recovery | Integration and SRE |
| [Sandbox and Proof](sandbox.md) | Trust levels, sandbox policies, Worker capabilities, admission filtering, and proof validation | Security and integration |
| [Architecture](architecture.md) | Layering, dependency rules, control-plane and execution-plane boundaries, reliability design | Architecture and backend |
| [Domain Model](domain-model.md) | Identifiers, aggregate boundaries, domain events, error semantics | Secondary development |
| [State Machine](state-machine.md) | Workflow / Run / Node / Assignment state transitions and illegal transitions | Integration and troubleshooting |
| [Database](database.md) | Authoritative storage, table structures, Outbox/Inbox, concurrency, and migrations | Backend and operations |
| [HTTP API](api.md) | Probes, Definition API, run lifecycle, error structures, and planned endpoints | API consumers |
| [Transport and Messaging](transport.md) | Transport ports, Redis Streams, consumption semantics, recovery and control messages | Execution-plane integration |
| [Deployment](deployment.md) | Build, images, Compose, GitHub Pages, and releases | Operations |
| [Operations Guide](operations.md) | Probes, metrics, logs, background loops, incident handling, dead-letter replay | SRE |
| [CLI Commands](cli.md) | serve / migrate / validate / outbox parameters and exit codes | Everyone |
| [Configuration Reference](configuration.md) | YAML structure, environment variables, precedence, and validation constraints | Deployment and operations |
| [Roadmap](roadmap.md) | Version goals, delivered capabilities, exit criteria, and future plans | Everyone |

## Contracts and Versions

- Contract baseline: HelpenX Shared Contracts `0.3.0` (the Unreleased `0.3.1` increment is already consumed in the source code).
- NeoFlow ↔ NeoTask execution interface: `HEPX-SC-INT-002`, maintained by the authoritative contract repository.
- All cross-service messages must pass JSON Schema validation; when a field is missing, change the contract first instead of privately extending the channel in code.
- Current version boundaries and exit criteria are governed by the [Roadmap](roadmap.md); do not infer production readiness from the capability table in this document.

## Content Not Published on the Website

The `docs/internal/` directory in the repository holds implementation plans, historical drafts, and deprecated protocols. This content is excluded from the website build so that internal schedules or historical designs are not mistaken for external commitments:

- `internal/development-plan.md`: NF task numbering and phase breakdown.
- `internal/orchestrator-evolution.md`: early draft of the Redis-based state design.
- `internal/communication-protocol.md`: deprecated Redis-specific communication protocol.

The current implementation and version evolution are governed solely by this index, the [Roadmap](roadmap.md), and [Architecture](architecture.md).
