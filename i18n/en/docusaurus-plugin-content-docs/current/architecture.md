---
sidebar_label: Architecture Design
description: NeoFlow control-plane layering, dependency rules, control-plane and execution-plane boundaries, reliability design, and extension points.
---

# NeoFlow Architecture

**Version**: v1.1  
**Contract baseline**: HelpenX Shared Contracts 0.4.0  
**Execution interface**: HEPX-SC-INT-002

## Use Cases

- Clarify the control-plane / execution-plane boundary: NeoFlow owns lifecycle, DAG progression, scheduling, authorization, reconciliation, and recovery, while agent execution and the sandbox runtime belong to NeoTask.
- Review code against the layering and dependency rules, ensuring `domain` does not depend on the database, HTTP, messaging SDKs, or configuration.
- Locate the implementation of key patterns: Ports & Adapters, transactional Outbox, optimistic concurrency, state-machine gatekeeping, Inbox deduplication, and so on.
- Plan extensions: replacing the state store, adding a transport adapter, adding an entity, adding a scheduled task, or evolving toward multi-instance deployment.

## 1. Scope and Boundaries

NeoFlow is HelpenX's distributed workflow control plane.

- **Responsible for**: workflow lifecycle, DAG progression, global scheduling, execution authorization, state reconciliation, failure recovery, and coordination of manual intervention.
- **Not responsible for**: Agent code execution, sandbox runtime, local Worker management, and large-file transport. These belong to the NeoTask execution plane; NeoFlow only passes through trust levels and sandbox policies, performs scheduling admission, rejects degradation, and audits execution proofs.
- **Communication**: it interacts with NeoTask only through messages defined by Shared Contracts; the current end-to-end path uses Redis Streams for task/event transport and caching, and the transport layer is replaceable through ports. NeoTask 2.0 also provides HTTPS Webhook adapters for a compatible receiver; NeoFlow currently has no Webhook ingress endpoint.

Single control authority: at any moment, a given Node Execution has exactly one recognized Assignment + Lease + FencingToken combination.

## 2. Layering and Dependency Direction

```mermaid
flowchart TB
    subgraph L1["Access Layer"]
        API["api / HTTP routing and probes"]
        TRANSPORT["redisstream transport adapter"]
    end
    subgraph L2["Application Layer"]
        APP["application use case orchestration"]
        PORTS["application/ports port definitions"]
    end
    subgraph L3["Domain Layer"]
        DOMAIN["domain aggregates and state machine"]
    end
    subgraph L4["Infrastructure Layer"]
        MEM["infrastructure/memory test adapter"]
        PG["infrastructure/postgres connection pool and repositories"]
        REDIS["infrastructure/redisstream message transport"]
    end
    subgraph PLATFORM["Shared Platform"]
        CLOCK["platform/clock"]
        IDGEN["platform/idgen"]
        HTTPX["platform/httpx"]
    end
    API --> APP
    TRANSPORT --> APP
    APP --> DOMAIN
    APP --> PORTS
    PG -.implements.-> PORTS
    MEM -.implements.-> PORTS
    REDIS -.implements.-> PORTS
    DOMAIN --> PLATFORM
    APP --> PLATFORM
```

Dependency rules:

| Layer | Allowed dependencies | Forbidden dependencies |
|---|---|---|
| `domain` | Standard library, pure logic such as `platform/statemachine` | Database, HTTP, messaging SDK, configuration |
| `application` | `domain`, `application/ports`, `platform` | Concrete driver implementations |
| `api` | `application`, `platform/httpx` | `infrastructure` internals |
| `infrastructure` | `application/ports`, `domain` | `api` |

`cmd/neoflow` and `internal/app` are the only assembly point, responsible for wiring configuration, adapters, and use cases together.

## 3. Runtime Components

```mermaid
flowchart LR
    CLIENT["Callers"] --> HTTP["net/http Server"]
    HTTP --> MW["Middleware logging recovery"]
    MW --> ROUTER["Routes healthz readyz version workflows runs"]
    ROUTER --> HEALTH["health.Service"]
    ROUTER --> REGISTRY["contracts.Registry"]
    ROUTER --> WFSVC["Workflow / Run use cases"]
    HEALTH --> POOL["pgxpool"]
    HEALTH --> REDIS["Redis"]
    HEALTH --> REGISTRY
    BOOT["app.New assembly"] --> HTTP
    BOOT --> REGISTRY
    BOOT --> POOL
    BOOT --> STREAMS["redisstream consumers<br/>registration heartbeat assignment progress result"]
    BOOT --> SCHED["Scheduler 1s dispatch"]
    BOOT --> EXEC["Execution 1s acceptance timeout scan"]
    BOOT --> PUB["Outbox 1s delivery"]
    WFSVC --> POOL
    STREAMS --> POOL
    STREAMS --> REDIS
    SCHED --> POOL
    SCHED --> REDIS
    EXEC --> POOL
    PUB --> POOL
    PUB --> REDIS
    SIGNAL["SIGINT SIGTERM"] --> BOOT
```

Startup order: load configuration → initialize logging → load the contract Registry → optionally establish the PostgreSQL connection pool → optionally establish the Redis transport and consumers → assemble health checks and background loops (scheduling, acceptance timeout scanning, Outbox delivery) → start HTTP → wait for signals → stop consumption and background loops and shut down gracefully within a time limit.

Contract loading failures and invalid configuration are fatal startup errors; an unavailable database or Redis only affects `/readyz` and does not block process startup. Enabling the Redis transport requires a configured database, because registration state and Inbox deduplication are authoritative in PostgreSQL.

## 4. Key Patterns

