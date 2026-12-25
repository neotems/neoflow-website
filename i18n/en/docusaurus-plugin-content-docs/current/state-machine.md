---
sidebar_label: State Machine
description: State transitions, rejection conditions, and modeling steps for Workflow, Run, Node Execution, and Assignment.
---

# State Machine

**Version**: v1.1

All lifecycle state changes in NeoFlow must be validated by the state machine. Updating database fields directly to bypass the state machine is prohibited.

## Use Cases

- Understand the state transitions and terminal states of Workflow, Run, NodeExecution, and Assignment.
- Model states and transition tables for a new entity following the "adding a state machine" steps.
- Understand how a legal transition is persisted in coordination with revision-based optimistic locking and outbox events.

## 1. Generic state machine

`internal/domain/statemachine` provides a generic implementation:

```go
type Machine[S comparable] struct { ... }

func New[S comparable](entity string, transitions []Transition[S]) (*Machine[S], error)
func (m *Machine[S]) CanTransition(from, to S) bool
func (m *Machine[S]) Ensure(from, to S) error
```

Constraints:

- `New` returns an error when the entity name is empty, the transition list is empty, `from == to`, or the same state pair is defined more than once.
- `Ensure` returns `*InvalidTransitionError{Entity, From, To}`, allowing callers to distinguish business errors from system errors.
- Self-transitions are prohibited; scenarios that need to record duplicate operations are handled as idempotent by the upper layer without introducing state changes.

## 2. Workflow states

`internal/domain/workflow/status.go` defines:

| State | Meaning | Terminal |
|---|---|---|
| `DRAFT` | Created but not ready | No |
| `READY` | Startable | No |
| `RUNNING` | Running | No |
| `PAUSING` | Pausing in progress | No |
| `PAUSED` | Paused | No |
| `CANCELLING` | Cancelling in progress | No |
| `CANCELLED` | Cancelled | Yes |
| `SUCCEEDED` | Ended successfully | Yes |
| `FAILED` | Ended in failure | Yes |
| `TIMED_OUT` | Ended by timeout | Yes |

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> READY
    DRAFT --> CANCELLED
    READY --> RUNNING
    READY --> CANCELLED
    RUNNING --> PAUSING
    RUNNING --> CANCELLING
    RUNNING --> SUCCEEDED
    RUNNING --> FAILED
    RUNNING --> TIMED_OUT
    PAUSING --> PAUSED
    PAUSING --> CANCELLED
    PAUSING --> FAILED
    PAUSED --> RUNNING
    PAUSED --> CANCELLING
    CANCELLING --> CANCELLED
    CANCELLING --> FAILED
    CANCELLED --> [*]
    SUCCEEDED --> [*]
    FAILED --> [*]
    TIMED_OUT --> [*]
