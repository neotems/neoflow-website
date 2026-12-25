---
sidebar_label: Recovery and reconciliation
description: Reconciliation flows after heartbeat loss, Lease expiry, and execution failure; the ReplaySafety decision matrix; automatic requeue and checkpoint recovery.
---

# Recovery and reconciliation

NeoFlow separates "failure detection" from "recovery decisions": heartbeat timeouts and Lease expiry are only signals. You must reconcile first, then decide whether to requeue based on ReplaySafety and execution state. Not every failure can be retried automatically.

## Use Cases

- Understand the separation between "failure detection" and "recovery decisions", and avoid treating heartbeat timeout or Lease expiry directly as failure.
- Use the ReplaySafety decision matrix to choose requeue, manual, or abort.
- Handle heartbeat-loss reconciliation, checkpoint recovery context, and execution state inventory reconciliation.

## 1. Failure signals

| Signal | Detection method | Counts as failure |
|---|---|---|
| Heartbeat timeout | Worker `ExpiresAt` expired | No; mark `UNAVAILABLE` and enter reconciliation |
| Accept timeout | No ACK by `accept_deadline_at` | No; revoke authorization and re-match |
| Lease expiry | `leases.expires_at` expired | No; requeue if budget remains, otherwise the run fails |
| Node timeout | Execution exceeds node/default timeout | Yes; node `TIMED_OUT` and the run terminates |
| Execution failure | Worker reports a failure result | Depends on attempt count and result |

## 2. Heartbeat-loss reconciliation

1. A background scan finds Workers with expired heartbeats, marks them `UNAVAILABLE`, and stops new dispatch.
2. Query authorizations for that Worker that are still `ACCEPTED`.
3. Generate a `WORKER_UNREACHABLE` recovery request for each authorization; the request ID is derived from `assignment_id`, making repeated reconciliation idempotent.
4. Process according to the decision matrix: requeue, manual, or abort.
5. Record a Recovery Record and a decision Outbox message.

Repeated scans do not create duplicate authorizations or generate new generations repeatedly.

## 3. ReplaySafety

Agents declare `replay_safety` in their capability advertisement:

| Value | Meaning | Automatic requeue |
|---|---|---|
| `SAFE` | Repeated execution produces no additional side effects | Allowed (other conditions still apply) |
| `CONDITIONAL` | Replay allowed only when additional conditions are met | Not automatic; escalate to manual |
| `UNSAFE` | Replay may produce non-rollbackable side effects | Forbidden; manual or abort |
| `UNKNOWN` | Not declared or undeterminable | Forbidden; treat as unknown |

When an Agent has multiple advertisements, the most conservative (most severe) value takes effect.

## 4. Decision matrix

| Condition | Decision | Status | Action |
|---|---|---|---|
| Run or Node already terminal | `ABORT` | `ABORTED` | No further recovery; record audit |
| `SAFE` + node still `RUNNING` + generation matches + attempts not exhausted + an available Worker exists | `REQUEUE` | `COMPLETED` | Revoke old authorization, node `READY`, create new Assignment/Lease/FencingToken |
| Other cases | `MANUAL` | `IN_PROGRESS` | Keep the audit record and wait for manual handling |

`REQUEUE` requires all of the following:

- Run is `RUNNING` and the node is `RUNNING`.
- The node's current FencingToken matches the old authorization.
- `attempt < maxAttempts`.
- The old Assignment is still active.
- After excluding the old authorization, a Worker that satisfies capability, capacity, sandbox, and health conditions still exists.
- The Agent's ReplaySafety is `SAFE`.

## 5. Automatic requeue transaction

Requeue happens within the caller's transaction:

1. Old Assignment `REVOKED`, Lease `REVOKED`.
2. Node returns to `READY`, the attempt count is unchanged, and the backoff time is recorded.
3. The scheduler immediately attempts dispatch; if no Worker is available, the node stays `READY` for subsequent polling.
4. The new authorization generates a higher FencingToken.
5. If an available checkpoint exists, dispatch `task.recovery_context` carrying the previous-generation execution/authorization and the checkpoint reference.

After the old Worker reconnects, results submitted with the old `execution_id` or old `fencing_token` are rejected.

## 6. Checkpoint recovery context

A requeue dispatch may carry:

