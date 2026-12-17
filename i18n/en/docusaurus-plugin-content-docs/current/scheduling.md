---
sidebar_label: Scheduling and Dispatch
description: NeoFlow READY queue, priority, Worker capability/capacity/sandbox matching, dispatch transaction, accept timeout, and retry backoff.
---

# Scheduling and Dispatch

The scheduler does one thing: match `READY` nodes to Workers that satisfy the constraints and, within the same transaction, create an execution assignment and an Outbox message. It does not advance the DAG, execute tasks, or modify business results.

## Use Cases

- Understand READY queue priority ordering and dispatch order.
- Understand the hard matching conditions (run state, valid registration, capability, sandbox, capacity) and the selection strategy.
- Troubleshoot common "node not dispatched" causes.

## 1. Default Parameters

| Parameter | Default | Purpose |
|---|---|---|
| Scheduling interval | 1s | Background `DispatchOnce` polling frequency |
| Per-batch scan | 50 | Maximum READY nodes processed per round |
| Per-Worker concurrency | 1 | Maximum active assignments each Worker may hold at once |
| Lease TTL | 5m | Initial lease validity for a new assignment |
| Accept timeout | 1m | Deadline for waiting for the Worker ACK after dispatch |
| Default task timeout | 10m | Execution limit when a node does not declare `timeout` |
| Worker snapshot cache | 5s | Cache duration for the scheduling view, reducing repeated queries |

These parameters are currently provided by code defaults and are not yet exposed as environment variables; changing them requires adjusting the scheduler options and rebuilding.

## 2. READY Queue and Priority

A node enters `READY` after all upstream nodes succeed and its retry backoff window has elapsed. Scheduling selects in the following order:

1. `priority` ascending (`0` highest, `100` lowest).
2. Within the same priority, `available_at` (dispatchable time) ascending.
3. Then by a stable identifier to keep behavior reproducible across replicas.

The run snapshot stores node priority, so later definition changes do not alter the order of an already-started run.

## 3. Worker Matching Hard Conditions

A candidate Worker must satisfy all of the following:

| Condition | Description |
|---|---|
| Run state | The owning Run is `RUNNING` |
| Worker state | `READY` or `BUSY`; `DRAINING`, `UNAVAILABLE`, and `STOPPED` accept no work |
| Valid registration | Heartbeat has not expired, and `ExpiresAt` is later than the current time |
| Capability match | The capability advertisement includes the node's `taskType`; if the node declares `agent`, the Agent ID must also match |
| Sandbox match | When the node has a `sandboxPolicy`, the Worker's `sandbox_support` must cover isolation strength, network, file system, credentials, and resource limits |
| Capacity | `max(active assignments in database, active+queued reported by heartbeat)` is below the per-Worker concurrency limit |

When there is no candidate, the node remains `READY` and is retried in the next round; it is never marked as failed.

## 4. Selection Strategy

Among Workers that satisfy the hard conditions:

1. Choose the one with the lowest current load.
2. If loads are equal, prefer `READY` over `BUSY`.
3. If still equal, order by `worker_instance_id` lexicographically to guarantee determinism.

Capacity is computed as the greater of the active assignment count in the database and the load reported by the Worker heartbeat, avoiding oversubscription caused by "database released but instance still busy" or "delayed instance reporting".

## 5. Dispatch Transaction

A single dispatch completes within one database transaction:

1. Re-read the node and confirm it is still `READY` and the Run is still `RUNNING`.
2. The node enters `RUNNING` and `attempt` is incremented by one.
3. Atomically increment `fencing_counters` to obtain a new FencingToken.
4. Create the Assignment and Lease (`PENDING` / `ACTIVE`).
5. Write an `execution.assign` Outbox message targeted at the destination Worker.
6. After commit, the Outbox delivers it to Redis Streams.

If any step fails, the whole transaction rolls back; there is never a half-state such as "node is RUNNING but has no assignment" or "assignment created but node not updated".

## 6. Accept, Reject, and Timeout

- After the Worker accepts, the Assignment enters `ACCEPTED` and the Lease stays `ACTIVE`.
- After the Worker rejects, the Assignment enters `REJECTED` and the node is handled per its retry policy.
- If not acknowledged by `accept_deadline_at`, the Assignment enters `EXPIRED`, the Lease expires, and the node returns to `READY` for re-matching.
- An accept timeout is not a task failure; a run terminates only when attempts are exhausted or execution fails.

## 7. Retry and Backoff

| Trigger | Handling |
|---|---|
| Worker rejects | The node returns to `READY` within the remaining attempts and waits per its backoff |
| Lease expires | The node returns to `READY` and is re-dispatched after backoff; the run fails if the quota is exhausted |
| Execution fails | After result validation passes, `maxAttempts` decides whether to re-queue or fail |
| Node times out | The node enters `TIMED_OUT` and the run terminates; no unbounded retries |
| Heartbeat lost | Mark the Worker `UNAVAILABLE` and make a recovery decision for already-accepted assignments |

A retry creates a new Assignment, Lease, and higher FencingToken; results from the old generation never overwrite a newer execution.

## 8. Observability and Troubleshooting

- Logs: `nodes assigned`, `sandbox admission denied`, `assignments expired before acknowledgement`, `stale leases expired`.
- Metrics: `/metrics` currently covers Outbox delivery; scheduling/backlog metrics are deferred to later versions.
- Common "node not dispatched" causes:
  1. No Worker registered, or the heartbeat has expired.
  2. The capability advertisement lacks the `taskType`, or the Agent does not match.
  3. Sandbox capability does not cover the policy.
  4. Capacity is full (database assignments or heartbeat load).
  5. The node is still within its backoff window.

## Notes and Recommendations

- Scheduling parameters are currently code defaults and not yet exposed as environment variables; changing them requires adjusting scheduler options and rebuilding.
- With no candidate Worker, the node stays `READY` and is retried next round; it is never marked as failed.
- Capacity uses the greater of the database active-assignment count and the heartbeat-reported load to avoid oversubscription.
- A dispatch completes within a single transaction; if any step fails the whole transaction rolls back and no half-state occurs.
- An accept timeout is not a task failure; a run terminates only when attempts are exhausted or execution fails.
- Node priority is frozen into the run snapshot at start time; later definition changes do not affect an already-started run.

Related: [Workflow Definition](workflow-definition.md), [Execution Assignment](execution-authorization.md), [Operations Manual](operations.md).
