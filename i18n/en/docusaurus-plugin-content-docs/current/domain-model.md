---
sidebar_label: Domain Model
description: NeoFlow identifiers, aggregate boundaries, domain events, and error semantics.
---

# Domain Model

**Version**: v1.0  
**Contract baseline**: HelpenX Shared Contracts 0.3.0

Cross-service fields follow Shared Contracts. This document describes NeoFlow's internal model and boundaries and does not duplicate the schema.

## Use Cases

- Distinguish Workflow, Run, Node Execution, Assignment, and other identifiers to avoid mixing them up.
- Understand aggregate boundaries and the "one transaction modifies only one aggregate" constraint.
- Understand domain events (written through the outbox) and error semantics, and map them to HTTP semantics correctly.

## 1. Identifiers

| Identifier | Meaning | Notes |
|---|---|---|
| `workflow_id` | Workflow definition identifier | Corresponds to `schemas/workflow/workflow-reference.schema.json` |
| `workflow_execution_id` | Workflow run instance | A new instance is created on every start |
| `node_id` | Node definition identifier | Stable identifier within the graph, not a runtime instance |
| `node_execution_id` | Node run instance | Stays unchanged within a recovery cycle; authorization may span multiple generations |
| `assignment_id` | A single execution authorization | Unique per assignment, not equivalent to a node |
| `lease_id` | Lease identifier | Bound to an Assignment |
| `recovery_id` | Recovery process identifier | One record per recovery decision |
| `instance_id` | NeoTask instance identifier | Monitoring granularity is the instance, not the service |
| `interaction_id` | Human interaction identifier | The full lifecycle of one human wait |
| `incident_id` | Incident identifier | Poison messages, non-replayable failures, or failures awaiting manual handling |
| `timer_id` | Persistent timer identifier | Timeouts, SLAs, delayed retries, and human waits |

Rules:

- Workflow ID, Execution ID, and Assignment ID must not be mixed.
- All cross-service identifiers follow the constraints of `common/identifier.schema.json`: opaque strings of 1–256 characters.
- Internal generation uses UUIDv7 to guarantee time ordering and global uniqueness.

## 2. Aggregate: Workflow (implemented)

`internal/domain/workflow` carries the Workflow lifecycle and definition version publication; definition content is persisted as immutable snapshots and does not enter the Workflow aggregate.

Fields:

| Field | Type | Notes |
|---|---|---|
| `ID` | string | Workflow definition identifier |
| `TenantID` | string | Tenant isolation dimension |
| `Name` | string | Display name, ≤256 runes |
| `DefinitionVersion` | string | Definition version |
| `Status` | `Status` | Lifecycle status |
| `Revision` | int64 | Optimistic concurrency version, starting at 1 |
| `CreatedAt` | time.Time | UTC |
| `UpdatedAt` | time.Time | UTC |

Invariants:

- `ID`, `TenantID`, `Name`, and `DefinitionVersion` are non-empty at construction.
- A new aggregate starts in `DRAFT` with `Revision = 1`.
- Each successful transition increments `Revision` by 1 and updates `UpdatedAt` to the current UTC time.
- A failed transition changes no fields.
- Terminal states cannot transition further.

There are only three mutation entry points: `New`, `TransitionTo`, and `PublishDefinition`. There is no path that assigns state directly.

`PublishDefinition` may only be called in `DRAFT` / `READY` state; it points `DefinitionVersion` to the new version and increments `Revision`. Running and terminal workflows reject publication, so that already-started execution instances are not affected.

## 3. Other aggregates and value objects

Implemented:

| Aggregate/Model | Key responsibilities | Association |
|---|---|---|
| Definition Version | Immutable definition snapshot (nodes and dependencies after YAML normalization) | workflow_id + version |
| WorkflowRun | Overall state of a run, current definition version, and revision | workflow_id |
| NodeExecution | Node run state, attempt count, FencingToken, priority/timeout/retry, available time, and progress | run_id |
| WorkerInstance | Runtime registration, heartbeat sequence, status, capability declaration, sandbox support, and load counts | worker_instance_id |
| Assignment | Execution authorization: target Worker, Task snapshot, accept deadline, trust/sandbox policy | node_execution_id |
| Lease | Authorization validity period, renewal count, and generation | assignment_id |
| LeaseRenewal | Idempotent record of renewal requests: request/approval expiry, renewal count, and response payload | assignment / lease |
| FencingCounter | Authorization generation, atomically incremented by the database | node_execution_id scope |
| Sandbox Policy / Support / Attestation | Trust level, sandbox policy, capabilities, and execution proof; value objects rather than aggregates | task / assignment / execution result |
| Checkpoint | Controlled reference to execution-plane persisted state; validates authorization generation, run generation, and monotonic sequence; does not contain checkpoint content | execution / assignment / node_execution |
| RecoveryRecord | Recovery request and decision audit; records reason, decision status, and old/new authorization generations | assignment / checkpoint |

