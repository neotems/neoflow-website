---
sidebar_label: CLI Commands
description: Flags, exit codes, and usage examples for the neoflow serve, migrate, validate, and outbox subcommands.
---

# CLI Commands

`neoflow` is a single-binary entry point that provides control-plane startup, migrations, definition validation, and Outbox dead letter operations.

```bash
neoflow <command> [flags]
```

| Command | Purpose | Requires database |
|---|---|---|
| `serve` (default) | Start the HTTP service, message consumption, and background loops | Optional; without a DSN only read-only probes are provided |
| `migrate` | Explicitly run database migrations | Yes |
| `validate <file>` | Validate a workflow definition without side effects | No |
| `outbox list` | List dead-lettered messages | Yes |
| `outbox replay` | Replay specified or batched dead letters | Yes |

When no command is specified, it is equivalent to `serve`. An unknown command returns a non-zero exit code and lists the supported commands.

## Use Cases

- Use `serve` to start the full control plane (HTTP API, probes, background loops, and message consumption).
- Use `migrate` to run database migrations explicitly before a release.
- Use `validate` as a side-effect-free gate for workflow definitions in CI.
- Use `outbox list` / `outbox replay` to troubleshoot and replay dead-lettered messages.

## 1. serve

```bash
neoflow serve
# equivalent to
neoflow
```

Startup includes:

- HTTP API, probes, and `/metrics`.
- Scheduling, acceptance timeout, Lease expiry, execution timeout, control timeout, and Worker health scan loops.
- Outbox dispatch loop.
- Message subscription and Inbox deduplication when Redis is configured.

Without `NEOFLOW_DB_DSN`, database-related APIs and background loops are unavailable, and `/readyz` only aggregates the contract check; configuring Redis without a DSN fails startup outright.

## 2. migrate

```bash
neoflow migrate
```

Runs unapplied versions from the embedded migration directory and outputs `database migrated` on success. Startup does not migrate automatically; production releases must run backward-compatible migrations first, then roll the application.

## 3. validate

```bash
neoflow validate workflow.yaml
```

Outputs a structured JSON report:

```json
{
  "valid": true,
  "node_count": 2,
  "edge_count": 3,
  "issues": []
}
```

An invalid definition returns a non-zero exit code, and each issue in `issues` contains a stable `code` and a message, making it suitable as a CI gate. Validation does not write to the database or create a Workflow.

## 4. outbox list

```bash
neoflow outbox list --limit 50
```

| Flag | Default | Description |
|---|---|---|
| `--limit` | `100` | Maximum number of dead letters to list, range `1`–`10000` |

Output columns: `ID`, `TYPE`, `TOPIC`, `SUBJECT`, `ATTEMPTS`, `DEAD_LETTERED_AT`, `LAST_ERROR`. Outputs `no dead-lettered messages` when there are none.

## 5. outbox replay

```bash
neoflow outbox replay --ids <id-1>,<id-2>
neoflow outbox replay --all --limit 100
```

| Flag | Description |
|---|---|
| `--ids` | Comma-separated message IDs; empty items raise an error and duplicates are deduplicated automatically |
| `--all` | Replay in batches in dead letter time order |
| `--limit` | Maximum number of messages for `--all`, default `100` |

`--ids` and `--all` are mutually exclusive. Replay resets `attempts` to zero, sets `next_attempt_at` to the current time, and clears `last_error` and `dead_lettered_at`; it only affects messages that are unpublished and still dead-lettered, and repeated execution returns `0`.

## 6. Exit Codes

| Code | Meaning |
|---|---|
| `0` | Success |
| Non-zero | Invalid flags, configuration error, database/migration failure, invalid definition, or runtime startup failure |

An invalid definition in `validate` is an expected outcome but still exits with a non-zero code so pipelines can block on it.

## Notes and Recommendations

- Without `NEOFLOW_DB_DSN`, `serve` provides only read-only probes; configuring Redis without a DSN fails startup outright.
- Startup does not migrate automatically; production releases must run backward-compatible migrations first, then roll the application.
- `validate` exits with a non-zero code for an invalid definition so pipelines can block on it; it does not write to the database or create a Workflow.
- `outbox replay`'s `--ids` and `--all` are mutually exclusive; replay only affects messages that are unpublished and still dead-lettered, and repeated execution returns `0`.

Related: [Quick Start](quickstart.md), [Configuration Reference](configuration.md), [Operations Manual](operations.md).
