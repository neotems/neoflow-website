---
sidebar_label: Deployment
description: NeoFlow builds, container images, Compose, environment variables, graceful shutdown, and the release process.
---

# Deployment

**Version**: v1.1
**Status**: Buildable and runnable in containers; Shared Contracts are embedded by default; Compose runs database migrations automatically; production backup is not yet implemented.

## Use Cases

- Build a single static binary from source, or build and pull multi-arch container images.
- Use Docker Compose to start PostgreSQL, Redis, the migration service, and the control plane in one step.
- Understand the release process (release-please, GoReleaser, GHCR/Docker Hub image publishing) and the tag scheme.

## 1. Build

```bash
make build   # runs go run ./cmd/contractsync first to fetch and verify contracts, then builds
# equivalent to
go run ./cmd/contractsync --version 0.4.0 --base-url https://contracts.helpenx.com --if-missing
go build -ldflags "-X github.com/neopen/neoflow/internal/version.Version=... \
  -X github.com/neopen/neoflow/internal/version.Commit=... \
  -X github.com/neopen/neoflow/internal/version.BuildDate=..." \
  -o bin/neoflow ./cmd/neoflow
```

The artifact is a single static binary whose Shared Contracts are fetched, verified, and embedded at build time from `https://contracts.helpenx.com`; packaged artifacts need no network access or external contract directory at runtime.

## 2. Runtime Prerequisites

