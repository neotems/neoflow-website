---
sidebar_label: 快速开始
description: 从零启动 NeoFlow 控制面：环境变量、Compose/本地运行、定义校验、API 冒烟与常见失败排查。
---

# 快速开始

本页目标：在本地启动 NeoFlow，验证定义、创建一次运行，并确认探针与指标正常。示例默认使用 Docker Compose 提供的 PostgreSQL 与 Redis。

## 使用场景

- 从零在本地启动依赖、迁移并拉起控制面。
- 校验工作流定义并完成一次创建/启动运行的 API 冒烟测试。
- 依据常见失败表排查首次启动与就绪问题。

## 1. 前置条件

| 依赖 | 版本/说明 |
|---|---|
| Go | 1.26+ |
| Docker | 可运行 Docker Compose；仅用本地数据库时可跳过 |
| PostgreSQL | 15+，需要迁移表结构 |
| Redis | 7+，启用 Streams |
| Shared Contracts | [`v0.4.0`](https://contracts.helpenx.com/)：打包产物构建时拉取并内嵌（NeoFlow 画像 92 Schema）；源码未内嵌时运行期拉取并缓存；设置 `NEOFLOW_CONTRACTS_DIR` 可覆盖外部目录 |

## 2. 启动依赖

直接拉取预构建镜像（Docker Hub 与 GHCR 任选其一）：

```bash
docker pull neotems/neoflow:latest
# 或
docker pull ghcr.io/neopen/neoflow:latest
```

在仓库根目录执行：

```bash
docker compose up -d postgres redis
```

默认端口为 `5432` 与 `6379`，可用 `POSTGRES_PORT`、`REDIS_PORT` 覆盖。容器健康后继续。

也可以直接启动全套服务（包含迁移与控制面）：

```bash
docker compose up -d
```

镜像与发布二进制已内嵌契约，无需提前克隆契约仓库或挂载外部目录；源码直接 `go run` 首次启动会从版本化站点拉取并缓存固定版本契约。

## 3. 配置环境变量

本地运行至少需要数据库 DSN：

```bash
export NEOFLOW_DB_DSN='postgres://neoflow:neoflow@localhost:5432/neoflow?sslmode=disable'
export NEOFLOW_REDIS_URL='redis://localhost:6379/0'
```

常用变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `NEOFLOW_HTTP_ADDR` | `:8080` | HTTP 监听地址 |
| `NEOFLOW_ENV` | `development` | 日志与运行环境标识 |
| `NEOFLOW_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |
| `NEOFLOW_CONTRACTS_DIR` | 空 | 可选外部契约目录；设置后覆盖内嵌与站点拉取 |
| `NEOFLOW_CONTRACTS_PROFILE` | `neoflow` | 契约画像 |
| `NEOFLOW_CONTRACTS_BASE_URL` | `https://contracts.helpenx.com` | 版本化契约站点地址 |
| `NEOFLOW_CONTRACTS_VERSION` | `0.4.0` | 固定契约版本 |
| `NEOFLOW_CONTRACTS_CACHE_DIR` | 系统用户缓存目录 | 运行期契约拉取缓存根目录 |
| `NEOFLOW_DB_MAX_CONNS` | `10` | 连接池上限 |
| `NEOFLOW_DB_CONNECT_TIMEOUT` | `5s` | 数据库连接超时 |
| `NEOFLOW_REDIS_PREFIX` | `neoflow` | Redis 键前缀 |
| `NEOFLOW_REDIS_CONSUMER_GROUP` | `neoflow` | Streams 消费组 |
| `NEOFLOW_SHUTDOWN_TIMEOUT` | `10s` | 优雅关闭超时 |

## 4. 执行迁移

```bash
go run ./cmd/neoflow migrate
```

:::warning 迁移必须显式执行
启动不会自动迁移；迁移覆盖 Workflow、运行、节点、授权/租约、Worker、Outbox/Inbox、控制请求、检查点与恢复记录。
:::

## 5. 启动控制面

```bash
go run ./cmd/neoflow
```

看到 `neoflow started` 后，检查：

```bash
curl -s http://localhost:8080/healthz
curl -s http://localhost:8080/readyz
curl -s http://localhost:8080/version
curl -s http://localhost:8080/metrics | head
```

| 端点 | 期望 |
|---|---|
| `/healthz` | `200`，`{"status":"ok"}` |
| `/readyz` | `200`；`contracts`、`database`、`redis` 均通过 |
| `/version` | 版本、提交、构建时间与 `contract_schemas` |
| `/metrics` | Prometheus 文本；Outbox 尝试/成功/重试/死信计数 |

## 6. 校验工作流定义

```bash
go run ./cmd/neoflow validate workflow.yaml
```

合法定义返回 JSON 报告；非法定义带稳定 `code` 的 `issues` 并以非零码退出，适合 CI 门禁。最小示例：

```yaml
apiVersion: neoflow.io/v1alpha1
kind: Workflow
metadata:
  name: demo
  version: 1
spec:
  nodes:
    - id: a
      taskType: noop
  edges:
    - from: START
      to: a
    - from: a
      to: END
```

## 7. 创建并启动一次运行

创建 Workflow：

```bash
curl -s -X POST http://localhost:8080/v1/workflows \
  -H 'X-NeoFlow-Tenant-ID: tenant-1' \
  -H 'Content-Type: application/json' \
  -d '{"definition_format":"yaml","definition_document":"apiVersion: neoflow.io/v1alpha1\nkind: Workflow\nmetadata:\n  name: demo\n  version: 1\nspec:\n  nodes:\n    - id: a\n      taskType: noop\n  edges:\n    - from: START\n      to: a\n    - from: a\n      to: END\n"}'
```

响应中记录 `workflow_id`，然后启动运行：

```bash
curl -s -X POST http://localhost:8080/v1/workflows/<workflow_id>/runs \
  -H 'X-NeoFlow-Tenant-ID: tenant-1'
```

:::note 没有 Worker 时不会派发
运行视图中的入口节点初始为 `READY`。没有已注册 Worker 时调度器不会派发，这是预期行为；注册 NeoTask 2.0 `neotask[flow]` 或兼容契约的 Worker 后才会产生 `execution.assign`。运行生命周期与状态字段见 [HTTP 接口](api.md)。
:::

## 8. 可选：Outbox 死信

```bash
go run ./cmd/neoflow outbox list --limit 20
go run ./cmd/neoflow outbox replay --ids <id-1>,<id-2>
```

重放会清零尝试次数并立即到期，重复执行返回 0；仅影响未发布的死信消息。

## 9. 常见失败

| 现象 | 原因 | 处理 |
|---|---|---|
| 启动报 `database dsn is required` | 未设置 DSN 或配置文件无 `database.dsn` | 设置 `NEOFLOW_DB_DSN` |
| `/readyz` 503，`database` 失败 | PostgreSQL 不可达或未迁移 | 检查容器与 `migrate` |
| `/readyz` 503，`redis` 失败 | Redis 不可达 | 检查 `NEOFLOW_REDIS_URL` 与端口 |
| 启动报 `redis transport requires a database dsn` | 配了 Redis 但缺 DSN | 补齐 DSN 或移除 Redis 配置 |
| 创建定义 422 | YAML 非法、边引用未知节点、定义版本不合法 | 先运行 `validate` 并查看 `code` |
| 启动运行 409 | 已有活动运行或状态不允许 | 查询当前运行，必要时取消后重试 |
| 节点一直 `READY` | 无匹配 Worker、容量已满、心跳过期或沙箱能力不满足 | 检查 Worker 注册、心跳与广告能力 |

## 注意事项与建议

- 启动不会自动迁移，必须先执行 `migrate`。
- 配置了 Redis 但缺少 DSN 会启动失败，报 `redis transport requires a database dsn`。
- 没有已注册 Worker 时调度器不派发是预期行为，注册 NeoTask 2.0 `neotask[flow]` 或兼容契约的 Worker 后才会产生 `execution.assign`。
- 创建定义返回 `422` 时先运行 `validate` 并查看稳定 `code`；启动运行返回 `409` 表示已有活动运行或状态不允许。

更多运行时故障与后台循环见[运维手册](operations.md)。
