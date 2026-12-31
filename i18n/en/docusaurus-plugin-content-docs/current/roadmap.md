---
sidebar_label: Roadmap
description: NeoFlow version evolution, delivered capabilities, exit criteria, and the plan from v0.3 through v2.0.
---

# NeoFlow Version Evolution Roadmap

**Status**: Current public roadmap
**Document version**: 1.5 (2026-12-31: synced Phase 27 / Phase 28 planning and the `SIGNAL` control-channel task)
**Contract baseline**: HelpenX Shared Contracts 0.4.0
**Execution interface**: HEPX-SC-INT-002
**Related documents**: `docs/development-plan.md` in the NeoFlow repository (internal), [architecture.md](architecture.md), [database.md](database.md), [deployment.md](deployment.md)

## 0. Executive summary

- Version mainline: `0.1 engineering foundation + basic DAG → 0.2 control plane MVP → 0.3 reliable execution → 0.4 execution semantics and run history → 0.5 Alpha → 0.9 Beta → 1.0 GA → 1.x scale-out → 2.0 visualization`. The former v0.2.1 NeoTask execution-plane integration has been merged into v0.3 and is no longer released separately.
- Current implementation status: v0.1 and v0.2 are delivered; v0.3.0 is released, with v0.3.1 as the current patch release (Shared Contracts v0.4.0 embedded). The control plane delivers Lease/Fencing, renewal and expiry reclamation, execution timeouts, the control channel, checkpoint lifecycle, Recovery and manual recovery closure, heartbeat and execution inventory reconciliation, Outbox dead letters, and delivery metrics. NeoTask 2.0's `neotask[flow]` implements the four ports, Redis Streams and HTTPS Webhook adapters, multi-target outbound, and task-level pause/resume, and has passed five real integration cases, a six-node two-process DAG cross-repo CI run, and a six-scenario cross-plane fault matrix; the NeoTask 2.0.0 package awaits release, while NeoTask 1.x remains independently usable.
- **Cross-plane closure has passed real acceptance**: the compatibility matrix and release gate for NeoFlow 0.3.x × NeoTask 2.0.x × Shared Contracts 0.4.0 are delivered. The real execution-plane path uses Redis Streams; NeoTask also provides HTTPS Webhook adapters (NeoFlow currently has no Webhook ingress endpoint).
- **The sandbox execution runtime is deferred**: the control plane delivers trust-level/sandbox-policy pass-through, scheduling admission, fail-closed behavior when no capable instance exists, and execution proof validation; actual isolated execution is provided by a companion component or a later version and does not block the v0.3.0 release.
- **v0.4 is the next key version**: it completes input/output, result persistence, run event history, persistent timers, Incident, and Worker/task version compatibility. Without this layer, complex DAGs, replay, and production diagnostics all lack a data foundation.
- **Digital employee capability alignment and sandbox execution-plane closure are scheduled in Phase 27 / Phase 28 (both planned)**: Phase 27 covers sandbox execution-plane closure (`neotask-sandbox` 1.0, the flow bridge, and Linux cross-plane E2E, v0.4); Phase 28 covers `agent_version`, `on_failure`, run_context, the Blackboard/Session bridge, `evaluation-result`/Evals projection, controlled reflection, the budget contract, and cross-plane E2E (NF-269 ~ NF-277), plus NF-278 for `control-request` `SIGNAL` dispatch/ACK/result routing. Cross-plane tasks require NeoTask 2.x to sync 1.14 core and do not change the delivered v0.3.1 scope.
- Before 1.0, four hard gates must be passed: crash consistency, execution semantic completeness, run diagnosability, and cross-plane consistency (see Section 10.1).
- **Redis serves both task/event transport and caching**; the first and default transport is Redis Streams, Pub/Sub is not used for the task channel, and MQ is not treated as a parallel mainline.
- **PostgreSQL is always the authoritative control plane state**; Redis only serves transport, caching, rate limiting, and rebuildable indexes, and never carries execution authorization; MQ/RPC retain only the Transport port, and implementation is triggered by later requirements.
- The sole orchestration entry point in 1.x is YAML; the 2.0 visual editor reuses the same definition model and does not introduce a second execution semantics.
- **Agents act only as recovery advisors and hold no execution authorization**; automatic recovery is performed by the Recovery Manager under the constraints of rules, Lease, FencingToken, and reconciliation.
- Exactly-once is not promised before 1.0; the uniform design is At-least-once + idempotency key + state machine + reconciliation.

```mermaid
flowchart LR
    V01["v0.1 Engineering foundation + basic DAG<br/>Delivered"] --> V02["v0.2 Control plane MVP<br/>Delivered"]
    V02 --> V03["v0.3 Reliable execution<br/>Released (current 0.3.1)"]
    V03 --> V04["v0.4 Execution semantics and run history"]
    V04 --> V05["v0.5 Alpha"]
    V05 --> V09["v0.9 Beta"]
    V09 --> V10["v1.0 GA"]
    V10 --> V1X["v1.x Scale-out"]
    V10 --> V20["v2.0 Visual orchestration"]
```

## 1. Goals, boundaries and principles

### 1.1 Version goals

| Stage | Goal | Status |
|---|---|---|
| v0.1 | Runnable, migratable, verifiable engineering foundation; basic DAG advancement works (test executor) | Delivered |
| v0.2 | Single control plane, DAG connected to the execution plane, Redis transport/cache control plane MVP | Delivered (control plane) |
| v0.2.1 | NeoTask execution plane integration: real consumer/reporter, two-instance closure, cross-repository integration tests | Merged into v0.3 (delivered by NeoTask 2.0 `neotask[flow]`) |
| v0.3 | Lease/Fencing, restart recovery, safe reassignment, and untrusted execution admission | Released (0.3.0 / current patch 0.3.1; sandbox execution runtime deferred) |
| v0.4 | Execution semantics and run history: input/output, result persistence, event history, timers, Incident, Worker version; Phase 27 sandbox execution-plane closure and Phase 28 `agent_version` constraint | Planned |
| v0.5 | Complex DAG, triggers, human intervention, Artifact references, Agent shadow mode; Phase 28 `on_failure`, run_context, Blackboard/Session bridge, and `SIGNAL` control routing | Planned |
| v0.9 | Multi-instance HA, node health monitoring, fair scheduling, identity and policy, OpenTelemetry, Agent-assisted recovery; Phase 28 budget contract and cost aggregation | Planned |
| v1.0 | Production-ready scheduling control plane: backfill, SLA, multi-tenancy, Redis Streams GA; Phase 28 `evaluation-result`, Evals projection, controlled reflection, and digital employee cross-plane E2E | Planned |
| v1.x | Scale-out scheduling, on-demand adapter expansion, restricted autonomous recovery | Planned |
| v2.0 | Visual drag-and-drop orchestration and run views; Phase 26 embedded React console (NF-253 ~ NF-262) | Planned |

### 1.2 Invariants

1. Workflow, Execution, Node Execution, Assignment, Lease, FencingToken, Recovery, and Human Interaction use PostgreSQL as the authoritative source.
2. Redis must not be the sole basis for execution authorization; after Redis loss, the necessary state must be rebuilt from PostgreSQL or scheduling must be blocked.
3. Cross-service messages must come from Shared Contracts; do not extend fields, states, or event names on your own.
4. The domain layer must not depend on concrete SDKs such as Redis, MQ, HTTP, or gRPC.
5. A heartbeat timeout does not equal task failure; failure detection, reconciliation, and recovery decisions must be separated.
6. Recovery must use a new Assignment, a new Lease, and a new FencingToken; results from the old authorization must not overwrite the new state.
7. Exactly-once is not promised; the At-least-once boundary and idempotency requirements must be stated.
8. No visual orchestration before 2.0; YAML is the sole orchestration entry point.
9. Agents must not bypass the Recovery Manager, state machine, transactions, and audit to modify execution state directly.
10. NeoFlow does not execute model-generated code or commands, nor does it provide a sandbox runtime; the control plane only handles pass-through of trust levels and sandbox policies, scheduling admission, refusal/degradation, and execution proof auditing.
11. Data between nodes must be passed through explicit input/output, parameter mapping, and Artifact references; do not rely on in-process shared memory or implicit global state.
12. Every run must retain an auditable event timeline; state should be reconstructable from snapshots and events, not only the final state.
13. Identity, tenant, policy, and quotas must be enforced server-side; never trust client-reported tenant headers or execution results.
14. NeoTask may interact with the control plane only through Shared Contracts HEPX-SC-INT-002; the NeoTask 1.x local wire protocol must not become the control plane protocol directly.
15. Any version closure must pass on a real NeoTask + PostgreSQL + Redis; a version without a real execution plane can only be called a control plane milestone, not an end-to-end completion.
16. Contract-first: publish the Shared Contracts increment and NeoTask profile before implementing either side; cross-repository version upgrades must have a compatibility matrix and a rollback path.

### 1.3 Versioning and release principles

- Versions advance by **exit criteria**, not tied to fixed calendar dates.
- Every version must be independently buildable, deployable, and rollback-able, and must have reproducible acceptance cases.
- 0.x allows breaking changes, but the migration method must be documented in the CHANGELOG.
- From 1.0 onward, external APIs, Workflow Definition versions, and message contracts provide compatibility guarantees.
- The same NF task may be delivered incrementally across versions; a version is a delivery batch and does not renumber NF tasks.

## 2. Current baseline

### 2.1 Version status matrix

