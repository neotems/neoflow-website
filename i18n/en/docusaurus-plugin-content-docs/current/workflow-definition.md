---
sidebar_label: Workflow Definition
description: NeoFlow YAML definition structure, node fields, DAG rules, version freezing, validation error codes, and a complete example.
---

# Workflow Definition

NeoFlow uses a `neoflow.io/v1alpha1` YAML document as its single orchestration entry point. After strict parsing and semantic validation, a definition is converted into an immutable DAG; invalid documents are rejected at the entry point, so ambiguity is never deferred to runtime.

## Use Cases

- Author a strictly validated `neoflow.io/v1alpha1` YAML definition as the single orchestration entry point.
- Manage definition version publishing and immutability without affecting already-started runs.
- Use the stable error codes to locate the cause of a definition validation failure.

## 1. Document Structure

```yaml
apiVersion: neoflow.io/v1alpha1
kind: Workflow
metadata:
  name: demo
  version: 1
spec:
  nodes:
    - id: fetch
      taskType: http.fetch
      agent: fetcher
      priority: 10
      timeout: 2m
      retry:
        maxAttempts: 3
        backoff: 5s
  edges:
    - from: START
      to: fetch
    - from: fetch
      to: END
```

| Field | Required | Rule |
|---|---|---|
| `apiVersion` | Yes | Currently only `neoflow.io/v1alpha1` is accepted |
| `kind` | Yes | Currently only `Workflow` is accepted |
| `metadata.name` | Yes | Non-empty, at most 256 characters; on publish the name must match the existing Workflow |
| `metadata.version` | Yes | `>= 1`; published versions of the same Workflow must increase monotonically |
| `spec.nodes` | Yes | List of nodes; node `id` values must be unique |
| `spec.edges` | Yes | List of directed edges; endpoints must be `START`, `END`, or a declared node |

YAML uses strict field validation: unknown fields are reported as errors so that typos are never silently ignored. Definition document size and request body limits are enforced by the API layer (exceeding them returns `413`).

## 2. Node Fields

| Field | Type | Default | Description |
|---|---|---|---|
| `id` | string | — | Unique node identifier; must not conflict with `START` / `END` |
| `taskType` | string | — | Task type; matched against Worker capability advertisements during scheduling |
| `agent` | string | empty | Optional Agent constraint; when empty, matches any Agent with the capability |
| `priority` | int | `50` | `0` is highest and `100` is lowest; affects the READY queue and dispatch order |
| `timeout` | duration | global default `10m` | Node execution timeout; must be a positive duration |
| `retry.maxAttempts` | int | `1` | `1`–`10`; `1` means no automatic retry |
| `retry.backoff` | duration | `0s` | Backoff time before a failed node is re-queued; must not be negative |
| `join` | enum | `ALL` | v0.1 supports `ALL` only; conditional joins are deferred to later versions |
| `executionTrust` | enum | empty/`TRUSTED` | `UNTRUSTED` requires `sandboxPolicy` to be declared as well |
| `sandboxPolicy` | object | empty | Sandbox isolation requirements, see [Sandbox and Execution Proof](sandbox.md) |

Node priority is frozen into the node execution snapshot when the run starts; later definition changes do not affect already-started runs.

## 3. Edge and DAG Rules

- Nodes must be reachable from `START` and must be able to reach `END`; isolated nodes are rejected.
- Self-loops and duplicate edges are forbidden; the graph must be acyclic.
- A node may fan out to multiple downstream nodes and may wait for multiple upstream nodes to join.
- The default join is `ALL`: a node enters `READY` only after all upstream nodes succeed.
- `condition` on edges is not supported in v0.1 and declaring it returns `field_unsupported`; conditional branches fall under the v0.5 scope.
- `join` accepts only `ALL`; other policies return `join_policy_unsupported`.

An invalid DAG never enters scheduling; even if written directly through the API, it is rejected by definition validation before execution.

