---
sidebar_label: Transport and Messaging
description: NeoFlow Transport port, Redis Streams layout, consumption semantics, execution control, checkpoints, and recovery messages.
---

# Transport Layer

**Version**: v1.2
**Status**: The Redis Streams adapter is implemented on the NeoFlow side; NeoTask 2.0 `neotask[flow]` provides four ports plus Redis Streams / HTTPS Webhook adapters, and has passed five real integration cases, a six-node two-process DAG cross-repo CI run, and a six-scenario cross-plane fault matrix. The current end-to-end path uses Redis Streams; HTTPS Webhook adapters require a compatible receiver, and NeoFlow currently has no Webhook ingress endpoint.
**Contract baseline**: HelpenX Shared Contracts 0.4.0
**Execution interface**: HEPX-SC-INT-002

## Use Cases

- Understand the physical Redis Streams key layout and the direction/purpose of each topic.
- Understand consumption semantics (at-least-once, Inbox deduplication, Pending reclamation, and dead letters).
- Plan the extension steps when adding an MQ, RPC, or HTTP adapter.

## 1. Boundaries

The transport layer only delivers encoded messages to the peer; it does not interpret business state.

- Port: `application/ports.Transport`; the application and domain do not depend on the Redis SDK.
- Adapter: `infrastructure/redisstream`, currently the only production adapter.
- Protocol structure: governed by the Shared Contracts Schema; Redis key names and consumer groups are deployment configuration.
- PostgreSQL is always the authority for control state; Redis only carries messages and never carries execution authorization.

When adding an MQ, RPC, or HTTP adapter, only the same port must be implemented; business use cases and message handling stay unchanged.

## 2. Port

```go
type Transport interface {
    Publish(ctx context.Context, topic string, envelope Envelope) error
    Subscribe(ctx context.Context, subscription Subscription, handler Handler) error
    Capabilities() Capabilities
    Close(ctx context.Context) error
}
```

`Envelope` contains `MessageID`, `Type`, `Subject`, `Payload`, and `Headers`. All business fields live in `Payload` and must pass Schema validation. `Capabilities` exposes ordering, delivery semantics, and maximum payload so scheduling policies can degrade gracefully.

## 3. Redis Streams Layout

Physical key: `{prefix}:{environment}:{topic}`.

| Topic | Stream key example | Direction | Current use |
|---|---|---|---|
| `in:runtime.register` | `neoflow:development:in:runtime.register` | NeoTask → NeoFlow | Runtime registration |
| `in:runtime.heartbeat` | `neoflow:development:in:runtime.heartbeat` | NeoTask → NeoFlow | Heartbeat and deregistration |
| `in:runtime.inventory` | `neoflow:development:in:runtime.inventory` | NeoTask → NeoFlow | Execution status inventory (execution.inventory.reported) |
| `out:heartbeat.acknowledgement` | `neoflow:development:out:heartbeat.acknowledgement` | NeoFlow → NeoTask | Heartbeat acknowledgement |
| `out:execution.assign.<worker_instance_id>` | `neoflow:development:out:execution.assign.w-1` | NeoFlow → Worker | Targeted execution authorization dispatch |
| `out:execution.control.<worker_instance_id>` | `neoflow:development:out:execution.control.w-1` | NeoFlow → Worker | Control commands such as cancel, carrying assignment_id + fencing_token |
| `in:execution.assignment` | `neoflow:development:in:execution.assignment` | Worker → NeoFlow | Authorization acceptance/rejection |
| `in:execution.progress` | `neoflow:development:in:execution.progress` | Worker → NeoFlow | Execution progress, stage, and messages |
| `in:execution.result` | `neoflow:development:in:execution.result` | Worker → NeoFlow | Success/failure results and sandbox proof |
| `in:execution.control` | `neoflow:development:in:execution.control` | Worker → NeoFlow | Control acknowledgement (control.acknowledgement) and final result (control.result) |
| `in:execution.checkpoint` | `neoflow:development:in:execution.checkpoint` | Worker → NeoFlow | Checkpoint reference reporting (execution.checkpoint.persisted) |
| `out:execution.checkpoint.acknowledgement.<worker_instance_id>` | `neoflow:development:out:execution.checkpoint.acknowledgement.w-1` | NeoFlow → Worker | Checkpoint acknowledgement (execution.checkpoint.acknowledged), accepted or rejected with a stable error |
| `in:execution.recovery` | `neoflow:development:in:execution.recovery` | Worker → NeoFlow | Recovery request (execution.recovery.requested) |
| `out:execution.recovery.decision.<worker_instance_id>` | `neoflow:development:out:execution.recovery.decision.w-1` | NeoFlow → Worker | Recovery decision (execution.recovery.decided / execution.recovery.aborted) |
| `in:execution.lease.renewal` | `neoflow:development:in:execution.lease.renewal` | Worker → NeoFlow | Lease renewal request (execution.lease.renewal) |
| `out:execution.lease.renew.<worker_instance_id>` | `neoflow:development:out:execution.lease.renew.w-1` | NeoFlow → Worker | Renewed Lease or stable error (execution.lease.renew) |
| `out:workflow.events` | `neoflow:development:out:workflow.events` | NeoFlow internal | Workflow state events |
| `dlq` | `neoflow:development:dlq` | NeoFlow internal | Redelivery exhausted or permanently invalid messages |