| Capability | Version | Status | Notes |
|---|---|---|---|
| Engineering skeleton, configuration, logging, probes, contract loading | v0.1 | Delivered | — |
| YAML Definition, DAG validation and basic advancement | v0.1 | Delivered | Verified by test executor |
| PostgreSQL migrations and production Repository | v0.2 | Delivered | Includes workflow, definition, node, authorization, Worker, Outbox/Inbox |
| NeoFlow-side registration, heartbeat and Inbox deduplication | v0.2 | Delivered | Schema validation and idempotency; the NeoTask 2.0 side provides inbound/outbound/registry/execution-coordination ports through `neotask[flow]` |
| NeoTask execution plane integration | v0.3 | Implemented (pending release) | NeoTask 2.0 `neotask[flow]` four ports; five real NeoFlow 0.3 integration cases passed; former v0.2.1 merged into v0.3 |
| Redis Streams Transport, Outbox delivery | v0.2 | Delivered | Includes consumer group, ACK, Pending reclaim and dead letter |
| Scheduler, Assignment, Lease/Fencing basic closure | v0.2 | Delivered | Single control plane, single Worker concurrency limit |
| Workflow start, query, cancel and run view | v0.2 | Delivered | Cancel/pause/resume are dispatched through the control channel with ACK/result tracking |
| Node priority, timeout and basic retry | v0.2 | Delivered | Definition declaration, scheduling ordering, failure requeue and backoff |
| Capacity matching | v0.2 | Delivered | Takes the larger of database active authorizations and heartbeat-reported load |
| Assignment acceptance timeout and re-matching | v0.2 | Delivered | Revokes and returns to READY if not acknowledged before the deadline |
| Execution progress reporting | v0.2 | Delivered | Run view shows progress, stage and messages |
| Real two-instance closure and PG/Redis failure validation | v0.3 | Passed | Six-node two-process DAG cross-repo CI, six-scenario cross-plane fault matrix, and full test suite passed |
| Node input/output and result persistence | v0.4 | Not started | Current definitions have no I/O fields, dispatched task input is empty, and results only write back status |
| Run event history and replay foundation | v0.4 | Not started | No append-only run timeline, so replay and single-step diagnostics are impossible |
| Persistent timers, Incident and DLQ replay | v0.4 | Not started | Long waits, poison messages, and manual takeover lack a persistent model |
| Worker/task type version compatibility | v0.4 | Not started | No worker_version/task_type_version compatibility matrix |
| Contract 0.4.0 release (lease renewal, ReplaySafety, unified capability/field naming) | v0.3 | Released | 2026-12-17; NeoFlow 0.3.x and NeoTask 2.0 aligned |
| Sandbox admission, execution proof and audit | v0.3 | Delivered (control plane) | No degraded dispatch when no matching instance exists; sandbox execution runtime deferred to a later version or companion component and fails closed |
| Active Lease expiry reclaim | v0.3 | Delivered | Returns to READY if retry budget remains, terminates the run when exhausted; old results are rejected |
| Execution timeout finalization | v0.3 | Delivered | Migration 0012 records started_at; RUNNING runs are set TIMED_OUT by node timeout or default timeout and the run is terminated |
| Cancel/pause/resume control closure | v0.3 | Delivered | CANCEL/PAUSE/RESUME dispatch, ACK/result tracking; PAUSED after PAUSE confirmation; rejection/failure/timeout fail-closed terminate the run |
| Checkpoint reporting/acknowledgement and lifecycle | v0.3 | Delivered | Validates generation, lease, run generation and monotonic sequence; ACTIVE/SUPERSEDED/EXPIRED lifecycle; requeue dispatch carries the latest ACTIVE checkpoint recovery context |
| Recovery request/record/safe decision and manual closure | v0.3 | Delivered | Terminal executions auto-ABORT; automatic requeue when SAFE and conditions hold; recovery records can be queried and open `MANUAL` records closed with `REQUEUE` or `ABORT` |
| Instance heartbeat expiry marking and inventory reconciliation | v0.3 | Delivered | Expired instances marked UNAVAILABLE; Worker inventory reclaims or requeues missing authorizations; terminal/generation/checkpoint conflicts go to manual handling; NeoTask 2.0 reports inventory |
| Lease renewal | v0.3 | Delivered | Contract request type is `execution.lease.renewal` (released in 0.4.0); renewed idempotently by renewal_id and returns `execution.lease.renew` |
| Outbox retry, backoff and dead letter | v0.3 | Delivered | Migration 0008; a single failure does not block the same batch; dead letter query/replay CLI and delivery metrics delivered |
| Fair scheduling, resource model, quotas and backpressure | v0.9 | Incomplete | Currently only static priority and active authorization counting |
| Identity, policy, OpenTelemetry and OpenAPI/SDK | v0.9 | Incomplete | Currently only trusts tenant headers injected by the gateway |
| Reconciliation and HA closure, Redis cache layer | v0.5 ~ v0.9 | Incomplete | Progressing per roadmap |

### 2.2 Conclusion

- "PostgreSQL migrations, YAML/DAG, registration, scheduling, Assignment, Redis Transport" can no longer be listed as incomplete.
- v0.2 control plane features are in place: priority/capacity matching, Assignment acceptance timeout, node timeout/basic retry, and progress reporting.
- The real execution-plane closure has passed acceptance in v0.3: NeoTask 2.0 `neotask[flow]` completed five real integration cases with NeoFlow 0.3, two real NeoTask processes completed a six-node DAG, and the six-scenario cross-plane fault matrix passed.
- v0.3.0 is released, and the current v0.3.1 patch embeds Shared Contracts v0.4.0 and fixes default contract loading for binaries and images: Lease renewal and expiry reclamation, the control channel, checkpoint lifecycle, Recovery and manual recovery closure, heartbeat and execution inventory reconciliation, Outbox retry/dead letters and metrics are delivered; the sandbox execution runtime is deferred to a later version or companion component and does not block release.
- Current definitions have no node input/output, dispatched `task_input` is empty, and results only write back status; before v0.4 fills this in, complex DAGs, run replay, and production diagnostics have no data foundation.
- Shared Contracts 0.4.0 is released and covers control fencing, checkpoint/recovery, lease renewal, ReplaySafety, artifact references, and worker/task versions; run input/output, Incident, and unified error codes remain for later versions, and channels must not be privately extended.

## 3. Version scope and exit criteria

### 3.1 v0.1 Engineering foundation and basic DAG

**Status**: Delivered.

**Positioning**: Make the "create, validate, persist" definition management loop solid, and implement basic DAG advancement.

Deliverables:

- PostgreSQL migrations: `workflows`, `workflow_versions`, `workflow_nodes`, `node_dependencies`, `outbox_messages`, `inbox_messages`.
- Production Repository: Workflow aggregate read/write, optimistic locking `revision`, transactional Outbox.
- YAML Definition `neoflow.io/v1alpha1`: loading, strict validation, normalized storage.
- Basic DAG validation: unique nodes, valid edges, acyclicity, START/END, reachability, resource caps.
- Basic DAG engine: dependency resolution, node readiness determination, node state transitions, parallel advancement, completion propagation, workflow completion determination (`ALL_SUCCESS`).
- The DAG engine is driven by a test executor to verify advancement semantics; the executor is a port stand-in, does not connect to NeoTask, and does not go through Redis.
- Definition API: create, query, validate, publish version.
- A CLI or API validation entry point for CI and local use.

Exit criteria:

- A YAML definition can be created, validated, published, and queried, and recovers from PostgreSQL after restart.
- An illegal DAG is rejected with a structured error.
- A multi-node DAG with fan-out/fan-in advances from START to END under the test executor, with deterministic parallel and convergence behavior.
- Outbox is written in the same transaction as the business state.
- Unit tests, Repository tests, migration tests, contract validation tests, and DAG advancement tests pass.

Out of scope: instance scheduling and real execution plane dispatch, Redis communication, NeoTask joint debugging, HA, visualization.

### 3.2 v0.2 Control plane MVP

**Status**: Control plane features complete; the real execution-plane closure passed in v0.3 with NeoTask 2.0 `neotask[flow]`.

**Positioning**: A single control plane, multi-node DAG, Redis transport/cache control plane MVP; not an end-to-end delivery version.

Deliverables:

- DAG Engine connected to the execution plane: reuses the v0.1 advancement core, adds basic retry and timeout, driven through Scheduler/Assignment.
- NeoTask Registry: instance registration, capability declaration, capacity reporting, heartbeat reception (NeoFlow side).
- Scheduler: READY node queue, priority, capability matching, capacity matching, instance selection.
- Assignment: creation, persistence, dispatch, ACK, rejection, timeout, duplicate message handling.
- Minimal Lease/Fencing: each Assignment is bound to a Lease and a monotonically increasing FencingToken.
- Execution Manager: progress, result, failure, cancel, duplicate result rejection.
- Redis Streams Transport: Outbox delivery, consumer group, ACK, Pending reclaim, dead letter stream.
- Basic cache: instance heartbeat/capability snapshots, TTL expiry falls back to PostgreSQL, used only for acceleration.
- Inbox deduplication: idempotent by contract message ID.
- Workflow API: start, query, cancel, status.

Exit criteria:

- A YAML workflow with at least 5 nodes and fan-out/fan-in completes the control plane closure on a **contract-compatible Worker stand-in**.
- Duplicate delivery, duplicate ACK, and duplicate results do not produce duplicate valid executions.
- PostgreSQL state is not lost after a Redis restart, and Outbox can be replayed; cache invalidation can fall back without affecting scheduling correctness.
- NeoFlow can continue advancing from PostgreSQL after a restart.
- Results with an old FencingToken are rejected.
- Control plane integration tests cover the full closure; real NeoTask joint debugging is not in this version.

Out of scope: real NeoTask adapter, multiple NeoFlow instances, cross-instance automatic recovery, complex conditional DAG, Agent advisor, MQ/RPC adapters (ports only), visualization.

### 3.2.1 v0.2.1 NeoTask execution plane integration (merged into v0.3)

**Status**: Merged into v0.3; no longer released separately.

**Delivery**: Delivered by NeoTask 2.0's optional `neotask[flow]` subpackage with four ports (task inbound, event outbound, instance registry, execution coordination) and Redis Streams / HTTPS Webhook adapters; NeoTask 1.x remains independently usable. Two real NeoTask processes completed a six-node fan-out/join DAG in cross-repo CI, the six-scenario cross-plane fault matrix passed, and five real NeoFlow integration cases passed.

### 3.3 v0.3 Reliable execution

**Status**: Released (0.3.0 released 2026-12-25; current patch 0.3.1 fixes embedded contracts and Docker/Compose startup). NeoTask 2.0 `neotask[flow]` real integration, the six-node two-process DAG, and the six-scenario cross-plane fault matrix passed. The sandbox execution runtime is deferred to a later version or companion component and does not block the v0.3.0 release.

