---
sidebar_label: Deployment
description: NeoFlow builds, container images, Compose, environment variables, graceful shutdown, and the release process.
---

# Deployment

**Version**: v1.0
**Status**: Buildable and runnable in containers; Compose runs database migrations automatically; production backup is not yet implemented.

## Use Cases

- Build a single static binary from source, or build and pull multi-arch container images.
- Use Docker Compose to start PostgreSQL, Redis, the migration service, and the control plane in one step.
- Understand the release process (release-please, GoReleaser, image publishing) and the tag scheme.

## 1. Build

```bash
make build
# equivalent to
go build -ldflags "-X github.com/neopen/neoflow/internal/version.Version=... \
  -X github.com/neopen/neoflow/internal/version.Commit=... \
  -X github.com/neopen/neoflow/internal/version.BuildDate=..." \
  -o bin/neoflow ./cmd/neoflow
```

The artifact is a single static binary with no runtime dependencies.

## 2. Runtime Prerequisites

- Go 1.26+ (build only; see `go.mod`).
- The public contract repository `neotems/helpenx-community-contracts` (tag `v0.3.0`), cloned into the sibling directory `../helpenx-community-contracts`, preserving the relative structure of `schemas/` and `profiles/`.
- Real execution-plane integration requires the NeoTask bridge from NeoFlow v0.2.1 (Phase 25); the end-to-end tests shipped with this repository use a contract-compatible Worker stand-in and do not represent validated real NeoTask.
- The `neoflow` consumer profile is loaded by default; to load all Schemas, leave `NEOFLOW_CONTRACTS_PROFILE` empty.
- Optional: PostgreSQL. Without a DSN the process still starts, but `/readyz` does not include the database check.

A contract load failure at startup is fatal and the process exits.

## 3. Configuration