Stream entry fields:

| Field | Required | Description |
|---|---|---|
| `message_id` | Yes | Idempotency key; registration uses `registration_id`, heartbeat uses `heartbeat_id` |
| `message_type` | Yes | e.g. `runtime.register`, `runtime.heartbeat` |
| `subject` | No | Associated instance identifier |
| `payload` | Yes | Shared Contracts JSON document |
| `headers` | No | JSON object carrying transport metadata such as Trace |

## 4. Consumption Semantics

1. `XGROUP CREATE` starts from `0`, so backlog messages can be consumed after startup.
2. `XREADGROUP` performs blocking reads and processes messages after a successful read.
3. `XACK` only after successful processing; business failures stay in the Pending List awaiting redelivery.
4. Pending entries idle longer than `claim_min_idle` are reclaimed by `XAUTOCLAIM`.
5. Once deliveries exceed `max_deliveries`, messages move to the dead letter stream; `ErrInvalidMessage` goes to dead letter immediately.
6. After successful consumption, messages are written to `inbox_messages` and deduplicated by `message_id`; failed messages are not written to Inbox.

Delivery semantics are **at-least-once** with no ordering guarantee. Business processing must be idempotent: registration is idempotent by `registration_id`, heartbeats discard older messages by monotonic `sequence`, progress discards older values by `sequence`, and assignment acknowledgements and results reject stale messages by `assignment_id` / FencingToken.

## 5. Registration and Heartbeat Flow

Registration and heartbeats are sent by the execution-plane adapter; NeoTask 2.0 `neotask[flow]` connects through the Redis Streams adapter. NeoTask 1.x does not connect to the control plane (its local `task.*` wire protocol is not equivalent to Shared Contracts).

```mermaid
sequenceDiagram
    participant NT as NeoTask 2.0 neotask[flow]
    participant R as Redis Streams
    participant NF as NeoFlow
    NT->>R: XADD in:runtime.register
    R->>NF: XREADGROUP
    NF->>NF: Validate schema, register instance, write Inbox, XACK
    loop Periodic heartbeat
        NT->>R: XADD in:runtime.heartbeat
        R->>NF: XREADGROUP
        NF->>NF: Validate registration and sequence, update instance
        NF->>R: XADD out:heartbeat.acknowledgement
        NF->>NF: Write Inbox, XACK
    end
```

Registration has no dedicated response; the execution plane confirms whether registration took effect through `RECEIVED` / `REJECTED` in subsequent heartbeats. If a heartbeat `sequence` is not greater than the already-processed value, state is not updated, but `RECEIVED` is still returned.

## 6. Configuration

| Variable | Default | Description |
|---|---|---|
| `NEOFLOW_REDIS_URL` | empty | `redis://` or `rediss://`; transport is disabled when empty |
| `NEOFLOW_REDIS_PREFIX` | `neoflow` | Key prefix |
| `NEOFLOW_REDIS_CONSUMER_GROUP` | `neoflow` | Consumer group name |
| `NEOFLOW_REDIS_CONSUMER_NAME` | hostname-process ID | Consumer name; must be unique in multi-replica deployments |
| `NEOFLOW_REDIS_POOL_SIZE` | `10` | Connection pool size |
| `NEOFLOW_REDIS_CLAIM_MIN_IDLE` | `30s` | Idle threshold for Pending reclamation |
| `NEOFLOW_REDIS_READ_BLOCK` | `5s` | Blocking read duration |
| `NEOFLOW_REDIS_STREAM_MAX_LEN` | `10000` | Approximate maximum Stream length |
| `NEOFLOW_REDIS_DELIVERY_BATCH` | `16` | Read/reclaim batch size per iteration |
| `NEOFLOW_REDIS_MAX_DELIVERIES` | `5` | Messages beyond this go to the dead letter stream |

:::warning Redis transport requires a database
Enabling the Redis transport requires `NEOFLOW_DB_DSN` as well, because instance registration and Inbox deduplication depend on PostgreSQL. Redis connectivity is part of `/readyz`; when Redis is unavailable the process does not exit, the consumption loop reconnects with backoff, and consumption resumes after recovery.
:::

## 7. Adding Other Transports
1. Add an adapter under `internal/infrastructure/` and implement `ports.Transport`.
2. Keep `Envelope` and Shared Contracts unchanged; only map logical topics to physical resources.
3. Select the adapter through configuration; never branch on adapter type inside application services.
4. Reuse `messaging.WithInbox` and business Handlers to keep idempotent semantics consistent.
5. Use the same consistency test suite: duplicate delivery, lost ACK, retries, dead letter, close and reconnect.