**Positioning**: Move from "runs successfully" to "safely converges after failure", and complete the execution plane control channel.

Deliverables:

- Lease renewal, expiry, revocation, concurrency protection: renewal and expiry scanning delivered; results must no longer be accepted after expiry.
- FencingToken database atomic increment and concurrent generation validation.
- Complete Execution state machine, cancel, timeout, finalization, result validation: control plane execution timeout scanning delivered; timed-out nodes enter `TIMED_OUT` and terminate the run; timing is paused during pause and restarts after resume.
- Cancel/pause/resume control channel: CANCEL/PAUSE/RESUME dispatch and ACK/result tracking delivered; pause enters PAUSED only after the execution plane result completes; PAUSE/RESUME rejection, failure, or exceeding the apply deadline fail-closed terminates the run.
- Recovery V1: heartbeat timeout → reconciliation → ReplaySafety determination → safe-scenario reassignment (heartbeat timeout reconciliation, execution state inventory reconciliation, and SAFE automatic requeue delivered; open `MANUAL` records can be closed manually with `REQUEUE`/`ABORT`).
- Recovery Record: old/new Assignment, Lease, FencingToken, reason, result (records, ReplaySafety, and MANUAL/ABORT/REQUEUE decisions delivered; automatic RETRY left for a later version).
- Checkpoint reference registration and validation: validates authorization generation, lease, run generation, and monotonic sequence, with confirmation returned as a targeted Outbox receipt; manages the ACTIVE/SUPERSEDED/EXPIRED lifecycle and requeue dispatch carries only the latest ACTIVE checkpoint recovery context.
- Outbox retry, backoff, dead letter (delivered; dead letter query/replay CLI and delivery metrics delivered).
- Instance health states and hysteresis; unhealthy instances stop accepting work; reconciliation after communication is restored (heartbeat expiry marking, dispatch stop, accepted authorization reconciliation, and execution state inventory reconciliation delivered; NeoTask 2.0 reports inventory).
- Execution plane security baseline: trust level and sandbox policy pass-through, sandbox capability admission, fail-closed when no sandbox instance is available, execution proof validation and audit; the sandbox runtime is provided by a companion component or later version, and NeoTask 2.0 fails closed on `sandbox_policy`.
- Contract 0.4.0: checkpoint reporting/acknowledgement, recovery decision/abort, control fencing, lease renewal, ReplaySafety, artifact announcement, and unified error codes.

Exit criteria:

- Killing NeoTask during execution causes the control plane to create a new Assignment/Lease/FencingToken after reconciliation.
- The old instance cannot submit a valid result after communication is restored; results after active Lease expiry are likewise rejected.
- Cancel/pause instructions reach the execution plane with the correct fencing; old instructions are rejected.
- Tasks with a sandbox policy only land on instances with the corresponding sandbox capability; when no instance is available, scheduling is refused rather than degraded.
- A heartbeat timeout does not directly mark the task as failed.
- Unsafe tasks enter manual waiting or failure and are not blindly replayed.
- Contract 0.4.0 and the NeoTask profile pass cross-language Fixtures.
- Fault injection tests pass.
- Two real NeoTask processes complete a six-node DAG, and every cross-plane message passes Schema validation.

### 3.4 v0.4 Execution semantics and run history

**Status**: Planned.

**Positioning**: Upgrade the DAG from "can advance" to "can pass data, can diagnose, can replay"; it is the prerequisite version for the v0.5 complex DAG and v1.0 run replay.

Deliverables:

- **Run input**: Workflow input parameter Schema; freeze the input snapshot when the run starts; support parameterized runs and input validation.
- **Node input/output**: Nodes declare `inputs`, `outputs`, `params`; support restricted CEL parameter mapping and output selection; prohibit arbitrary scripts, network access, and side effects.
- **Result persistence**: Small results stored as JSON in `node_results`, large results store only Artifact references; results must be validated against the Schema with size limits.
- **Run event history**: Add append-only `run_events` recording run/node state transitions, Assignment, Lease, retry, result, human operations, and policy decisions; provide run timeline queries.
- **Replay foundation**: Rebuild run state from event history and definition snapshots; provide diagnostics and single-step inspection first, without promising full time-travel debugging in this version.
- **Persistent timers**: Add `workflow_timers`, supporting timeouts, SLA, delayed retries, human waits, and later Cron; timers are not lost after restart.
- **Incident and poison message isolation**: Enter Incident when failures reach a threshold or are not replayable, supporting retry, skip, terminate, and manual handover; DLQ supports controlled replay.
- **Worker/task version compatibility**: Introduce `worker_version` and `task_type_version`, pin the implementation version for in-flight runs; support drain, pinning, and canary upgrades.
- **Node result cache (optional)**: Enabled only for nodes explicitly declared cacheable, with keys containing definition version, task version, and input digest.

Dependencies and contracts:

- Complete v0.3 Checkpoint recovery context and full reconciliation first, otherwise event history and timers cannot guarantee consistency.
- Run input, result, event, Incident, and Worker version fields must first extend Shared Contracts, then implement endpoints and table structures; cross-service fields must not be privately extended in NeoFlow.
- Real input/output and result reporting depend on the v0.3 NeoTask 2.0 `neotask[flow]` integration (Phase 25 NF-243/246/248); the control plane cannot conjure execution results from nothing.

Exit criteria:

- A 20+ node DAG with fan-out/fan-in and parameter mapping passes parameters correctly, completes, and shows each node's input/output summary in the run view.
- Large results do not enter the main table or message body; Artifact references can be validated, expired, and are not readable beyond authorization.
- After killing NeoFlow or NeoTask, the event timeline is complete; run state can be rebuilt from snapshots and events.
- Persistent timers fire within the expected window and are not lost after process restart or primary/standby switchover.
- Duplicate results, late results, and old FencingToken results are rejected; in-flight runs do not fail due to version changes during Worker rolling upgrades.
- Incidents are queryable and processable, and processing actions have audit records; DLQ replay has idempotency protection.

Out of scope: conditional edges, `ANY_SUCCESS`/`N_OF_M`, dynamic fan-out, human forms, and visualization (v0.5/v2.0).

### 3.4.1 Phase 27 / Phase 28 planning addendum (synced 2026-12-31)

On 2026-12-31, sandbox execution-plane closure and digital employee capability alignment were formally added to the internal development plan as Phase 27 / Phase 28. Both are **planned** and do not change the delivered scope of v0.3.1. Task IDs, scheduling, and dependencies follow `docs/development-plan.md` in the NeoFlow repository.

| Window | Phase / NF | Planned scope | Prerequisites / boundaries |
|---|---|---|---|
| v0.4 | Phase 27: NF-263 ~ NF-268 | Sandbox observability counters, policy preservation on recovery, `neotask[flow]` sandbox bridge, `neotask-sandbox` 1.0, UNTRUSTED execution-mode contract, Linux cross-plane E2E | Reuses existing sandbox contracts; the sandbox runtime is the independent NeoTask companion version `neotask-sandbox`, not part of NeoFlow |
| v0.4 | Phase 28: NF-269 | Optional workflow node `agent_version` constraint and Scheduler semver compatibility matching | Contract review first; behavior unchanged when omitted |
| v0.5 | Phase 28: NF-270 ~ NF-272, NF-278 | `on_failure` (FAIL / FALLBACK / HUMAN), run_context memory contract and persistence, Blackboard/Session flow bridge, `control-request` `SIGNAL` dispatch/ACK/result routing | NF-271/272 depend on NeoTask 2.x syncing 1.14 core; NF-278 depends on NF-245 / NF-249 and NeoTask flow inbound `SIGNAL`; NF-273 / NF-276 contract reviews start in v0.5 |
| v0.9 | Phase 28: NF-276 | `execution-context.budget` (`max_cost` / `max_tokens` / `currency`), run/tenant cost aggregation, budget termination or degradation decisions | Depends on Phase 22 / 23 quotas and identity; task-level enforcement remains in NeoTask budget guard |
| v1.0 | Phase 28: NF-273 ~ NF-275, NF-277 | `evaluation-result` reporting, Evals read-only projection across runs/tenants, controlled reflection loop, real digital employee cross-plane E2E acceptance | Depends on NeoTask 2.x syncing 1.14 core, NF-270, and the real cross-plane foundation; no mocks |

**Cross-plane prerequisite and boundary**: `NeoTask 2.0.0 GA` and **NeoTask 2.x syncing 1.14 core** (Blackboard / Session / Evals / checkpoint rollback / local analytics) are prerequisites for NF-272 / NF-273 / NF-274 / NF-277; `neotask[flow]` must not claim 1.14 capability support before the sync lands. NeoFlow handles only control-plane persistence, propagation, and read-only projection; it does not reimplement local storage, local analytics, scoring semantics, or vector search.

### 3.5 v0.5 Alpha

**Positioning**: Complex DAG and recovery system take shape; Agent enters read-only shadow mode.

Deliverables:

- Complex DAG: conditional edges, `ANY_SUCCESS`, `N_OF_M`, skip propagation, failure policy, sub-workflows, concurrency caps.
- Advanced DAG semantics: dynamic fan-out/Map, `finally`/Exit Handler cleanup hooks, cross-run Mutex/Semaphore synchronization primitives.
- Human intervention nodes: pause, wait, submit, resume scheduling, without occupying a Worker while waiting; support form Schema, candidate groups, escalation, and SLA.
- External signals and message correlation: wake waiting runs by business key, referencing Camunda Message Correlation; must not bypass the state machine.
- Reconciliation Engine: closure of instance, Assignment, Execution, Lease, Checkpoint, and Human Interaction.
- Artifact reference management, large results do not enter messages or DAG state; establish basic Artifact lineage.
- Recovery Advisor shadow mode: outputs only root cause hypotheses and suggestions, takes no action.
- Scheduling triggers: manual, Cron (with timezone/DST), event/asset triggers, Webhook; parameterized runs, scheduled pause, backfill/catch-up, and concurrency policies.
- Run history enhancements and task logs: node input/output summaries, retry records, failure reasons, run timeline.
- Developer access: OpenAPI 3.1 definition and minimal CLI (validate/start/status/backfill).
- Observability baseline: scheduling, recovery, Outbox, consumer group backlog, timers, and Incident metrics; integrate OpenTelemetry Trace context.