## 4. Versions and Immutability

1. Creating a Workflow submits its first definition version.
2. When publishing a new version, `metadata.version` must be higher than the current version, and `metadata.name` must match the existing Workflow.
3. Definition versions are append-only and never modified; starting a run freezes the version number and DAG snapshot in effect at that time.
4. A Workflow has at most one active run at a time; a new run must wait for or cancel the current run.
5. Concurrent publishing of the same version returns `409` due to optimistic locking or a unique constraint.

## 5. Validation Flow and Error Codes

`neoflow validate` and the create/publish endpoints use the same parser:

1. YAML syntax and strict fields.
2. `apiVersion` / `kind`.
3. Name and version.
4. Node fields, priority, timeout, retry, and sandbox combinations.
5. Edge endpoints, duplicates, self-loops, cycles, and reachability.

Common stable error codes:

| Error code | Scenario |
|---|---|
| `yaml_empty` / `yaml_invalid` | Document is empty or YAML syntax is invalid |
| `api_version_unsupported` / `kind_unsupported` | Version or resource type is unsupported |
| `name_empty` / `name_too_long` / `version_invalid` | Invalid metadata |
| `priority_invalid` | Priority is outside `0`–`100` |
| `timeout_invalid` | Timeout is not a positive duration |
| `retry_invalid` | Invalid attempt count or backoff |
| `sandbox_policy_invalid` | Invalid combination of trust level and sandbox policy |
| `join_policy_unsupported` / `field_unsupported` | Uses semantics not supported by the current version |
| `edge_endpoint_unknown` / `edge_duplicate` / `cycle_detected` | Invalid DAG structure |

`validate` always returns the issue list as structured JSON; create and publish return `422` when the definition is invalid.

## 6. Complete Example

```yaml
apiVersion: neoflow.io/v1alpha1
kind: Workflow
metadata:
  name: media-pipeline
  version: 3
spec:
  nodes:
    - id: plan
      taskType: media.plan
      agent: planner
      priority: 10
      timeout: 1m
      retry:
        maxAttempts: 3
        backoff: 2s
    - id: render
      taskType: media.render
      agent: renderer
      priority: 30
      timeout: 10m
      retry:
        maxAttempts: 2
        backoff: 10s
      executionTrust: UNTRUSTED
      sandboxPolicy:
        isolationLevel: CONTAINER
        network:
          mode: DENY_ALL
        fileSystem:
          mode: READ_ONLY_INPUTS
        secrets:
          mode: NONE
    - id: publish
      taskType: media.publish
      agent: publisher
      priority: 50
      timeout: 30s
  edges:
    - from: START
      to: plan
    - from: plan
      to: render
    - from: render
      to: publish
    - from: publish
      to: END
```

## 7. Currently Unsupported Semantics

The following capabilities are not silently ignored; they are either explicitly rejected or deferred to later versions:

- Node input/output mapping and result persistence (v0.4).
- Conditional edges, dynamic branches, loops, and sub-workflows (v0.5).
- Human waits and signal nodes (v0.5).
- Run-level parameters and template expressions.

For definition capability boundaries and version mapping, see [Roadmap](roadmap.md); field-level contracts defer to Shared Contracts.

## Notes and Recommendations

- YAML uses strict field validation and unknown fields are reported immediately, so typos are never silently ignored.
- An `UNTRUSTED` node must declare `sandboxPolicy` at the same time, otherwise it is rejected during definition validation (`sandbox_policy_invalid`).
- When publishing a new version, `metadata.version` must be higher than the current version and `metadata.name` must match the existing Workflow; a Workflow has at most one active run at a time.
- `condition` on edges and non-`ALL` `join` are unsupported in v0.1 and return stable error codes (`field_unsupported` / `join_policy_unsupported`).
- Definition versions are append-only and never modified; starting a run freezes the version number and DAG snapshot.
- Exceeding the definition document size or request body limit returns `413`.
