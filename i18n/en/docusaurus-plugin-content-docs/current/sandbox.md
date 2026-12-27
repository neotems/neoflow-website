---
sidebar_label: Sandbox and attestation
description: Execution trust levels, sandbox policy fields, Worker capability declarations, admission filtering, and execution proof validation.
---

# Sandbox and execution proof

NeoFlow treats "untrusted content" as a first-class constraint: nodes declared `UNTRUSTED` must carry a sandbox policy, and scheduling only lands on Workers whose capabilities cover that policy; execution results must provide a matching proof, otherwise fail-closed.

## Use Cases

- Declare `UNTRUSTED` and carry a sandbox policy for nodes that process external files, model-generated code, or external tool output.
- Declare supported isolation, network, file system, credential, and resource limits via `sandbox_support` on Worker registration.
- Ensure, through scheduling admission and execution proof validation, that untrusted content only lands on Workers whose capabilities cover the policy.

## 1. Trust levels

| Value | Meaning | Policy requirement |
|---|---|---|
| Empty / `TRUSTED` | Trusted task | Sandbox policy may be omitted |
| `UNTRUSTED` | May process third-party files, model-generated code, or external tool output | Must declare `sandboxPolicy` |

An `UNTRUSTED` node without a policy is rejected during definition validation (`sandbox_policy_invalid`) and never enters scheduling.

## 2. Policy fields

```yaml
executionTrust: UNTRUSTED
sandboxPolicy:
  isolationLevel: CONTAINER
  network:
    mode: ALLOWLIST
    allowedHosts: ["api.example.com"]
  fileSystem:
    mode: READ_ONLY_INPUTS
  secrets:
    mode: TASK_SCOPED
  resourceLimits:
    cpuMillicores: 2000
    memoryBytes: 2147483648
    diskBytes: 10737418240
    maxProcesses: 64
    wallClockMs: 600000
  outputQuota:
    maxBytes: 104857600
    maxArtifacts: 16
```

| Field | Value | Description |
|---|---|---|
| `isolationLevel` | `PROCESS` / `CONTAINER` / `MICROVM` | Minimum isolation strength; Worker capability must meet or exceed it |
| `network.mode` | `DENY_ALL` / `ALLOWLIST` | `ALLOWLIST` must provide a non-empty `allowedHosts` |
| `fileSystem.mode` | `EPHEMERAL` / `READ_ONLY_INPUTS` | Read-only input files or an ephemeral file system |
| `secrets.mode` | `NONE` / `TASK_SCOPED` | Whether to inject task-scoped credentials |
| `resourceLimits` | CPU/memory/disk/process/wall-clock | Not declared means no additional limit |
| `outputQuota` | Byte count/artifact count | Limits the output size produced by untrusted content |

Values must be non-negative; once a policy is declared it is enforced, and the executor must not downgrade it.

## 3. Worker capability declaration

On registration, a Worker declares via `sandbox_support`:

- List of supported isolation strengths.
- Supported network modes and file system modes.
- Supported credential modes.
- Maximum acceptable resource limits.
- Runtime and version (optional).

Before dispatching, the scheduler checks the capability advertisement, sandbox support, capacity, and health status simultaneously; if any is unmet, it does not dispatch.

## 4. Admission flow

1. Definition validation: `UNTRUSTED` must have a policy and its fields must be valid.
2. Run snapshot: the policy and trust level are frozen into the node execution.
3. Scheduling filter: the Worker's sandbox support must cover the policy; when there is no match, the node stays `READY` and is never downgraded to an instance without sandbox support.
4. Authorization pass-through: the Assignment and Task carry fully identical `execution_trust` and `sandbox_policy`.
5. Result validation: the execution result carries `sandbox_attestation`; the control plane validates that the isolation strength is not downgraded and the policy digest matches.

When no sandbox instance is available, a `sandbox admission denied` log is recorded, and the node is not dispatched to an unsafe instance.

## 5. Execution proof validation

| Validation | Failure handling |
|---|---|
| Proof missing | Reject the result; the run fails with a stable rejection code |
| Isolation strength below requirement | Reject the result; downgrade retry forbidden |
| `policy_digest` does not match the dispatched policy | Reject the result and record a security anomaly |
| Proof does not match the authorization/task | Reject the result |

:::warning No automatic downgrade retry
A proof failure does not trigger an automatic fallback to "retry on a different Worker"; whether manual handling applies is determined by the run policy.
:::

## 6. Operational recommendations

- For tasks that process external files, model-generated code, or commands, start with `UNTRUSTED` + `CONTAINER` by default, and use `MICROVM` for high-risk scenarios.
- Network defaults to `DENY_ALL`; when external access is genuinely required, use a minimal host allowlist.
- Credentials default to `NONE`; use `TASK_SCOPED` when needed and do not inject long-lived global credentials.
- Set both resource and output quotas to prevent untrusted content from exhausting disk or producing oversized artifacts.
- When investigating missing dispatch, first check whether the Worker's `sandbox_support` covers the policy, then check capacity and heartbeat.

Related: [Scheduling and dispatch](scheduling.md), [Workflow definition](workflow-definition.md), [Domain model](domain-model.md).