Exit criteria:

- A 100+ node DAG can be validated, started, and advanced.
- Conditional branching, convergence, skipping, failure policy, dynamic fan-out, synchronization primitives, and Exit Handler behave deterministically.
- Cron/event/asset triggers, parameterized runs, scheduled pause, backfill, and concurrency policies behave deterministically.
- A 72-hour stability test passes.
- Fault injection covers heartbeat loss, ACK loss, Redis restart, duplicate results, and timer loss.
- Agent suggestions have accuracy and false positive rate reports, but no automatic actions.

### 3.6 v0.9 Beta

**Positioning**: Multi-instance distributed deployment and final pre-production validation.

Deliverables:

- Stateless API multiple replicas; scheduling, Outbox, and reconciliation use database preemption or ownership leases.
- Background task ownership, Leader failure, startup recovery, rolling upgrades.
- Outbox multi-instance safety; `FOR UPDATE SKIP LOCKED` batch preemption and partition scaling.
- Redis Sentinel/Cluster, TLS, ACL, dedicated prefix, Streams no-eviction policy.
- **Fair scheduling and resource model**: hierarchical queues, WFQ/DRF, priority aging, tenant/workflow/task type quotas, reservations, isolation groups, and restricted preemption; resource dimensions cover CPU/memory/GPU/VRAM.
- **Admission and backpressure**: per-tenant, per-workflow, per-taskType, and per-instance concurrency caps, token bucket rate limiting, queue depth caps, and overload degradation.
- Node health monitoring covers both the execution plane and control plane; alerts and dashboards.
- Agent-assisted recovery mode: suggestions + manual approval; deterministic automatic recovery in SAFE scenarios.
- Redis cache layer: heartbeat, scheduling index, rate limiting; cache invalidation falls back to PostgreSQL.
- LLM/Agent governance baseline: fixed model and Prompt versions, token budget, per-tenant cost accounting.
- **Zero-trust security**: OIDC/JWT, RBAC/ABAC, mTLS/SPIFFE workload identity, tenant isolation, rate limiting, external Secret management, audit.
- **Policy as code**: OPA/CEL uniformly handles admission, quotas, sandbox, and recovery autonomy, with auditable policy decisions.
- **Observability**: OpenTelemetry metrics, Trace, and structured logs; Run/Node/Assignment/Lease/Recovery Spans propagated across Outbox/Redis; SLOs and error budgets.
- **Developer access**: OpenAPI 3.1, Go/Python/Java SDKs, idempotency keys, cursor pagination, Webhook signing and retry.

Exit criteria:

- 3 NeoFlow replicas run; killing any instance lets scheduling and delivery continue.
- PostgreSQL primary/standby switchover, Redis failover, and rolling upgrade tests pass.
- No split-brain or duplicate valid execution authorizations occur.
- Recovery detection and recovery latency meet the stage targets.
- Redis transport, cache, and failover tests pass; cache invalidation can fall back.
- Under multi-tenant load tests, fairness and quotas take effect with no starvation; GPU/VRAM resource matching is correct.
- Unauthorized access, missing identity, policy denial, and audit chain tests pass.
- Any run can be traced across services by Trace and event timeline.

### 3.7 v1.0 GA

**Positioning**: Production-ready scheduling control plane.

Deliverables:

- Production hardening: SLO, capacity planning, load testing, chaos testing, disaster recovery, upgrade/rollback, runbooks.
- Complete authentication and authorization, tenant isolation, audit, rate limiting, Secret management.
- Redis Streams GA; Redis dual role of transport and cache reaches production availability.
- Backfill/replay/catch-up, SLA/baseline alerting, Cron calendar/timezone enhancements, batch pause and resume.
- Scheduling experience: batch rerun/cancel, rerun from failed node, Worker/capability pools, multi-tenant quotas.
- Complex DAG production-ready; immutable definition versions, pinned execution versions; Artifact references, basic lineage and retention policies.
- **Run replay and time travel**: replay runs based on event history, compare differences, rerun from failed nodes; replay does not produce duplicate external side effects.
- **Data lifecycle**: Execution, events, and audit partitioned and archived by tenant retention period; supports PITR, tenant-level deletion, and hot/cold tiering.
- External notifications: Webhook subscriptions (completion/failure/SLA breach), signing, retry, and dead letter.
- Developer access closure: OpenAPI, CLI/SDK production-ready, cross-language Conformance Kit; the 2.0 frontend reuses the same API.
- LLM governance enforcement: hard token budget limits, cost reports, model/Prompt change audits; costs allocable by tenant/workflow.
- Agent recovery: L2 assistance enabled by default, L3 restricted autonomy optionally enabled.
- Full contract, integration, concurrency, fault, E2E, and long-run tests.

Exit criteria:

- 24+ hours of full-load stability and 7 days of normal load pass.
- Fault injection matrix passes: instance crash, network partition, Redis failure, database failure, message duplication/out-of-order, old instance resurrection.
- Backfill/replay, SLA/baseline alerting, multi-tenant quotas, batch rerun, and rerun-from-failed-node tests pass.
- Webhook retry, data retention/archiving, token budget, and cost report tests pass.
- Backup recovery, rolling upgrade, and rollback drills pass.
- No critical defects; security scanning and audit pass.
- Documentation, alerts, dashboards, and runbooks are complete.

Suggested initial targets (to be calibrated by load testing):

| Metric | Target |
|---|---|
| Control plane availability | 99.9% / month |
| READY → ASSIGNED p95 | ≤ 1s |
| Outbox delivery latency p95 | ≤ 5s |
| Fault detection | ≤ 2 heartbeat cycles |
| SAFE scenario recovery p95 | ≤ 60s |
| Message loss | 0 within retention period; beyond retention repaired by reconciliation |

### 3.8 v1.x Scale-out

- Expand MQ/RPC adapters by demand; Redis remains the default, and the number of adapters is not a goal.
- Advanced scheduling: tenant quotas, reservations, fairness, cost awareness, multi-cluster.
- Advanced DAG capabilities such as dynamic fan-out, subgraph expansion, and cross-workflow dependencies.
- Agent restricted autonomy scope expands, still retaining policy engine veto and audit.
- Side effect compensation: Saga/compensation nodes, coupled with ReplaySafety and manual approval.
- Agent quality gates: output Schema validation, evaluation set regression, model canary switching; the recovery mechanism guarantees "runs to completion", quality gates guarantee "runs correctly".
- A2A northbound adapter (on demand): integrate third-party Agents, contract mapping only, no direct execution rights granted.
- Plugin/adapter SDK, run analytics, capacity forecasting.
- Multi-region deployment evaluated by demand, not a 1.0 prerequisite.

### 3.9 v2.0 Visual orchestration

**Positioning**: Independent visual orchestration and run views, reusing the 1.x definition and execution semantics.

Deliverables:

- A standalone Web application that reads and writes through the Definition API and does not connect directly to the database.
- Canvas drag-and-drop: nodes, edges, conditions, convergence, sub-workflows, human nodes.
- Form-based configuration: task type, Agent, timeout, retry, concurrency, failure policy.
- Validation and preview: real-time DAG validation, error localization, simulated runs, diff comparison.
- Version management: draft, publish, history, rollback; YAML import/export.
- Run view: node status, Assignment, Lease, recovery records, human to-dos.
- Node library and templates; AI-assisted draft generation (requires manual confirmation).
- In-canvas single-step debugging, run replay, failed node rerun.
- Permissions, audit, templates, and collaborative editing added progressively by version.

Exit criteria:

- Visual and YAML bidirectional conversion is semantically consistent, with no field loss on round-trip.
- Large graph editing performance meets interaction requirements.
- 2.0 does not change the execution plane protocol; old YAML workflows can continue to run.
- The visual editor is not a second execution engine.

### 3.10 NF and version mapping

| Version | Main Phase / NF | Notes |
|---|---|---|
| v0.1 | Phase 0: NF-000 ~ NF-010; Phase 1: part of NF-011 ~ NF-023; Phase 2: NF-024 ~ NF-027; Phase 3: NF-034 ~ NF-042 (test executor) | Definition, persistence, validation, basic DAG advancement |
| v0.2 | NF-028 ~ NF-033; NF-037 ~ NF-042 execution plane connection; NF-043; NF-044 ~ NF-051; NF-052 ~ NF-061; NF-062 ~ NF-071; minimal subset of NF-072 ~ NF-081; part of NF-082 ~ NF-090; Redis adapter of NF-123 ~ NF-132 | Control plane MVP (no real NeoTask) |
| v0.2.1 (merged into v0.3) | Phase 25: NF-241 ~ NF-250 | NeoTask 2.0 `neotask[flow]` execution plane integration and real cross-plane closure |
| v0.3 | Closure of NF-072 ~ NF-081; closure of NF-082 ~ NF-090; part of NF-091 ~ NF-103; NF-104 ~ NF-109; part of NF-133 ~ NF-141; NF-178 ~ NF-184; Phase 25: NF-244, NF-246 | Reliable execution + untrusted execution admission + execution plane control channel |
| v0.4 | Phase 20: NF-185 ~ NF-196; Phase 25: NF-243, NF-246, NF-248; Phase 27: NF-263 ~ NF-268; Phase 28: NF-269 | Execution semantics, run history, result reporting, sandbox execution-plane closure, and `agent_version` constraint |
| v0.5 | Phase 21: NF-197 ~ NF-208; Phase 25: NF-249; Phase 28: NF-270 ~ NF-272, NF-278 (and start NF-273 / NF-276 contract reviews); NF-037 ~ NF-043 enhancements; NF-110 ~ NF-117; NF-118 ~ NF-122; closure of NF-133 ~ NF-141; part of NF-150 ~ NF-158; part of NF-159 ~ NF-165; part of NF-166 ~ NF-177 | Alpha |
| v0.9 | Phase 22: NF-209 ~ NF-218; Phase 23: NF-219 ~ NF-230; Phase 28: NF-276; closure of NF-123 ~ NF-132; NF-142 ~ NF-149; closure of NF-150 ~ NF-158; closure of NF-159 ~ NF-165; closure of NF-166 ~ NF-177 | Beta |
| v1.0 | Phase 24: NF-231 ~ NF-240; Phase 25: NF-251 ~ NF-252; Phase 28: NF-273 ~ NF-275, NF-277; production acceptance and hardening; complete production-essential capabilities such as backfill, SLA, multi-tenancy, and Worker pools | GA |
| v1.x | Scale-out and differentiation capabilities; closure of Phase 24/25 | Scale-out |
| v2.0 | Phase 26: NF-253 ~ NF-262 (M1 ~ M4) | 2.0 |