```

Rules:

- `DRAFT` appears only at construction; the create use case transitions to `READY` immediately after it completes.
- `PAUSING` / `CANCELLING` are intermediate states indicating that the command has been issued but the execution plane has not yet confirmed; they must not jump to any state other than a terminal state.
- When a PAUSE/RESUME control is rejected, fails, or exceeds `apply_deadline_at`, the control plane fails closed, sets the run to `FAILED`, revokes active authorizations, and cancels nodes that are not in a terminal state.
- Terminal states return true from `Terminal()`, and any transition returns `InvalidTransitionError`.
- `PAUSED` may only resume to `RUNNING` or move to `CANCELLING`.

## 3. Transitions and persistence

The full flow of a legal transition:

1. The domain layer's `TransitionTo` validates and returns the new state and the incremented `Revision`.
2. The application service calls the repository's `Update` with `expectedRevision`.
3. The repository updates with `WHERE id = ? AND tenant_id = ? AND revision = ?` and writes `revision = revision + 1`.
4. Outbox events are written in the same transaction.
5. If the affected row count is 0, `ErrRevisionConflict` is returned.
6. After commit, the dispatcher sends the outbox events asynchronously.

On an illegal transition or a concurrent conflict, no aggregate field is modified.

## 4. WorkflowRun state machine (implemented)

`internal/domain/execution` defines run states and transitions:

| Source state | Allowed targets |
|---|---|
| `RUNNING` | `PAUSING`, `CANCELLING`, `SUCCEEDED`, `FAILED`, `TIMED_OUT` |
| `PAUSING` | `PAUSED`, `CANCELLING`, `FAILED` |
| `PAUSED` | `RUNNING`, `CANCELLING` |
| `CANCELLING` | `CANCELLED`, `FAILED` |

Terminal states: `CANCELLED`, `SUCCEEDED`, `FAILED`, `TIMED_OUT`. Pause and resume are exposed through `POST /v1/workflows/{workflow_id}/runs/{run_id}/pause|resume`; a PAUSE enters `PAUSED` only after execution-plane confirmation.

## 5. NodeExecution state machine (implemented)

| Source state | Allowed targets |
|---|---|
| `PENDING` | `READY`, `CANCELLED` |
| `READY` | `RUNNING`, `CANCELLED` |
| `RUNNING` | `READY` (failed retry or redispatch after accept timeout), `SUCCEEDED`, `FAILED`, `CANCELLED`, `TIMED_OUT` |

Terminal states: `SUCCEEDED`, `FAILED`, `CANCELLED`, `TIMED_OUT`. `RUNNING → READY` is triggered only by the control plane when the authorization expires, execution fails, and retry attempts remain. The control-plane timeout scan sets `RUNNING` nodes that exceed the node or default timeout to `TIMED_OUT` and terminates the run; timing restarts after pause and resume.

## 6. Assignment and Lease states (implemented)

Assignment:

| Source state | Allowed targets | Trigger |
|---|---|---|
| `PENDING` | `ACCEPTED`, `REJECTED` | Worker acknowledgement |
| `PENDING` | `EXPIRED`, `REVOKED` | Accept timeout scan, control-plane revocation |
| `ACCEPTED` | `COMPLETED`, `REVOKED` | Execution ends, revocation |

Lease stays in sync with Assignment: `ACTIVE → EXPIRED` (completion or accept timeout), `ACTIVE → REVOKED` (revocation). An active Lease can be renewed within its window through `execution.lease.renewal`, with idempotent `renewal_id`.

## 7. Planned state machines

The following transition tables land in their corresponding Phase, with semantics governed by Shared Contracts:

| Entity | Source states | Notes |
|---|---|---|
| HumanInteraction | PENDING, SUBMITTED, TIMED_OUT, CANCELLED | Waiting for a human does not occupy a Worker |
| NodeExecution extension | WAITING_HUMAN, RECOVERING, RETRY_WAIT | Introduced with the human interaction and recovery phases |
| Assignment extension | SUPERSEDED | During recovery the old authorization is superseded by a new one |
| Incident | OPEN, ACKNOWLEDGED, RESOLVED, CANCELLED | Poison messages / non-replayable failures enter OPEN; the handling actions retry/skip/terminate must go through the state machine and be audited |
| WorkflowTimer | SCHEDULED, FIRED, CANCELLED | Expiry may fire only once; a cancelled timer must not wake the run again |
| WorkerVersion | ACTIVE, DRAINING, RETIRED | In-flight runs pin the version; DRAINING stops accepting new tasks, RETIRED no longer registers |

## 8. Steps for adding a state machine

1. Define the state enum and the `transitions` table in `domain/<entity>`.
2. Construct with `statemachine.New` and handle construction errors in a panic-free way (these are usually programming errors covered by tests).
3. Write at least one legal transition test and one illegal transition test for each state.
4. If the state is a cross-service shared enum, check the contract repository first; do not add values unilaterally.
5. Repository updates must carry a revision; unconditional overwrites are prohibited.

## Notes and Recommendations

- Bypassing the state machine by updating database fields directly is prohibited.
- Self-transitions are prohibited; scenarios that need to record duplicate operations are handled as idempotent by the upper layer without state changes.
- Terminal states cannot transition again; the `PAUSING` / `CANCELLING` intermediate states must not jump to any state other than a terminal state.
- Repository updates must carry a revision; unconditional overwrites are prohibited.
- For cross-service shared enums, check the contract repository first and do not add values unilaterally.