| Field | Description |
|---|---|
| `checkpoint_id` | Most recent checkpoint reference |
| `execution_id` / `assignment_id` | The previous-generation execution and authorization that produced the checkpoint |
| `fencing_token` | The generation at the time the checkpoint was produced |
| `sequence` / `state_version` | Monotonic checkpoint sequence and state version |
| `resource` | Checkpoint resource reference; does not contain the content |
| `created_at` | Checkpoint creation time |

The execution plane may recover only from this reference and must not reuse the old authorization. Checkpoint reports must pass generation, Lease, run state, and monotonic sequence validation; conflicting or stale reports are reliably rejected.

## 7. Manual handling and audit

A `MANUAL` decision retains a Recovery Record containing:

- Reason (`WORKER_UNREACHABLE`, `LEASE_EXPIRED`, `ASSIGNMENT_TIMEOUT`, etc.)
- The previous-generation Assignment and FencingToken
- ReplaySafety
- Checkpoint reference (if any)
- Decision, status, and timestamp

Open `MANUAL` records can be inspected through the recovery API and closed with `REQUEUE` (revoke the old authorization and dispatch a new Assignment/FencingToken) or `ABORT` (fail-closed run termination and abort other open manual recoveries in the same run); repeating the same action is idempotent. The control plane provides no bypass to "force overwrite an old generation".

## 8. Execution state inventory reconciliation

After an instance re-registers or reconnects, NeoTask reports `execution.inventory.reported` via `in:runtime.inventory`:

- `inventory_id`: inventory snapshot identifier, used for idempotency and audit.
- `reported_at`: inventory generation time; the control plane only reconciles authorizations dispatched before this time.
- `executions[]`: local in-flight executions and terminal executions whose results are not yet confirmed, including `task_id`, `execution_id`, `assignment_id`, `fencing_token`, `state`, and an optional checkpoint.

The control plane compares each entry:

| Inventory case | Handling |
|---|---|
| Missing active authorization | Generate a recovery request; requeue automatically when `SAFE` and an available Worker exists, otherwise escalate to manual |
| Reported terminal state (`SUCCEEDED`/`FAILED`/`CANCELLED`) but no result on the control plane | Escalate to manual only; no automatic replay |
| `execution_id` or `fencing_token` does not match the authorization | Escalate to manual only; record the generation conflict |
| Unknown or old authorization in the inventory | Ignore and audit; do not re-grant execution rights |
| Authorization dispatched after the inventory was generated | Excluded from this missing-authorization check |

The reconciliation request ID is derived from `assignment_id` (`inventory-<assignment_id>`), so repeated inventories do not create duplicate authorizations or audit records. Terminal states and generation conflicts use `ForceManual` to skip automatic requeue, avoiding running a completed or suspicious execution again.

NeoTask 2.0 `neotask[flow]` reports execution inventory through `in:runtime.inventory`, and real NeoFlow 0.3 integration verified consumption and ACK.

## 9. Current boundaries

- Heartbeat loss, Lease expiry, execution failure, checkpoint, execution state inventory reconciliation, and manual recovery `REQUEUE`/`ABORT` closure are implemented.
- NeoTask 2.0 reports `execution-inventory`; real cross-plane integration, the six-node two-process DAG, and the six-scenario fault matrix passed.
- Automatic `RETRY` (distinct from `REQUEUE`) is not yet implemented; safe requeue currently uses `REQUEUE` uniformly.
- Event gap repair and run replay are planned for later versions; see the [roadmap](roadmap.md).

## Notes and Recommendations

- Automatic `REQUEUE` applies only when `SAFE`, the node is still `RUNNING`, the generation matches, attempts are not exhausted, and an available Worker exists; `CONDITIONAL` / `UNSAFE` / `UNKNOWN` escalate to manual or abort.
- Automatic `RETRY` is not yet implemented; safe requeue currently uses `REQUEUE` uniformly.
- Terminal executions and generation conflicts use `ForceManual` to skip automatic requeue, avoiding running a completed or suspicious execution again.
- After the old Worker reconnects, results submitted with an old `execution_id` or old `fencing_token` are rejected.
- The control plane provides no bypass to "force overwrite an old generation"; manual handling is completed through the recovery API with `REQUEUE` or `ABORT`.

Related: [Execution authorization](execution-authorization.md), [Transport and messaging](transport.md), [Operations manual](operations.md).