| Pattern | Implementation location | Problem solved |
|---|---|---|
| Ports & Adapters | `application/ports`, `infrastructure/*` | Storage and messaging implementations are replaceable; zero leakage into the domain |
| Aggregate + State Machine | `domain/workflow`, `domain/statemachine` | Illegal state transitions cannot be persisted |
| Unit of Work | `ports.Store.WithinTx` | Multiple repository operations in one use case share a transaction |
| Transactional Outbox | `ports.Outbox`, events written within use cases | State and events share a transaction, avoiding lost dual writes |
| Conservative concurrency control | `expectedRevision` in `WorkflowRepository.Update` | Concurrent updates fail with `ErrRevisionConflict` |
| Constructor injection | `app.New`, `workflowapp.NewService` | Explicit dependencies; replaceable in tests |
| Clock injection | `platform/clock` | Deterministic tests; business code must not call `time.Now` directly |
| ID injection | `platform/idgen` UUIDv7 | Testable, and improves B-tree index locality |
| Layered configuration | `internal/config` | Defaults < YAML < environment variables, strictly validated |
| Middleware chain | `platform/httpx` | Logging, recovery, and error output decoupled from business logic |
| Generic state machine | `domain/statemachine.Machine[S]` | Multiple entity types reuse the same transition validation |
| Transport port | `ports.Transport` + `redisstream` | Transport technology is replaceable; the application is not bound to an SDK |
| Inbox deduplication | `messaging.WithInbox` | Idempotent by message ID under at-least-once delivery |

## 5. Reliability Principles

1. **Authoritative state lives in PostgreSQL**: the in-memory adapter is only a test double and is not part of production assembly.
2. **State and events share a transaction**: a use case updates the aggregate and writes the outbox in the same transaction, and delivery can only happen after commit.
3. **Optimistic concurrency**: each aggregate update carries the expected revision; a conflict fails and is retried or returned by the caller.
4. **State machine gatekeeping**: all state transitions are validated by `domain/statemachine` before persistence.
5. **Failure detection is separated from recovery**: heartbeat timeout is only a signal; recovery must go through reconciliation and Lease/Fencing validation before any decision is made (Phase 9).
6. **Idempotency first**: external messages are written to the Inbox by `message_id`, then registrations are made idempotent by `registration_id` and heartbeats by `sequence` at the business level.

## 6. Current Implementation and Plans

Implemented and tested:

- Configuration, logging, lifecycle, HTTP probes, contract validation, and the PostgreSQL connection pool.
- Workflow, Run, Node Execution, Assignment, Lease, Recovery, and Worker instance aggregates, state machines, application services, ports, and in-memory and PostgreSQL adapters.
- PostgreSQL transactional Store, embedded migration runner, and Workflow/Definition/Node/Execution/Assignment/Lease/Control/Checkpoint/Recovery/Worker/Outbox/Inbox repositories.
- Workflow Definition API, DAG kernel, run start/query/pause/resume/cancel, progress, and run views.
- NeoTask registration, heartbeat, Inbox deduplication, Redis Streams Transport, Outbox deliverer, and dead-letter replay.
- Scheduler, Assignment, Lease/FencingToken, control channel, execution timeout, Lease renewal and expiry reclamation.
- Checkpoint lifecycle, Recovery records and ReplaySafety decisions, manual recovery `REQUEUE`/`ABORT` closure, heartbeat and execution state inventory reconciliation.
- Sandbox policy passthrough, scheduling admission, execution proof validation, and audit logs; the sandbox execution runtime is provided by a companion component or later version, and `sandbox_policy` currently fails closed.

v0.3.0 released (current patch 0.3.1), delivered scope:

- Node priority, timeout, basic retry, capacity matching, and re-matching on Assignment acceptance timeout.
- Cancel/pause/resume control closure, no timeout accounting while paused, and fail-closed control failure.
- Outbox retry/backoff/dead letters and delivery metrics, instance heartbeat expiry marking, and health-state hysteresis.
- Real cross-plane acceptance: NeoTask 2.0 `neotask[flow]` five integration cases, six-node two-process DAG cross-repo CI, and six-scenario cross-plane fault matrix passed.

Subsequent versions follow the roadmap:

- v0.4: run input/output, result persistence, run event history, persistent timers, Incident/DLQ replay, and Worker/task version compatibility.
- v0.5 ~ v0.9: complex DAG, human intervention, tracing, multi-tenant quotas, authentication, and HA.
- The sandbox execution runtime advances as a companion component or a later version.

## 7. Extension Points

| Requirement | Extension approach |
|---|---|
| Replacing the state store | Add an `infrastructure/postgres` repository implementing `ports.WorkflowRepository` |
| Adding a transport | Add a `transport` adapter that calls application services without modifying the domain |
| Adding an entity | Define the aggregate and transition table in `domain/<entity>`, reusing the generic state machine |
| Adding a scheduled task | Assemble in `app` and access ports through application services; background tasks require explicit ownership |
| Multi-instance deployment | Add ownership/election to scheduling and background tasks; Outbox delivery contends via row locks |

The prerequisite for a new package is an existing real responsibility and tests; do not pre-create empty packages for directory completeness.

## Notes and Recommendations

- Contract loading failures and invalid configuration are fatal startup errors; an unavailable database or Redis only affects `/readyz` and does not block process startup.
- Enabling the Redis transport requires a database, because registration state and Inbox deduplication are authoritative in PostgreSQL.
- Authoritative state lives in PostgreSQL; the in-memory adapter is only a test double and is not part of production assembly.
- `cmd/neoflow` and `internal/app` are the only assembly point; do not scatter wiring logic across the domain or API layers.
- Business code must not call `time.Now` directly—use the injected clock; a new package should already have a real responsibility and tests.