The same NF may be delivered incrementally across versions; the table marks the first delivery and closure versions. Phase 20 ~ Phase 25 (NF-185 ~ NF-252) have been written into development-plan as the 2026-12-05 addendum; Phase 26 ~ Phase 28 (NF-253 ~ NF-278) were synced into development-plan with the 2026-12-31 digital employee capability alignment. Newly added task numbers must still be confirmed first, and the existing NF scope must not be expanded arbitrarily. MQ/RPC adapters are added only when an explicit requirement triggers them.

### 3.11 Cross-plane closure and NeoTask integration gating

**Current facts**: The NeoFlow 0.3.x control plane and NeoTask 2.0 `neotask[flow]` have passed real cross-plane acceptance: five real integration cases, a six-node fan-out/join DAG on two real NeoTask processes, the six-scenario cross-plane fault matrix, and the full local test suite all passed; every cross-plane message passed Shared Contracts 0.4.0 Schema validation. NeoTask 1.x remains an independent task queue and does not connect to the control plane.

**Closure matrix**:

| Version | Control plane | Execution plane | Contract | Closure verdict |
|---|---|---|---|---|
| v0.2 | Complete | Contract-compatible Worker stand-in (historical) | 0.2.0 | Control plane milestone |
| v0.2.1 (merged into v0.3) | Complete | NeoTask 2.0 `neotask[flow]` real closure | 0.4.0 | Real cross-plane closure |
| v0.3 | Reliable execution | NeoTask 2.0 + lease/cancel/checkpoint/inventory | 0.4.0 | Safe convergence after failure |
| v0.4 | Execution semantics/history | `neotask[flow]` + result/event/version | 0.4.0+ | Diagnosable, replayable |
| v0.5 | Triggers/human/complex DAG | `neotask[flow]` + human signal | 0.5.0 | Alpha |
| v1.0 | Productionization | Version compatibility matrix | 1.0.0 | GA |

**NeoTask integration design constraints**:

- The adapter layer is the independent optional package `neotask[flow]`, without changing the NeoTask 1.x public API.
- Only Shared Contracts HEPX-SC-INT-002 is permitted as the cross-plane protocol; the NeoTask 1.x `task.*` wire protocol is used internally in the execution plane only, mapped through an adapter.
- The control plane owns Assignment/Lease/Fencing, global retry, and recovery decisions; NeoTask owns local execution, local retry, Checkpoint, and waiting signals. The two responsibilities must not overlap.
- `task_id`, `attempt`, and `idempotency_key` must form a stable mapping; redelivery of the same Assignment must not produce a second side effect.
- Cancel/pause/resume must carry `assignment_id` and `fencing_token`; task-level pause/resume is implemented in NeoTask 2.0.

**Contract increments (landed in 0.3.0 / 0.4.0)**:

- checkpoint reporting/acknowledgement and load request/response.
- recovery request/decision/abort.
- artifact announcement; `execution-result.artifacts` changed to a `resource-reference` reference.
- unified error-code enumeration; assignment/lease renewal/control rejection codes.
- control adds `assignment_id`, `fencing_token`, `apply_deadline`, and SIGNAL.
- task adds workflow/definition versions and node IO binding; worker-heartbeat adds `worker_version`.
- complete trace_context and idempotency sequence for progress/result/cancellation.

**Cross-repository integration gating**:

- CI must pin three versions — NeoFlow, NeoTask, and Shared Contracts — and really start PostgreSQL, Redis, and two NeoTask processes.
- Must test: duplicate assignment, duplicate ACK, duplicate result, message loss, Redis restart, Worker crash, old FencingToken resurrection, version mismatch.
- Until it passes, the corresponding version must not be marked as closed or released as a production image.

## 4. Communication evolution

### 4.1 Transport port

The application layer depends only on the port, and the adapter is selected by configuration:

```go
type Envelope struct {
    MessageID string
    Type      string
    Subject   string
    Payload   json.RawMessage
    Headers   map[string]string
}

type Transport interface {
    Publish(ctx context.Context, env Envelope) error
    Subscribe(ctx context.Context, sub Subscription, handler Handler) error
    Capabilities() Capabilities
    Close(ctx context.Context) error
}
```

Requirements:

- Encoding/decoding, Schema validation, Trace propagation, deduplication, retry, and dead letter are done in the adapter or a unified decorator.
- The domain layer processes only validated business messages.
- `Capabilities` exposes ordering, latency, batching, maximum message size, and ACK semantics, and the scheduler degrades accordingly.
- The current release assembles only the Redis adapter; `amqp`, `kafka`, `grpc`, and `http` retain only the port contract and do not enter the 1.x default release.
- Conditions for introducing other adapters: Redis cannot satisfy throughput, compliance, deployment isolation, or existing mandatory infrastructure, and the team has the corresponding operational capability.

### 4.2 Redis transport and cache

Why Streams:

- Consumer groups, Pending List, ACK, re-reading, and blocking reads are suitable for task and event channels.
- Pub/Sub is not persistent and loses messages on disconnect, so it is not used as a task channel.
- Lists lack consumer group and acknowledgement semantics, so they are not preferred.

Suggested key layout (configurable prefix, to be confirmed with NeoTask joint debugging):

| Key | Type | Purpose |
|---|---|---|
| `neoflow:{env}:out:{message_type}` | Stream | Control plane → NeoTask |
| `neoflow:{env}:in:{message_type}` | Stream | NeoTask → control plane |
| `neoflow:{env}:dlq` | Stream | Messages with exhausted retries |
| `neoflow:{env}:heartbeat` | Stream | Instance heartbeat and resource reports |

Delivery flow:

1. Update state and write Outbox within the PostgreSQL transaction.
2. The Dispatcher preempts Outbox using `FOR UPDATE SKIP LOCKED`.
3. `XADD` to the target Stream and mark delivered on success.
4. The consumer uses `XREADGROUP`, validates the Schema, and deduplicates via Inbox.
5. `XACK` after successful processing and transaction commit.
6. Failures are not ACKed and enter Pending; idle messages are reclaimed by `XAUTOCLAIM`.
7. Messages exceeding the maximum delivery count enter the dead letter stream and raise an alert.

Reliability constraints:

- At-least-once; the consumer must be idempotent.
- Do not rely on Stream ordering; handle out-of-order via `revision`, state machine, and idempotency keys.
- Pause delivery on Redis failure, retaining Outbox; replay after recovery.
- Streams use a dedicated instance or `noeviction` policy and must not be evicted by the cache.
- Set retention and maximum length; audit and authoritative records remain in PostgreSQL.
- Enable TLS, ACL, dedicated logical database/prefix, and do not expose to the public internet.

**Redis cache responsibilities**

- Cache heartbeats, instance capabilities, scheduling indexes, rate limit counters, and short-term idempotent results to reduce PostgreSQL read pressure.
- The cache is for acceleration only, and must not be the sole basis for execution authorization, state transitions, or idempotency determination.
- Use Cache-aside + TTL + cache stampede protection; rebuild from PostgreSQL after cache invalidation.
- Cache and Streams use different logical databases or prefixes; the cache is evictable, Streams are not.
- When Redis is entirely unavailable, the read path falls back to PostgreSQL and the write path pauses or fails closed.

### 4.3 MQ and RPC: extension ports only

Redis is currently chosen as the task/event transport and cache. MQ/RPC does not enter the 1.x mainline, nor the 1.0 exit criteria; the Transport port is retained so the domain layer need not be rewritten when future requirements arrive.

| Adapter | Long-term scenario | Semantics | Notes |
|---|---|---|---|
| Redis Streams | Preferred task/event transport and cache | Consumer group + ACK + Pending | Non-authoritative, capacity and eviction |
| AMQP | Existing enterprise message queue | ACK/NACK, routing | Exchange/queue mapping |
| Kafka | High throughput and replay | Partition + Offset | Ordering by key; delayed retry |
| gRPC | Synchronous query/control | Request/response | Timeout, retry, idempotency key |
| HTTP | Compatibility and management interface | Request/response | Not a high-throughput primary event channel |

Other adapters are implemented only when Redis cannot satisfy an explicit requirement; before implementation, they must pass the same consistency tests: Schema validation, duplicate delivery, ACK loss, retry, dead letter, Trace, shutdown, and rate limiting.

Even if implemented, RPC does not replace the event stream:

- Synchronous RPC is used for queries, control, and health probes.
- Task dispatch and status reporting still primarily use Redis Streams.
- RPC retries must carry an idempotency key to avoid duplicate authorization.

### 4.4 Contract boundaries

- Message types, fields, and state enumerations follow Shared Contracts 0.4.0.
- Redis key names, Stream names, and consumer group names are deployment and integration configuration; they are not written into the domain model and are not cross-service Schema.
- When a contract is missing, pause implementation, submit a change proposal, and wait for a new version; do not privately extend fields.

### 4.5 Boundaries of A2A and MCP

- **The internal execution chain does not use A2A**: Assignment/Lease/FencingToken, heartbeat, Checkpoint, ReplaySafety, and reconciliation are defined by Shared Contracts, and A2A does not cover these execution control semantics.
- **A2A is only a northbound adapter**: used for cross-vendor Agent interoperability (Agent Card discovery, task delegation, artifact exchange, streaming responses), evaluated on demand in 1.x; external tasks are mapped to internal Assignments through the adapter and do not gain direct execution authorization.
- **MCP belongs to the execution plane**: MCP is the protocol for Agents to invoke tools, belongs inside NeoTask/Agent, and does not enter the NeoFlow orchestration layer.
- Any A2A/MCP integration must go through contract conversion, tenant isolation, rate limiting, and audit; it must not thereby form a second control link that bypasses Shared Contracts.