Planned:

| Aggregate | Key responsibilities | Association |
|---|---|---|
| WorkflowRunInput | Run input parameter snapshot and Schema validation | workflow_run |
| NodeResult | Node result summary, Artifact references, size, and checksum information | node_execution |
| RunEvent | Append-only run event timeline for diagnostics, audit, and state rebuild | workflow_run |
| WorkflowTimer | Persistent timer: due time, type, target, and status | workflow_run / node_execution |
| Incident | Poison messages, non-replayable failures, and manual handling actions | workflow_run / node_execution |
| WorkerVersion | Worker implementation version, task type version, and compatibility matrix | worker_instance |
| PolicyDecision | Traces of policy engine admission/quota/recovery decisions | tenant / run / node_execution |
| HumanInteraction | Human interaction | node_execution |
| ArtifactRef | Artifact reference | node_execution |
| WorkerCapability / ResourceReport | Fine-grained capability and resource reports | worker_instance |

Aggregates in the planning stage are created when the corresponding Phase lands: invariants and the state machine are defined first, then persistence is implemented.

## 4. Aggregate boundaries

- **One transaction modifies only one aggregate**; cross-aggregate consistency is achieved through use-case orchestration and outbox events.
- NodeExecution does not embed an Assignment collection; Assignment exists independently with a `node_execution_id` foreign key, preventing unbounded aggregate growth.
- Lease and FencingToken are authoritative in NeoFlow; NeoTask holds only validating copies.
- The Workflow aggregate is unaware of the DAG structure; the DAG is an independent model in `domain/dag`.

## 5. Domain events

Implemented events are written through the outbox:

| Event type | Trigger | Payload |
|---|---|---|
| `workflow.created` | Created and entered READY | workflow_id, tenant_id, status |
| `workflow.started` | READY → RUNNING | workflow_id, tenant_id, status |
| `workflow.succeeded` | Run ended successfully | workflow_id, tenant_id, status |
| `workflow.failed` | Run ended in failure | workflow_id, tenant_id, status, rejection_code, reason |
| `workflow.cancelled` | → CANCELLED | workflow_id, tenant_id, status |
| `execution.assign` | Scheduler dispatches an execution authorization | Assignment, task, and lease snapshots, targeted at the Worker's topic |

`execution.assignment`, `execution.progress`, and `execution.result` are inbound protocol messages from NeoTask → NeoFlow, not domain events written by NeoFlow.

Planned internal events (from v0.4):

| Event type | Trigger | Purpose |
|---|---|---|
| `run.event.appended` | Run event written | Timeline projection and debugging |
| `timer.fired` | Persistent timer expires | Trigger timeout, SLA, or wake up a wait |
| `incident.opened` / `incident.resolved` | Incident state change | Alerting, manual handling, and audit |
| `policy.denied` | Policy engine rejects | Admission, quota, and recovery autonomy audit |

Event conventions:

- Event ID and message ID are generated by `IDGenerator`.
- `OccurredAt` uses UTC time from the injected clock.
- `SubjectType` / `SubjectID` point to the aggregate that produced the event.
- Payload is JSON with snake_case fields, consistent with contract naming.
- Events describe only committed facts and carry no intent that has not been persisted.

## 6. Error semantics

`application/ports` defines cross-implementation errors:

| Error | Meaning | Handling at upper layers |
|---|---|---|
| `ErrNotFound` | The aggregate does not exist or does not belong to the tenant | Return 404 |
| `ErrAlreadyExists` | Unique key conflict | Return a conflict or handle per idempotent semantics |
| `ErrRevisionConflict` | Optimistic lock failure | Re-read and retry, or return 409 |

Domain errors (such as illegal state transitions) are expressed by `statemachine.InvalidTransitionError`, which includes the entity, current state, and target state for easy diagnosis.

## Notes and Recommendations

- Never mix Workflow ID, Execution ID, and Assignment ID; cross-service identifiers follow the 1–256 character opaque string constraint of `common/identifier.schema.json`.
- One transaction modifies only one aggregate; cross-aggregate consistency is achieved through use-case orchestration and outbox events.
- The only mutation entry points are `New`, `TransitionTo`, and `PublishDefinition`; terminal states cannot transition again.
- `PublishDefinition` is allowed only in `DRAFT` / `READY`; running and terminal workflows reject publication.
- Events describe only committed facts and carry no intent that has not been persisted; Payload fields use snake_case consistent with contract naming.