Priority: defaults < YAML (`NEOFLOW_CONFIG`) < environment variables. See the [README](https://github.com/neopen/neoflow/blob/main/README.md#configuration) for the full variable table; example files:

- [configs/config.example.yaml](https://github.com/neopen/neoflow/blob/main/configs/config.example.yaml)
- [.env.example](https://github.com/neopen/neoflow/blob/main/.env.example)

Production recommendations:

- Inject sensitive values (DSN) through environment variables; never bake secrets into the image.
- Explicitly set `NEOFLOW_ENV=production` and `NEOFLOW_LOG_LEVEL=info`.
- Point `NEOFLOW_CONTRACTS_DIR` at a read-only mount path.

## 4. Container Image

Images are published to the public GHCR: `ghcr.io/neopen/neoflow`.

- Multi-arch: `linux/amd64`, `linux/arm64`
- Tags: `0.2.0`, `0.2`, `latest`, `sha-<commit>` (the historical `0.1.0` remains pullable)
- The `0.2.0` image corresponds to the release content of 2026-12-03; sandbox admission, node priority, and execution progress in the current source will be provided in the next image version, and running from source is unaffected
- Build stage: `golang:1.27-alpine`, cross-compiled on the build platform with `CGO_ENABLED=0`, `-trimpath`, and symbols stripped
- Runtime stage: `gcr.io/distroless/static-debian12:nonroot`, non-root user, binary only
- Listens on `:8080` by default; default contract directory `/contracts/schemas`
- The image does not bundle contract files; they must be mounted at runtime

The public package supports anonymous pulls without login:

```bash
docker pull ghcr.io/neopen/neoflow:0.2.0
```

> Package visibility is public; GitHub does not support changing a public package back to private (you can only delete and republish it). Do not switch to private visibility.

Direct run:

```bash
git clone --branch v0.3.0 https://github.com/neotems/helpenx-community-contracts.git ../helpenx-community-contracts
docker run --rm -p 8080:8080 \
  -e NEOFLOW_CONTRACTS_DIR=/contracts/schemas \
  -e NEOFLOW_CONTRACTS_PROFILE=neoflow \
  -v "$PWD/../helpenx-community-contracts:/contracts:ro" \
  ghcr.io/neopen/neoflow:0.2.0
```

Local build:

```bash
make docker-build VERSION=dev
# or
docker build -t ghcr.io/neopen/neoflow:dev .
```

The image has no shell; troubleshooting relies on logs and probes. Do not use `docker exec` to enter the container.

## 5. Docker Compose One-Click Startup

Prerequisites:

1. Docker Compose v2.
2. No GHCR login is required; images can be pulled anonymously.
3. `helpenx-community-contracts` exists in the sibling directory, or its path is specified through `NEOFLOW_CONTRACTS_PATH`.

```bash
git clone --branch v0.3.0 https://github.com/neotems/helpenx-community-contracts.git ../helpenx-community-contracts
docker compose up -d
```

Startup order:

1. PostgreSQL and Redis health checks pass.
2. The one-shot `migrate` service runs database migrations.
3. NeoFlow starts and listens on `http://localhost:8080`.

Check:

```bash
curl http://localhost:8080/readyz
```

Common variables:

| Variable | Default | Description |
| --- | --- | --- |
| `NEOFLOW_IMAGE` | `ghcr.io/neopen/neoflow:0.2.0` | Image and tag |
| `NEOFLOW_CONTRACTS_PATH` | `../helpenx-community-contracts` | Contract repository path |
| `NEOFLOW_PORT` | `8080` | NeoFlow host port |
| `POSTGRES_PORT` | `5432` | PostgreSQL host port |
| `REDIS_PORT` | `6379` | Redis host port |

Build locally from source and start:

```bash
make up-build
# equivalent to
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Stop:

```bash
docker compose down       # keep data volumes
docker compose down -v    # also delete PostgreSQL/Redis data, use with care
```

Logs: `docker compose logs -f neoflow`.

## 6. Lifecycle and Graceful Shutdown

The process listens for SIGINT / SIGTERM:

1. Stop accepting new connections.
2. Wait for in-flight requests to complete, bounded by `NEOFLOW_SHUTDOWN_TIMEOUT`.
3. Force close after the timeout.
4. Close the database connection pool.

The container orchestrator must guarantee a termination grace period longer than the shutdown timeout.

## 7. Release

- After merging into `main`, release-please creates or updates a release PR based on Conventional Commits.
- Merging the release PR creates a `vX.Y.Z` tag and a GitHub Release.
- Publishing a Release triggers `.github/workflows/release.yml`, where GoReleaser builds linux / darwin / windows × amd64 / arm64, outputs tar.gz (zip on Windows) and `checksums.txt`, and attaches them to the existing Release while preserving the release notes generated by release-please.
- The same Release also triggers `.github/workflows/publish-image.yml`, which builds and pushes `linux/amd64` and `linux/arm64` images of `ghcr.io/neopen/neoflow` tagged `X.Y.Z`, `X.Y`, `latest`, and `sha-<commit>`.
- The GHCR package is public and supports anonymous pulls; GitHub does not support making a public package private again.
- To replay a specific tag, manually run the Release workflow and enter the existing tag; to replay an image, use `gh workflow run publish-image.yml -f tag=vX.Y.Z -f latest=false`.
- Ensure CI is fully green before releasing. The repository must configure the Secrets listed in [CONTRIBUTING.md](https://github.com/neopen/neoflow/blob/main/CONTRIBUTING.md#ci-secrets) (`RELEASE_PLEASE_TOKEN`); image publishing uses `packages: write` from `GITHUB_TOKEN` and requires no additional Secret. CI checks out the public contract repository directly and needs no private token.

## 8. Current Limitations

| Limitation | Impact | Plan |
|---|---|---|
| No production backup | No data protection commitment | Phase 17 |
| No authentication or authorization | Relies on gateway-injected tenant headers; internal network/development only | Phase 16 |
| No metrics or tracing | Troubleshooting relies on logs | Phase 16 |
| Single instance | No scheduling ownership or failover; Outbox polling does not preempt across instances | Phase 15 |
| No Lease renewal or in-flight unreachable reclamation | Long-running tasks cannot renew leases; recovery after a Worker becomes unreachable requires manual intervention or future recovery capability | v0.3 |
| Limited retry scope | Only execution failures retry per `max_attempts`; rejection, timeout, and recovery replay have no unified policy yet | v0.3 |
| NeoTask adaptation incomplete | NeoTask 1.x has no assignment/lease adapter; the current loop is verified by a contract-compatible Worker, not real cross-plane acceptance | v0.2.1 Phase 25 |
| Cross-plane contract gaps | checkpoint, recovery, control fencing, artifact references, and error codes are not closed-loop | Contracts 0.3.0 + Phase 25 |
| Image depends on external contracts | Compose must mount the public contract repository `helpenx-community-contracts` | Bundle contracts later |

## Notes and Recommendations

- The contract repository must be cloned into the sibling directory `../helpenx-community-contracts`; a contract load failure at startup is fatal and the process exits.
- The image does not bundle contract files and they must be mounted at runtime; the image has no shell, so troubleshoot via logs and probes and do not `docker exec` into the container.
- Inject sensitive values (DSN) via environment variables and never bake secrets into the image; explicitly set `NEOFLOW_ENV=production` and `NEOFLOW_LOG_LEVEL=info`.
- The container termination grace period must be longer than `NEOFLOW_SHUTDOWN_TIMEOUT`.
- There is currently no authentication/authorization and no production backup; deployments rely on gateway-injected tenant headers and are intended for internal networks/development.