## 5. DAG and YAML

### 5.1 Capability layers

| Capability | v0.1 Basic | v0.2 MVP | v0.5 Alpha | v1.x |
|---|---|---|---|---|
| Multi-node DAG | Supported (test executor) | Supported | Supported | Supported |
| Fan-out/fan-in | Supported | Supported | Supported | Supported |
| `ALL_SUCCESS` | Supported | Supported | Supported | Supported |
| Conditional edges | Not supported | Not supported | Supported | Supported |
| `ANY_SUCCESS` / `N_OF_M` | Not supported | Not supported | Supported | Supported |
| Skip propagation | Not supported | Basic | Complete | Complete |
| Retry/timeout | Not supported | Basic | Complete | Complete |
| Sub-workflows | Not supported | Not supported | Supported | Supported |
| Human nodes | Not supported | Not supported | Supported | Supported |
| Dynamic fan-out | Not supported | Not supported | Not supported | On demand |
| Visual editing | Not supported | Not supported | Not supported | 2.0 |

v0.1 DAG advancement is verified by the test executor; from v0.2 it connects to the real execution plane with unchanged advancement semantics.

### 5.2 Definition example

```yaml
apiVersion: neoflow.io/v1alpha1
kind: Workflow
metadata:
  name: document-pipeline
  version: 1
spec:
  timeout: 30m
  concurrency:
    maxParallelNodes: 8
  nodes:
    - id: extract
      taskType: llm_extract
      agent: extractor
      timeout: 5m
      retry:
        maxAttempts: 3
        backoff: 2s
    - id: summarize
      taskType: llm_summarize
      join: all
    - id: review
      taskType: human_review
      join: any
  edges:
    - from: START
      to: extract
    - from: extract
      to: summarize
      condition: "outputs.extract.confidence > 0.8"
    - from: extract
      to: review
      condition: "outputs.extract.confidence <= 0.8"
    - from: summarize
      to: END
    - from: review
      to: END
```

Notes:

- `START` / `END` are reserved node identifiers.
- `join` supports `all`, `any`, `n_of_m`; `n_of_m` requires a configured threshold.
- `condition` uses restricted expressions, preferring CEL; arbitrary scripts, network access, and side effects are prohibited.
- The expression context contains only workflow metadata, node outputs, and input parameter digests; large objects go through Artifact references.
- Fields ultimately follow the v0.1 JSON Schema and Go types; this document only defines direction.

### 5.3 Validation rules

- Node IDs are unique; edge endpoints exist; self-loops are prohibited.
- Must be acyclic; every node must be reachable from START; END must be reachable.
- `join` thresholds are valid; condition expressions compile and types can be inferred.
- `taskType` can be matched against execution plane capability declarations.
- Retry, timeout, concurrency, node count, and edge count have upper limits.
- Node `priority` is 0–100; `timeout` must be a positive duration; `maxAttempts` is 1–10; `backoff` must not be negative.
- The sub-workflow version exists and is published.
- Human nodes must configure the interaction type and timeout policy.
- Large outputs must declare an Artifact reference policy.

### 5.4 Versioning and execution pinning

- Definition versions are immutable; modifications produce a new version.
- Execution pins the Definition version at start; no automatic migration during a run.
- Draft, validation, publish, and deprecation have explicit states.
- The 2.0 visual editor and YAML share the same version model.

### 5.5 2.0 visualization boundaries

- A standalone frontend application that operates through the Definition API and does not connect directly to PostgreSQL.
- YAML import/export; round-trip semantics are consistent.
- The canvas is an editing view, not a second execution model.
- The run view reads Execution, Node Execution, Assignment, Lease, Recovery, and Interaction.
- Editor publish actions still go through backend validation, versioning, and permission control.

### 5.6 Scheduling triggers and backfill

| Capability | Version | Notes |
|---|---|---|
| Manual trigger | v0.2 | API starts a single execution |
| Cron / timezone / pause | v0.5 | Periodic scheduling, plans can be paused and resumed |
| Event trigger | v0.5 | Started by Redis Stream events |
| Parameterized runs | v0.5 | Input parameters can be overridden per run |
| Backfill / replay / concurrency control | v1.0 | Backfill by time window, limiting concurrency and blast radius |
| SLA / baseline / timeout alerts | v1.0 | Alerts for overdue, timeout, and SLA breach |
| Partition / asset awareness | v1.x | Triggered by data partitions and dependent assets |

Scheduling triggers are separated from DAG advancement: Trigger only creates Execution, the DAG Engine advances nodes, and the Scheduler only handles assignment.

### 5.7 Trust levels and sandbox admission

The sandbox runtime belongs to the NeoTask execution plane; NeoFlow only performs admission and audit and does not execute untrusted content.

- Trust levels are explicitly declared by the task producer in the Task and must not be inferred from `taskType`, Agent name, or historical behavior.
- The criterion is whether the input may be untrusted and whether execution may produce unexpected side effects, not whether it "touches local file commands".
- When a Task has a `sandbox_policy`, scheduling must filter out instances whose `sandbox_support` does not cover the policy, and treat this as a hard condition together with capability, capacity, and health.
- When no qualifying instance exists, fail-closed: the task remains unschedulable and the reason is reported; it must not be reassigned to a non-sandbox instance.
- `execution_trust` and `sandbox_policy` in the authorization must be consistent with the Task; Shared Contracts must be extended first for integration.
- When the execution result carries `sandbox_attestation`, validate that the isolation strength is not degraded and that `policy_digest` matches the dispatched policy; missing or inconsistent attestations are audited as security anomalies.
- If v0.2 must integrate Agents that handle untrusted content, this capability must be enabled ahead of v0.2; do not run without a sandbox.

## 6. Node health monitoring

### 6.1 Execution plane

The monitored object is the specific `instance_id`, not just the logical service:

- Heartbeat time, interval, and consecutive loss count.
- Registered capabilities, resource reports, and available capacity.
- Assignment ACK latency, Lease renewal failures, and progress stalls.
- Error rate, retry rate, and queue backlog.
- Agent execution anomalies and ReplaySafety declarations.
- Sandbox capability gaps, `SANDBOX_UNAVAILABLE` rejection rate, and execution proof missing or degradation count.

Suggested internal health states:

| State | Meaning | Action |
|---|---|---|
| HEALTHY | Heartbeat normal, capacity available | Normal scheduling |
| DEGRADED | Heartbeat delayed, resources tight, error rate rising | Deprioritize, reduce new tasks |
| SUSPECT | Heartbeat exceeds threshold, not yet confirmed | Pause new tasks, start probing |
| UNREACHABLE | Exceeds confirmation threshold or connection failure | Stop scheduling, trigger reconciliation |
| RECOVERING | Communication restored, awaiting reconciliation | Accept no new tasks, resume after reconciliation |

Health state is authoritative from PostgreSQL heartbeats; Redis TTL is only a fast cache. The mapping between state enumerations and Shared Contracts is confirmed at integration; do not extend cross-service enumerations on your own.

### 6.2 Control plane

- API latency and error rate.
- Scheduler READY queue length, preemption conflicts, and scheduling latency.
- Outbox backlog, delivery failures, and dead letter count.
- Redis consumer group Pending, backlog, and reclaim count.
- Reconciliation latency and conflict count.
- PostgreSQL connection pool, slow queries, and replication lag.
- Recovery count, success rate, and manual intervention count.

### 6.3 Actions

- Stop assigning new tasks to unhealthy instances.
- Only probe SUSPECT instances; do not declare failure.
- Trigger reconciliation for UNREACHABLE instances, then decide on recovery.
- Resume accepting work for RECOVERING instances after reconciliation completes.
- Apply rate limiting, read-only, or fail-closed for control plane self-failures.

## 7. Agent intelligent recovery

### 7.1 Two Agent concepts

| Role | Responsibility | Holds execution authorization |
|---|---|---|
| Execution Agent | Executes specialized tasks, reports progress, declares ReplaySafety, saves Checkpoints, initiates human intervention | No |
| Recovery Advisor | Analyzes anomalies, provides root cause hypotheses and recovery suggestions, assesses blast radius | No |

NeoFlow is the sole authority for execution authorization; the Recovery Advisor does not modify the database directly, create Assignments directly, or schedule directly.

### 7.2 Recovery pipeline

```mermaid
flowchart TD
    A["Detect anomaly"] --> B["State reconciliation"]
    B --> C{"Valid authorization exists?"}
    C -->|Yes| D["Continue observing or probing"]
    C -->|No| E["Determine ReplaySafety"]
    E --> F{"Policy engine permits?"}
    F -->|No| G["Escalate to manual or wait"]
    F -->|Yes| H["Recovery Advisor provides recommendation"]
    H --> I{"Autonomy level and confidence meet threshold?"}
    I -->|No| G
    I -->|Yes| J["Revoke old authorization"]
    J --> K["New Assignment + Lease + FencingToken"]
    K --> L["Schedule to healthy instance"]
    L --> M["Verify result and audit"]
```

### 7.3 Autonomy levels

| Level | Behavior | Introduced in |
|---|---|---|
| L0 Manual | Suggestions only, executed by humans | v0.3 |
| L1 Deterministic automatic | Automatic execution of SAFE and clearly ruled recovery | v0.5 shadow validation, enabled in v0.9 |
| L2 Assisted | Advisor suggests, executed after manual approval | Trial in v0.9, default in v1.0 |
| L3 Restricted autonomy | Automatic execution after whitelist action, confidence, and blast radius meet thresholds | Optional in v1.0, expanded in v1.x |

Default policy: v1.0 enables L1 + L2; L3 is off by default and enabled per tenant/workflow whitelist.

### 7.4 Safety guardrails