- Go 1.26+ (build only; see `go.mod`).
- [Shared Contracts v0.4.0](https://contracts.helpenx.com/) are not committed to the repository: packaged artifacts (`make build`, Docker images, GoReleaser archives) fetch, verify, and embed the pinned bundle from the versioned site at build time (public Community contract bundle; 92 Schemas in the default NeoFlow profile), so no contract repository checkout or sibling directory is required.
- Source `go run` or binaries built without an embedded bundle fetch the pinned version from the same site into a local cache at startup (`NEOFLOW_CONTRACTS_CACHE_DIR` overrides the cache root) and reuse it after verification. When `NEOFLOW_CONTRACTS_DIR` is explicitly set, the external directory takes precedence and no site fetch occurs; keep the relative `schemas/` and `profiles/` layout, and a load failure at startup is fatal.
- Real execution-plane integration uses NeoTask 2.0's optional `neotask[flow]` subpackage (pending release; 1.x remains independently usable); cross-plane messages are pinned to Shared Contracts 0.4.0. The current end-to-end path uses Redis Streams.
- The `neoflow` consumer profile is loaded by default; to load all embedded Schemas, leave `NEOFLOW_CONTRACTS_PROFILE` empty.
- Optional: PostgreSQL. Without a DSN the process still starts, but `/readyz` does not include the database check.

## 3. Configuration

Priority: defaults < YAML (`NEOFLOW_CONFIG`) < environment variables. See the [README](https://github.com/neopen/neoflow/blob/main/README.md#configuration) for the full variable table; example files:

- [configs/config.example.yaml](https://github.com/neopen/neoflow/blob/main/configs/config.example.yaml)
- [.env.example](https://github.com/neopen/neoflow/blob/main/.env.example)

Production recommendations:

- Inject sensitive values (DSN) through environment variables; never bake secrets into the image.
- Explicitly set `NEOFLOW_ENV=production` and `NEOFLOW_LOG_LEVEL=info`.
- Use the embedded contracts by default; set `NEOFLOW_CONTRACTS_DIR` to a read-only mount path only when an external override is required. For source runs without an embedded bundle, point `NEOFLOW_CONTRACTS_CACHE_DIR` at a persistent volume to reuse the verified cache.

## 4. Container Image

Images are published to public GHCR and Docker Hub:

- GHCR: `ghcr.io/neopen/neoflow`
- Docker Hub: `docker.io/neotems/neoflow` (fixed `neotems` organization)

Image properties:

- Multi-arch: `linux/amd64`, `linux/arm64`
- Tags: `0.3.1`, `0.3`, `latest`, `sha-<commit>` (historical versions remain pullable)
- `0.3.1` is the current patch release (2026-12-25), fixing embedded contracts and Docker/Compose startup
- Build stage: `golang:1.27-alpine`, cross-compiled on the build platform with `CGO_ENABLED=0`, `-trimpath`, and symbols stripped; at build time `contractsync` fetches and verifies the contracts archive from the versioned site before embedding it
- Runtime stage: `gcr.io/distroless/static-debian12:nonroot`, non-root user, binary only
- Listens on `:8080` by default; uses the embedded Shared Contracts v0.4.0 by default
- No contract directory mount is required; both `docker run` and Compose start with zero contract configuration

Public packages support anonymous pulls without login:

```bash
docker pull neotems/neoflow:latest
# or
docker pull ghcr.io/neopen/neoflow:latest
```

:::tip Pin versions in production
Pin a specific version (for example `neotems/neoflow:0.3.1`) or digest in production.
:::

:::warning Image visibility
GHCR package visibility is public; GitHub does not support changing a public package back to private (you can only delete and republish it). Do not switch to private visibility.
:::

Direct run (no contract repository checkout or directory mount required):

```bash
docker run --rm -p 8080:8080 neotems/neoflow:latest
```

Mount an external directory only when overriding the embedded contracts:

```bash
docker run --rm -p 8080:8080 \
  -e NEOFLOW_CONTRACTS_DIR=/contracts/schemas \
  -v "$PWD/helpenx-community-contracts:/contracts:ro" \
  neotems/neoflow:latest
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
3. No contract repository checkout or mount is required; Shared Contracts are embedded in the image.

```bash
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
| `NEOFLOW_IMAGE` | `ghcr.io/neopen/neoflow:latest` | Image and tag; pin a version or digest in production |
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
- The same Release also triggers `.github/workflows/publish-image.yml`, which builds multi-arch images once and pushes them to both GHCR (`ghcr.io/neopen/neoflow`) and Docker Hub (`docker.io/neotems/neoflow`) for `linux/amd64` and `linux/arm64`, tagged `X.Y.Z`, `X.Y`, `latest`, and `sha-<commit>`.
- The GHCR package is public and supports anonymous pulls; GitHub does not support making a public package private again.
- To replay a specific tag, manually run the Release workflow and enter the existing tag; to replay an image, use `gh workflow run publish-image.yml -f tag=vX.Y.Z -f latest=false`.
- Ensure CI is fully green before releasing. The repository must configure the Secrets listed in [CONTRIBUTING.md](https://github.com/neopen/neoflow/blob/main/CONTRIBUTING.md#ci-secrets): `RELEASE_PLEASE_TOKEN`, `DOCKERHUB_USERNAME`, and `DOCKERHUB_TOKEN`; the Docker Hub credentials need push access to the `neotems` organization, and no `DOCKERHUB_NAMESPACE` variable is required. CI and release builds run `go run ./cmd/contractsync` to fetch and verify the archive from the public versioned contracts site; no private token is required.

## 8. Current Limitations

| Limitation | Impact | Plan |
|---|---|---|
| No production backup | No data protection commitment | Phase 17 |
| No authentication or authorization | Relies on gateway-injected tenant headers; internal network/development only | Phase 16 |
| No distributed tracing or state audit log | Troubleshooting relies on logs and basic Outbox metrics | Phase 16 |
| Single instance | No scheduling ownership or failover; Outbox polling does not preempt across instances | Phase 15 |
| Sandbox execution runtime not included in 0.3.x | Sandbox policies currently fail closed; the isolated runtime is provided by a companion component or a later version | Later version / companion component |
| NeoTask 2.0 package pending release | Cross-plane execution integration is implemented and passed real integration; use the release branch before the formal release | NeoTask 2.0.0 |
| Run I/O and event history not implemented | Runs currently accept no business input, and results only write back status | v0.4 |

## Notes and Recommendations

- Packaged binaries and images fetch and embed Shared Contracts v0.4.0 at build time from the versioned site, so no contract repository checkout or external directory mount is required at runtime; source builds without an embedded bundle fetch and cache the pinned version at startup, and an external directory is loaded only when `NEOFLOW_CONTRACTS_DIR` is explicitly set (a load failure is fatal).
- The image has no shell, so troubleshoot via logs and probes and do not `docker exec` into the container.
- Inject sensitive values (DSN) via environment variables and never bake secrets into the image; explicitly set `NEOFLOW_ENV=production` and `NEOFLOW_LOG_LEVEL=info`.
- The container termination grace period must be longer than `NEOFLOW_SHUTDOWN_TIMEOUT`.
- There is currently no authentication/authorization and no production backup; deployments rely on gateway-injected tenant headers and are intended for internal networks/development.