## 8. Cross-Plane Integration and Current Gaps

- **NeoTask integration complete**: NeoTask 2.0 provides four ports (task inbound, event outbound, instance registry, execution coordination) through the optional `neotask[flow]` subpackage and connects to Shared Contracts through Redis Streams and HTTPS Webhook adapters; NeoTask 1.x remains an independent task queue and does not connect to the control plane.
- **HTTPS Webhook**: NeoTask 2.0 provides `WebhookEventSink` / `WebhookInstanceRegistry` outbound adapters (TLS verification, SSRF protection, credentials kept out of payloads); NeoFlow currently has no Webhook ingress endpoint, end-to-end deployments use Redis Streams, and Webhook use requires a custom compatible receiver.
- **Capability Advertisement as a separate message**: the contract message catalog has no corresponding message type yet, so it is not implemented.
- **Lease renewal**: `in:execution.lease.renewal` validates the lease, assignment, FencingToken, and Worker; after approval it extends the Lease by the maximum renewal window, `renewal_id` is idempotent, and the response `execution.lease.renew` is a targeted receipt. The contract request message type was released with Shared Contracts 0.4.0.
- **Cancel/pause/resume control channel**: CANCEL/PAUSE/RESUME commands carry `apply_deadline_at`; ACKs/results are written to control_requests. If PAUSE/RESUME is rejected, fails, or exceeds the effective deadline, the control plane terminates the run fail-closed so it does not linger in an inconsistent PAUSING/RUNNING state; after the PAUSE result completes, the run enters PAUSED.
- **Checkpoint report/acknowledgement**: `in:execution.checkpoint` consumes checkpoint references and validates authorization generation, lease, run generation, and monotonic sequence while managing the ACTIVE/SUPERSEDED/EXPIRED lifecycle; acknowledgements are sent as targeted receipts through Outbox, and repeated reports return the same conclusion. Stable rejection codes: `EXECUTION_MISMATCH`, `FENCING_TOKEN_MISMATCH`, `ASSIGNMENT_NOT_ACTIVE`, `LEASE_EXPIRED`, `EXECUTION_NOT_RUNNING`, `CHECKPOINT_CONFLICT`, `CHECKPOINT_STALE`. The `task.recovery_context` of redispatch carries the latest ACTIVE checkpoint reference.
- **Recovery request/decision**: `in:execution.recovery` records recovery requests, ReplaySafety, and audit records; terminal executions return `ABORT`; when the Agent declares `SAFE`, attempts are not exhausted, and a Worker is available, the old authorization is revoked, the node returns to READY, a new Assignment/FencingToken is created, and `REQUEUE` with the new generation is returned; otherwise it transitions safely to `MANUAL`, and the decision is dispatched as a targeted message through Outbox. Open `MANUAL` records can be resolved manually with `REQUEUE` or `ABORT` through the recovery query and resolution API.
- **Heartbeat expiry reconciliation**: after a Worker heartbeat expires, the Worker is marked `UNAVAILABLE` and a `WORKER_UNREACHABLE` recovery decision is initiated for each accepted authorization; when SAFE and a Worker is available, it is requeued automatically, otherwise it goes to manual handling. The request identity is derived from the authorization, and repeated reconciliation reuses the existing record.
- **Execution inventory reconciliation**: consumes `in:runtime.inventory` and compares the Worker's local in-flight/unacknowledged terminal executions against active authorizations. Authorizations missing from the inventory are requeued or escalated to manual handling according to ReplaySafety; terminal, generation, or checkpoint conflicts only escalate to manual handling and are never replayed automatically. NeoTask 2.0 reports inventory and passed real integration.
- **Instance health**: after heartbeat expiry the instance is marked `UNAVAILABLE` and receives no new dispatches; it recovers after re-registration and a new heartbeat. Cleanup of active authorizations is still handled by the Lease expiry scan.
- **Worker/Task versions**: heartbeats and results do not yet carry worker_version/task_type_version; v0.4.
- **Outbox Dispatcher**: currently a single control plane polls and dispatches; multi-instance preemption requires row-level locking or an ownership lease.
- **Redis cache layer**: heartbeat/capability snapshots are currently in-process TTL caches; Redis caching is not yet integrated.

## Notes and Recommendations

- The transport layer only delivers encoded messages and does not interpret business state; PostgreSQL is always the authority for control state, and Redis only carries messages.
- Delivery semantics are at-least-once with no ordering guarantee; business processing must be idempotent.
- Enabling the Redis transport requires `NEOFLOW_DB_DSN` as well; when Redis is unavailable the process does not exit and the consumption loop reconnects with backoff.
- The consumer name must be unique in multi-replica deployments.
- All business fields live in `Payload` and must pass Schema validation; when adding a transport, never branch on adapter type inside application services.