- All actions go through application services, state machine, transactions, and Outbox.
- Recovery must create a new Assignment, a new Lease, and a new FencingToken.
- Old authorization results are always rejected; old instances reconcile first after communication is restored.
- Check whether the Checkpoint exists, is valid, and is compatible.
- Check ReplaySafety; `UNSAFE` is not automatically replayed; `CONDITIONAL` must satisfy additional conditions.
- The policy engine has veto power; the Advisor cannot override it.
- Limit the blast radius per action: tenant, workflow, node count, concurrency, time window, retry budget.
- Rate limiting, circuit breaking, manual takeover, and a global kill switch.
- All suggestions, decisions, actions, and results are written to the audit log.
- When the Advisor is unavailable, fall back to deterministic rules without blocking the critical path.
- Logs and metrics sent to the model must be redacted, tenant-isolated, and minimized.

### 7.5 Recovery playbooks

| Scenario | Default handling |
|---|---|
| Heartbeat timeout | Mark SUSPECT first, probe and reconcile; recover only after confirming no valid authorization |
| Assignment ACK timeout | Idempotent redelivery; beyond threshold revoke old authorization and create a new Assignment |
| Lease expired | Reconcile old execution state; if SAFE, requeue with a new Lease + new FencingToken |
| Repeated execution failures | Exponential backoff, isolate instance, circuit break; distinguish retryable from permanent failures |
| Checkpoint corrupted | Fall back to an earlier compatible Checkpoint; otherwise fail or go manual |
| Redis failure | Pause delivery, retain Outbox; do not make recovery decisions based on missing events |
| PostgreSQL failure | Fail-closed, stop state changes; reconcile after recovery |
| Old instance resurrection | Do not restore the old authorization; after reconciliation, the new Assignment prevails |
| External side effects not rollback-able | Mark UNSAFE, manual decision, no automatic replay |

### 7.6 Metrics

- Mean time to detect, mean time to recover.
- Automatic recovery rate, manual intervention rate, rollback rate.
- Advisor suggestion adoption rate, false positive rate, false negative rate.
- Old authorization rejection count, duplicate execution interception count.
- Recovery distribution by failure type, tenant, and workflow.

## 8. Distributed deployment and HA

### 8.1 Topology

- API: stateless multiple replicas with a front load balancer.
- Scheduler: prefer leaderless, preempting READY nodes using PostgreSQL `SKIP LOCKED`; a unique constraint guarantees a single valid authorization per node.
- Outbox Dispatcher: multi-replica preemption, naturally horizontally scalable.
- Reconciler: sharded tasks + ownership leases.
- Health Monitor: any instance can handle heartbeats, writing state to PostgreSQL.
- Redis: Sentinel or Cluster, dedicated prefix, TLS/ACL.
- PostgreSQL: primary for authoritative writes; read replicas can be used for queries, not authorization decisions.
- NeoTask: multiple instances register, scheduled by capability, capacity, and health.

### 8.2 Ownership and concurrency

Prefer database atomic capabilities over a single Leader:

- READY node preemption: `FOR UPDATE SKIP LOCKED` + conditional state update.
- Single valid authorization: Assignment partial unique index.
- FencingToken: database atomic increment.
- Background tasks: ownership table + lease + `owner_id`, preemptable on expiry.
- Only jobs requiring a single writer use Leader/ownership, avoiding a global single point.

### 8.3 Upgrades and migrations

- Migrations use expand/contract, compatible first, cleanup later.
- During rolling upgrades, old and new versions coexist, and messages and APIs remain backward compatible.
- Workflow Execution pins the Definition version and is unaffected by upgrades.
- Outbox message format changes must be compatible with old consumers.
- The rollback path is validated before release.

### 8.4 Deployment forms

| Stage | Form |
|---|---|
| v0.2 | Single binary + PostgreSQL + Redis |
| v0.5 | Docker Compose / single-host multi-process |
| v0.9 | Multi-replica container orchestration, rolling upgrades |
| v1.0 | Kubernetes or an equivalent platform; Operator not mandatory |
| v2.0 | Frontend deployed independently, backend API unchanged |

### 8.5 Capacity and backpressure

- Limit in-flight messages, concurrent scheduling count, and Outbox batch size per instance.
- Monitor Outbox, consumer groups, READY queue, recovery queue, timers, and Incident backlogs.
- Use hierarchical queues + WFQ/DRF + quotas to avoid starvation from a single priority; reserve capacity for urgent tenants.
- Support tenant quotas, workflow concurrency caps, taskType/Agent concurrency caps, and a global concurrency cap.
- Resource matching is more than counting: cover CPU, memory, GPU, VRAM, sandbox capability, and topology constraints.
- Under overload, prioritize already-authorized tasks and degrade new and low-priority tasks; refuse admission rather than queue indefinitely when necessary.
- Unlimited retries and unbounded in-memory queues are not allowed; poison messages enter Incident/DLQ without blocking normal queues.

## 9. Contracts and compatibility

- The contract baseline is pinned to Shared Contracts 0.4.0; upgrades require separate evaluation and testing.
- Do not copy Schema, privately extend fields, or bind to Go/Python/Java types.
- Message version upgrades use compatible fields and consumer canary; breaking changes go through a new contract version.
- YAML Definition is NeoFlow's internal orchestration format, not a cross-service contract.
- APIs provide versioned paths and deprecation cycles from v1.0 onward.
- Redis key names, Stream names, and consumer group names are managed by deployment configuration and do not enter the domain model.
- All "exactly-once" statements must include boundary notes; the default design is At-least-once.

## 10. Production acceptance checklist

| Dimension | Acceptance items |
|---|---|
| Functionality | YAML complex DAG, Cron/event/asset triggers, backfill, SLA, Assignment, Lease/Fencing, recovery, human intervention, Artifact references |
| Execution semantics | Input/output, parameter mapping, result persistence, large artifact references, event timeline, Incident, replay foundation |
| Reliability | Duplication, loss, out-of-order, old instance resurrection, Redis/PG failure, timer loss, Outbox/dead letter replay |
| HA | Multiple replicas, failover, rolling upgrade, no split-brain, no duplicate valid authorization, background task ownership |
| Security | Authentication, authorization, tenant isolation, Secret, TLS, mTLS/SPIFFE, policy engine, rate limiting, audit, dependency scanning, sandbox admission and execution proof |
| Observability | OpenTelemetry metrics, logs, Trace, SLO, error budget, alerts, dashboards, recovery audit |
| Operations | Backup recovery, PITR, capacity planning, upgrade rollback, runbooks, failure drills |
| Cost and retention | Token/compute budgets, per-tenant cost reports, data retention and archiving drills, tenant-level deletion |
| Performance | Scheduling latency, Outbox latency, consumer backlog, recovery latency, fairness, long-run stability |
| Contracts | Schema validation, Fixtures, cross-language contract tests, version compatibility, OpenAPI/AsyncAPI |
| Cross-plane | NeoTask bridge, contract 0.3+, real two instances, version compatibility matrix and cross-repository CI |
| Documentation | API, deployment, operations, integration, upgrade, limitations and boundaries |

### 10.1 Veto gates

Regardless of how the version number advances, if the following four are not satisfied, the version must not be called 1.0:

1. **Crash consistency**: Killing NeoFlow, NeoTask, or Redis at any moment, or switching the PostgreSQL primary/standby, does not produce duplicate valid execution authorizations, and state eventually converges.
2. **Execution semantic completeness**: 100 nodes, fan-out/fan-in, conditions, convergence, retry, timeout, sub-processes, human waits, and large artifacts can be expressed, executed, and replayed.
3. **Run diagnosability**: Any run can be diagnosed solely from the event timeline, Trace, and audit records, without connecting to the database for manual investigation.
4. **Cross-plane consistency**: Real NeoTask + Shared Contracts + NeoFlow three-party versions are pinned and pass cross-repository CI; a version without a real NeoTask adapter can only be called a control plane milestone, not an end-to-end completion.

## 11. Decisions pending confirmation

| ID | Decision | Suggested default | Impact |
|---|---|---|---|
| D-01 | Redis role | Task/event transport + cache, the sole default transport | Determines v0.2 communication implementation and NeoTask joint debugging |
| D-02 | Conditional expressions | Restricted CEL | Determines DAG expressiveness and security boundary |
| D-03 | Distributed scheduling | Database preemption first, a few ownership leases | Avoids a global Leader single point |
| D-04 | Agent autonomy | v1.0 L2 default, L3 optional by whitelist | Determines the degree of recovery automation |
| D-05 | Visualization form | Standalone Web app reusing the Definition API | Determines the 2.0 repository and release approach |
| D-06 | MQ/RPC adapters | Not implemented for now, ports only | Avoids dual transport stack operational cost |
| D-07 | Large result transport | Artifact references, not in Streams | Prevents state and message bloat |
| D-08 | Multi-region | Evaluated on demand in 1.x | Does not block 1.0 |
| D-09 | Redis eviction | Dedicated instance or `noeviction` | Prevents Streams from being evicted |
| D-10 | Consistency statement | At-least-once + idempotency + reconciliation | External commitment boundary |
| D-11 | Scheduling triggers | v0.5 manual/Cron/event, v1.0 backfill/SLA | Determines scheduling product completeness |
| D-12 | Multi-tenancy and quotas | Production-essential in v1.0 | Determines whether external service is possible |
| D-13 | Competitor borrowing boundary | Borrow capabilities, not product forms | Prevents scope creep |
| D-14 | A2A/MCP boundary | No A2A on the internal chain; A2A only northbound in 1.x, MCP belongs to the execution plane | Prevents dual protocol cost and diluted control |
| D-15 | Sandbox ownership | Runtime belongs to NeoTask; NeoFlow only passes through policy, admits, and audits proof | Prevents control plane executing untrusted code causing tenant-wide compromise |
| D-16 | Run data model | Explicitly model input/output; small results as JSON, large results as Artifact references | Determines whether the DAG can express data dependencies |
| D-17 | Run history | Append-only `run_events` + snapshots; diagnostics and replay foundation first, full time travel later | Determines diagnosability, audit, and replay capability |
| D-18 | Persistent timers | PostgreSQL `workflow_timers`, batch preempted by due time | Determines precision and cost of long waits, SLA, and Cron |
| D-19 | Worker version | In-flight runs pin taskType/worker versions; upgrades via drain + canary | Prevents execution plane upgrades breaking in-flight runs |
| D-20 | Fair scheduling | Hierarchical queues + WFQ/DRF + quotas + priority aging | Determines starvation and interference under multi-tenancy |
| D-21 | Identity and policy | OIDC/JWT + mTLS/SPIFFE + OPA/CEL, server-side enforcement | Determines the unified entry for zero trust, quotas, and recovery autonomy |
| D-22 | NeoTask integration form | NeoTask optional adapter package `neotask[flow]`, without modifying the 1.x API | Determines execution-plane integration boundary and maintenance cost |
| D-23 | Cross-plane protocol | Shared Contracts only; NeoTask 1.x wire protocol internal only | Prevents a second control protocol |
| D-24 | task_id/attempt mapping | Control plane generates a stable task_id, attempt is mapped to an idempotency key by the bridge | Prevents redelivery producing duplicate side effects |
| D-25 | Local retry/Checkpoint ownership | Control plane handles global authorization and recovery; NeoTask handles local execution retry and checkpoint | Avoids two sets of retry/checkpoint overwriting each other |
| D-26 | Control channel | Cancel/pause/resume carry assignment_id + fencing_token | Prevents old instructions affecting new authorizations |
| D-27 | Cross-repository version gating | NeoFlow/NeoTask/Contracts versions pinned, CI runs real cross-repository tests | Prevents passing only under single-repository mocks |
| D-28 | Contract gap handling | Release contract increments first, then implement checkpoint/recovery/control/lease-renewal capabilities | Prevents private field extension and version drift |

