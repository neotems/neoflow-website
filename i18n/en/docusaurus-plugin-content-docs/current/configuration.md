---
sidebar_label: Configuration Reference
description: NeoFlow YAML configuration structure, environment variables, priority, Redis Streams parameters, and validation constraints.
---

# Configuration Reference

Configuration priority: **defaults < YAML file (`NEOFLOW_CONFIG`) < environment variables**. YAML uses strict field validation, and unknown fields prevent startup. When an environment variable is unset, the file or default value is retained.

## Use Cases

- Configure the server listen address, logging, database DSN, contract directory, and Redis Streams parameters.
- Choose the right combination: probes/contract checks only, a full local control plane, or API mode without Redis.
- Override YAML and defaults via environment variables and inject the sensitive database DSN.

## 1. YAML Structure

```yaml
environment: production
server:
  addr: ":8080"
  read_header_timeout: 5s
  read_timeout: 30s
  write_timeout: 30s
  idle_timeout: 60s
  shutdown_timeout: 10s
log:
  level: info
database:
  dsn: postgres://neoflow:secret@postgres:5432/neoflow?sslmode=disable
  max_conns: 10
  connect_timeout: 5s
contracts:
  # Leave empty to prefer the embedded Shared Contracts v0.4.0; without an embedded bundle, fetch and cache by base_url/version.
  # Set a directory to override with external files.
  dir: ""
  profile: neoflow
  base_url: https://contracts.helpenx.com
  version: 0.4.0
  # Leave empty to use the OS user cache (<cache>/neoflow/contracts/v<version>).
  cache_dir: ""
transport:
  redis:
    url: redis://redis:6379/0
    prefix: neoflow
    consumer_group: neoflow
    consumer_name: neoflow-1
    pool_size: 10
    dial_timeout: 5s
    read_timeout: 5s
    write_timeout: 5s
    claim_min_idle: 30s
    read_block: 5s
    stream_max_len: 10000
    delivery_batch: 16
    max_deliveries: 5
```

## 2. Environment Variables

### Base

| Variable | Default | Description |
|---|---|---|
| `NEOFLOW_CONFIG` | empty | YAML configuration file path; startup fails if it does not exist |
| `NEOFLOW_ENV` | `development` | Runtime environment label, included in log fields |
| `NEOFLOW_HTTP_ADDR` | `:8080` | HTTP listen address |
| `NEOFLOW_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |
| `NEOFLOW_SHUTDOWN_TIMEOUT` | `10s` | Graceful shutdown wait time |

### Database and Contracts

| Variable | Default | Description |
|---|---|---|
| `NEOFLOW_DB_DSN` | empty | PostgreSQL DSN; when empty, database APIs and loops are disabled |
| `NEOFLOW_DB_MAX_CONNS` | `10` | Connection pool limit, `1`–`1000` |
| `NEOFLOW_DB_CONNECT_TIMEOUT` | `5s` | Connection timeout |
| `NEOFLOW_CONTRACTS_DIR` | empty | Optional external Schema directory; overrides the embedded and fetched bundle |
| `NEOFLOW_CONTRACTS_PROFILE` | `neoflow` | Consumer profile |
| `NEOFLOW_CONTRACTS_BASE_URL` | `https://contracts.helpenx.com` | Versioned contracts site used by build-time sync and runtime cache fetch |
| `NEOFLOW_CONTRACTS_VERSION` | `0.4.0` | Pinned contracts version; never tracks `latest` |
| `NEOFLOW_CONTRACTS_CACHE_DIR` | OS user cache | Root for runtime-fetched contracts; final directory is `<cache>/v<version>` |

### Redis Streams

| Variable | Default | Description |
|---|---|---|
| `NEOFLOW_REDIS_URL` | empty | Message transport is disabled when empty |
| `NEOFLOW_REDIS_PREFIX` | `neoflow` | Key prefix |
| `NEOFLOW_REDIS_CONSUMER_GROUP` | `neoflow` | Consumer group |
| `NEOFLOW_REDIS_CONSUMER_NAME` | empty | Consumer name; must be unique across replicas |
| `NEOFLOW_REDIS_POOL_SIZE` | `10` | Connection pool size |
| `NEOFLOW_REDIS_DIAL_TIMEOUT` | `5s` | Dial timeout |
| `NEOFLOW_REDIS_READ_TIMEOUT` | `5s` | Read timeout |
| `NEOFLOW_REDIS_WRITE_TIMEOUT` | `5s` | Write timeout |
| `NEOFLOW_REDIS_CLAIM_MIN_IDLE` | `30s` | Minimum idle time for Pending reclamation |
| `NEOFLOW_REDIS_READ_BLOCK` | `5s` | `XREADGROUP` block time |
| `NEOFLOW_REDIS_STREAM_MAX_LEN` | `10000` | Stream trimming length |
| `NEOFLOW_REDIS_DELIVERY_BATCH` | `16` | Messages read per batch |
| `NEOFLOW_REDIS_MAX_DELIVERIES` | `5` | Messages beyond this go to the dead letter stream |

## 3. Validation Constraints

The following are validated before startup:

- `environment` and `server.addr` are non-empty; `contracts.dir` may be empty (empty prefers the embedded contracts and falls back to the site when no bundle is embedded).
- `contracts.base_url` must be an `http`/`https` URL, and `contracts.version` must use `X.Y.Z`.
- All timeouts are positive.
- The log level is one of the four enumerated values.
- `database.max_conns` is within `1`–`1000`.
- `contracts.profile` contains only lowercase letters, digits, and hyphens.
- Redis parameters: pool size, batch size, maximum deliveries, and Stream length must be positive; Redis parameters are not enabled when the URL is empty.

Any failed constraint prevents startup with no degradation.

## 4. Configuration Combinations

| Scenario | Required configuration | Behavior |
|---|---|---|
| Probes/contract checks only | No DSN | Uses the embedded bundle (or fetches and caches it when none is embedded); no database APIs or scheduling loops |
| Full local control plane | DSN + Redis | All APIs, consumption, and background loops |
| API mode without Redis | DSN only | Definition/Run APIs are available; no cross-service messages |
| Redis without DSN | — | Startup fails: `redis transport requires a database dsn` |

## 5. Changes and Restarts

:::warning Configuration changes require a restart
After changing environment variables or YAML, the process must be restarted; hot reload is not supported.
:::

- Packaged artifacts embed a contract version fetched and pinned from the versioned site at build time; source builds without an embedded bundle fetch by `base_url`/`version` into the cache, or you can set an external `NEOFLOW_CONTRACTS_DIR`. Contracts are loaded once at startup and updates require a restart.
- Before production changes, confirm in staging that `contract_schemas` in `/version` matches expectations.

## Notes and Recommendations

- Priority is defaults < YAML (`NEOFLOW_CONFIG`) < environment variables; YAML is strictly validated and unknown fields prevent startup.
- Any failed validation constraint prevents startup with no degradation; configuring Redis without a DSN fails startup.
- After changing environment variables or YAML, the process must be restarted; hot reload is not supported. External contracts are loaded at startup; the embedded bundle is preferred, falling back to fetch-and-cache when none is embedded.
- Before production changes, confirm in staging that `contract_schemas` in `/version` matches expectations.

Related: [Deployment](deployment.md), [Operations Manual](operations.md), [Quick Start](quickstart.md).