## 12. Borrowing from mature products and feature trade-offs

Evaluation principle: borrow "production-proven capabilities", not product forms; NeoFlow's mainline remains YAML + Shared Contracts + PostgreSQL authoritative state + Redis transport/cache. The table below is based on public product materials and public 2026 evaluations; specific capabilities follow each product's official documentation.

| Product/category | Borrowable capabilities | NeoFlow trade-off | Version |
|---|---|---|---|
| Temporal | Durable execution, event history, deterministic replay, Worker Versioning, Schedules, Signals/Updates, Continue-as-New | Borrow event history, execution version pinning, persistent timers, and run replay; do not make code-defined workflows the main entry | v0.4 ~ v1.0 |
| Apache Airflow | Cron, backfill/replay, catch-up, SLA, Assets data triggers, Dynamic Task Mapping, Pools, Deferrable Operators | Borrow scheduled/asset triggers, backfill, SLA, dynamic fan-out, pooled concurrency, and long waits; do not adopt Python-only DAG | v0.5 ~ v1.0 |
| Kestra | Declarative YAML, triggers, namespaces, backfill, plugins | Validate the YAML-first direction; borrow triggers, namespaces/tenants, backfill | v0.5 ~ v1.0 |
| Dagster | Assets/partitions, lineage, data quality, freshness | Borrow partition backfill, Artifact lineage, freshness/SLA checks; do not build a full data asset catalog | v1.x |
| Prefect | Dynamic flows, retry, caching, concurrency limits, Work Pool, manual approval | Borrow concurrency limits, idempotent caching, Worker/capability pools, manual approval | v0.5 ~ v1.0 |
| Argo Workflows | Container-native DAG, suspend/resume, Exit Handler, Synchronization (Mutex/Semaphore), Memoization, Artifact, Cron, TTL/GC | Borrow cleanup hooks, cross-run synchronization, result caching, pause/resume, Artifact, and Cron; do not bind to Kubernetes | v0.4 ~ v1.0 |
| AWS Step Functions | Choice/Map/Wait, Activity Heartbeat, Standard/Express | Borrow conditions, dynamic Map, durable waits, and heartbeat semantics; do not bind to AWS | v0.4 ~ v0.5 |
| Netflix Conductor | Dynamic Fork, Isolation Group, Rate Limit, Task Domain | Borrow isolation groups, rate limiting, and dynamic branching; do not introduce its JSON DSL | v0.9 ~ v1.x |
| Camunda / Zeebe | Human tasks, message/signal correlation, Incident, DMN, definition versions | Borrow human tasks, message correlation, Incident management, and decision tables | v0.4 ~ v1.0 |
| DolphinScheduler | Visual DAG, multi-tenancy, backfill, SLA, Worker grouping, permissions | Borrow multi-tenancy, Worker grouping, backfill, SLA; visualization goes to 2.0 | v1.0 / v2.0 |
| n8n / Dify / Windmill | Visual canvas, templates, node library, debugging, run history, sub-flows | Borrow the 2.0 canvas, templates, debugging/replay, AI-assisted drafts; do not build arbitrary script nodes or a connector marketplace | v2.0 |
| DataWorks / SchedulerX | AI diagnostics, batch rerun, baseline/SLA, instance diagnostics | Borrow the Recovery Advisor, batch operations, SLA/baseline; AI holds no execution authorization | v0.5 ~ v1.0 |
| OpenLineage | Job/Run/Dataset lineage event model | Use as an exchange format reference for Artifact lineage; do not build a full data platform | v1.x |
| OpenTelemetry | Trace/Metrics/Logs semantic conventions and cross-service propagation | Use as the unified observability standard across Outbox, Redis, NeoTask, and Agent calls | v0.5 ~ v0.9 |
| OPA / SPIFFE | Policy as code, workload identity | Unify admission, quotas, recovery autonomy, and zero-trust identity | v0.9 |

### 12.1 Recommended for direct inclusion in versions

| Version | New capabilities |
|---|---|
| v0.2.1 (merged into v0.3) | NeoTask 2.0 `neotask[flow]` optional adapter layer, assignment/task and progress/result mapping, real two-instance closure, cross-repository CI with pinned three-repository versions |
| v0.3 | Sandbox policy pass-through and scheduling admission, fail-closed when no sandbox instance is available, execution proof validation and audit (isolated runtime deferred); Lease renewal/active expiry, cancel/pause control channel, Recovery and manual closure, contract 0.4.0 |
| v0.4 | Run input, node input/output, result persistence, Artifact references, run event history, persistent timers, Incident/DLQ replay, Worker/task versions, node result cache |
| v0.5 | Conditional edges, `ANY_SUCCESS`/`N_OF_M`, dynamic fan-out, sub-workflows, synchronization primitives, Exit Handler; Cron/event/asset triggers, parameterized runs, scheduled pause, backfill; human task forms and message correlation; initial OpenAPI/CLI; OTel Trace baseline |
| v0.9 | WFQ/DRF fair scheduling, hierarchical quotas, priority aging, isolation groups, GPU/VRAM resource model, admission and backpressure; OIDC/JWT, mTLS/SPIFFE, RBAC/ABAC, OPA/CEL; OpenTelemetry metrics/Trace, SLO; OpenAPI 3.1 and multi-language SDKs |
| v1.0 | Backfill/replay/catch-up; SLA/baseline alerting; multi-tenancy and quotas; Worker/capability pools; batch rerun and cancel; Artifact lineage; run replay and rerun from failed node; Webhook subscriptions; data retention, PITR, and archiving; LLM/compute cost governance |
| v1.x | Partition backfill, dynamic fan-out enhancements, cross-workflow triggers, cost awareness, multi-cluster, plugin SDK, Worker SDK; Saga compensation; Agent quality gates; A2A northbound adapter (on demand) |
| v2.0 | Canvas, templates/node library, AI-assisted draft generation, single-step debugging, run replay, collaboration and permissions |

### 12.2 Explicitly not copied

- Do not make Temporal-style code workflows the main entry; YAML is the orchestration entry, and code exists only in the NeoTask/Agent execution plane.
- Do not build a Dagster-style full data asset platform; keep only Artifact references and necessary lineage.
- Do not open arbitrary script nodes; nodes must map to controlled taskTypes and contracts.
- Do not pursue an n8n-style connector marketplace; cross-system integration is handled by NeoTask/Agent.
- Do not maintain multiple transport stacks in parallel; Redis is the default and sole mainline, and MQ/RPC is expanded only on demand.
- Do not introduce A2A/MCP into the internal control chain; A2A serves only northbound interoperability, and MCP belongs to the execution plane.
- Do not promise Exactly-once; continue with At-least-once + idempotency + reconciliation.

## 13. Relationship to existing documents

- `docs/development-plan.md`: Task numbers and phase definitions for NF-000 ~ NF-252 remain stable; Phase 25 is the 2026-12-05 addendum, and existing tasks are not renumbered. This file provides the external version mapping.
- `docs/compatibility-matrix.md`: NeoFlow × NeoTask × Shared Contracts compatibility matrix and release gate.
- `docs/orchestrator-evolution.md`: The earlier standalone orchestration service draft that treated "Redis as the sole state authority" has been superseded by this roadmap; Redis retains only the transport/cache role.
- [architecture.md](architecture.md): The layering and port principles remain in effect.
- [database.md](database.md): PostgreSQL authoritative storage, Outbox, and concurrency control remain in effect.

## 14. Next steps

1. Confirm the default decisions D-01 ~ D-28 in Section 11, especially the NeoTask integration form, cross-plane protocol, task_id/attempt mapping, and control channel.
2. NeoFlow v0.3.0 and patch v0.3.1 are released; complete the release closure of NeoTask 2.0.0 (version numbers, tags, and Releases are confirmed by the release process), keeping the compatibility gate and cross-repo CI green before release.
3. Establish the acceptance baseline per the four hard gates in Section 10.1; do not promote to 1.0 until they are satisfied.
4. Move to v0.4: complete run input/output, result persistence, run event history, persistent timers, Incident/DLQ replay, and Worker/task version compatibility.
5. Continue on the Shared Contracts 0.4.0 baseline: publish contract increments and the NeoTask profile before implementing either side; upgrade profiles and Fixtures in sync.
6. Keep using pinned three-repository cross-repo CI, the six-node two-process DAG, and the six-scenario fault matrix as release gates; include new capabilities in acceptance.
7. Advance the sandbox execution runtime as a companion component or a later version; keep `sandbox_policy` fail-closed in the meantime.
8. Advance one task at a time per AGENTS.md; do not run multiple Phases in parallel.

---

**This document is a version plan and does not replace Shared Contracts, the development plan, or architectural constraints.**
