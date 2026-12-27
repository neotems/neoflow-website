---
sidebar_label: 部署
description: NeoFlow 构建、容器镜像、Compose、环境变量、优雅关闭与发布流程。
---

# 部署

**版本**：v1.1  
**状态**：可构建、可容器化运行；默认内嵌 Shared Contracts，Compose 会自动执行数据库迁移，生产备份尚未实现。

## 使用场景

- 从源码构建单文件静态二进制，或构建、拉取多架构容器镜像。
- 用 Docker Compose 一键启动 PostgreSQL、Redis、迁移服务与控制面。
- 理解发布流程（release-please、GoReleaser、GHCR/Docker Hub 镜像推送）与标签体系。

## 1. 构建

```bash
make build   # 先通过 go run ./cmd/contractsync 拉取并校验契约包，再构建
# 等价于
go run ./cmd/contractsync --version 0.4.0 --base-url https://contracts.helpenx.com --if-missing
go build -ldflags "-X github.com/neopen/neoflow/internal/version.Version=... \
  -X github.com/neopen/neoflow/internal/version.Commit=... \
  -X github.com/neopen/neoflow/internal/version.BuildDate=..." \
  -o bin/neoflow ./cmd/neoflow
```

产物为单文件静态二进制，构建期从 `https://contracts.helpenx.com` 拉取并校验后内嵌 Shared Contracts，运行期无网络与外部契约目录依赖。

## 2. 运行前提

- Go 1.26+（仅构建需要，以 `go.mod` 为准）。
- [Shared Contracts v0.4.0](https://contracts.helpenx.com/) 不提交进仓库：打包产物（`make build`、Docker 镜像、GoReleaser 发布包）在构建时从版本化站点拉取并校验后内嵌（公开 Community 契约包，NeoFlow 默认画像 92 个 Schema），无需克隆契约仓库或准备同级目录。
- 源码直接 `go run` 或未内嵌契约的二进制会在启动时从同一站点拉取固定版本到本地缓存（`NEOFLOW_CONTRACTS_CACHE_DIR` 可覆盖缓存路径），缓存校验通过后复用；显式设置 `NEOFLOW_CONTRACTS_DIR` 时优先从外部目录加载，不再访问站点，保留 `schemas/` 与 `profiles/` 相对结构，加载失败属于致命错误，进程退出。
- 真实执行面接入使用 NeoTask 2.0 的可选子包 `neotask[flow]`（待正式发布；1.x 保持独立可用）；跨面消息固定 Shared Contracts 0.4.0。当前端到端链路使用 Redis Streams。
- 默认加载 `neoflow` 消费者画像；如需加载全部内嵌 Schema，将 `NEOFLOW_CONTRACTS_PROFILE` 置空。
- 可选：PostgreSQL。未配置 DSN 时进程可启动，但 `/readyz` 不包含数据库检查。

## 3. 配置

配置优先级：默认值 < YAML（`NEOFLOW_CONFIG`）< 环境变量。完整变量表见 [README](https://github.com/neopen/neoflow/blob/main/README.md#configuration)，示例文件：

- [configs/config.example.yaml](https://github.com/neopen/neoflow/blob/main/configs/config.example.yaml)
- [.env.example](https://github.com/neopen/neoflow/blob/main/.env.example)

生产建议：

- 使用环境变量注入敏感值（DSN），不把密钥写入镜像。
- 显式设置 `NEOFLOW_ENV=production` 与 `NEOFLOW_LOG_LEVEL=info`。
- 默认直接使用内嵌契约；确需外部覆盖时才将 `NEOFLOW_CONTRACTS_DIR` 指向只读挂载路径。源码无内嵌包运行时可设置 `NEOFLOW_CONTRACTS_CACHE_DIR` 指向持久卷以复用已校验缓存。

## 4. 容器镜像

镜像同时发布到公开的 GHCR 与 Docker Hub：

- GHCR：`ghcr.io/neopen/neoflow`
- Docker Hub：`docker.io/neotems/neoflow`（固定组织 `neotems`）

镜像属性：

- 多架构：`linux/amd64`、`linux/arm64`
- 标签：`0.3.1`、`0.3`、`latest`、`sha-<commit>`（历史版本仍可拉取）
- `0.3.1` 为当前补丁版本（2026-12-25），修复内嵌契约与 Docker/Compose 启动问题
- 构建阶段：`golang:1.27-alpine`，在构建平台交叉编译，`CGO_ENABLED=0`、`-trimpath`、剥离符号；构建时通过 `contractsync` 从版本化契约站点拉取并校验契约包后内嵌
- 运行阶段：`gcr.io/distroless/static-debian12:nonroot`，非 root 用户，仅包含二进制
- 默认监听 `:8080`，默认使用内嵌 Shared Contracts v0.4.0
- 镜像无需挂载契约目录；`docker run` 与 Compose 均可零配置启动

公开包支持匿名拉取，无需登录：

```bash
docker pull neotems/neoflow:latest
# 或
docker pull ghcr.io/neopen/neoflow:latest
```

:::tip 生产环境固定版本
生产环境建议固定到具体版本（如 `neotems/neoflow:0.3.1`）或 digest。
:::

:::warning 镜像可见性
GHCR 包可见性为公开，GitHub 不支持将公开包改回私有（只能删除后重新发布）。不要切换为私有可见性。
:::

直接运行（无需克隆契约仓库或挂载目录）：

```bash
docker run --rm -p 8080:8080 neotems/neoflow:latest
```

仅在需要覆盖内置契约时挂载外部目录：

```bash
docker run --rm -p 8080:8080 \
  -e NEOFLOW_CONTRACTS_DIR=/contracts/schemas \
  -v "$PWD/helpenx-community-contracts:/contracts:ro" \
  neotems/neoflow:latest
```

本地构建：

```bash
make docker-build VERSION=dev
# 或
docker build -t ghcr.io/neopen/neoflow:dev .
```

镜像内没有 shell，排障依赖日志与探针，不使用 `docker exec` 进入容器。

## 5. Docker Compose 一键启动

前置条件：

1. Docker Compose v2。
2. 无需登录 GHCR，镜像可匿名拉取。
3. 无需克隆或挂载契约仓库，镜像已内嵌 Shared Contracts。

```bash
docker compose up -d
```

启动顺序：

1. PostgreSQL 与 Redis 健康检查通过。
2. `migrate` 一次性服务执行数据库迁移。
3. NeoFlow 启动并监听 `http://localhost:8080`。

检查：

```bash
curl http://localhost:8080/readyz
```

常用变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NEOFLOW_IMAGE` | `ghcr.io/neopen/neoflow:latest` | 镜像与标签；生产建议固定版本或 digest |
| `NEOFLOW_PORT` | `8080` | NeoFlow 宿主端口 |
| `POSTGRES_PORT` | `5432` | PostgreSQL 宿主端口 |
| `REDIS_PORT` | `6379` | Redis 宿主端口 |

从源码本地构建并启动：

```bash
make up-build
# 等价于
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

停止：

```bash
docker compose down       # 保留数据卷
docker compose down -v    # 同时删除 PostgreSQL/Redis 数据，谨慎使用
```

日志：`docker compose logs -f neoflow`。

## 6. 生命周期与优雅关闭

进程监听 SIGINT / SIGTERM：

1. 停止接受新连接。
2. 等待在途请求完成，上限为 `NEOFLOW_SHUTDOWN_TIMEOUT`。
3. 超时后强制关闭。
4. 关闭数据库连接池。

容器编排需保证 termination grace period 大于关闭超时。

## 7. 发布

- 合入 `main` 后，release-please 根据 Conventional Commits 创建或更新 release PR。
- 合并 release PR 会创建 `vX.Y.Z` Tag 与 GitHub Release。
- Release 发布后触发 `.github/workflows/release.yml`，由 GoReleaser 构建 linux / darwin / windows × amd64 / arm64，输出 tar.gz（Windows 为 zip）与 `checksums.txt`，并附加到已有 Release，保留 release-please 生成的发布说明。
- 同一个 Release 也会触发 `.github/workflows/publish-image.yml`，构建一次多架构镜像并同时推送到 GHCR（`ghcr.io/neopen/neoflow`）与 Docker Hub（`docker.io/neotems/neoflow`），支持 `linux/amd64` 与 `linux/arm64`，标签为 `X.Y.Z`、`X.Y`、`latest` 与 `sha-<commit>`。
- GHCR 包为公开包，支持匿名拉取；GitHub 不支持公开包改回私有。
- 需要回放某个 Tag 时，手动运行 Release 工作流并填写已有 Tag；镜像回放使用 `gh workflow run publish-image.yml -f tag=vX.Y.Z -f latest=false`。
- 发布前确保 CI 全绿。仓库需配置 [CONTRIBUTING.md](https://github.com/neopen/neoflow/blob/main/CONTRIBUTING.md#ci-secrets) 中列出的 Secrets：`RELEASE_PLEASE_TOKEN`、`DOCKERHUB_USERNAME`、`DOCKERHUB_TOKEN`；Docker Hub 凭据需具备 `neotems` 组织的推送权限，无需 `DOCKERHUB_NAMESPACE`。CI 与发布构建通过 `go run ./cmd/contractsync` 从公开的版本化契约站点拉取并校验归档，无需私有 token。

## 8. 当前限制

| 限制 | 影响 | 计划 |
|---|---|---|
| 无生产备份 | 不具备数据保护承诺 | Phase 17 |
| 无认证与授权 | 依赖网关注入租户头，仅限内网/开发 | Phase 16 |
| 无分布式追踪与状态审计日志 | 排障依赖日志与基础 Outbox 指标 | Phase 16 |
| 单实例 | 无调度所有权与故障切换；Outbox 轮询不跨实例抢占 | Phase 15 |
| 沙箱执行面未包含在 0.3.x | 沙箱策略当前 fail-closed；隔离运行时由伴随组件或后续版本提供 | 后续版本 / 伴随组件 |
| NeoTask 2.0 包待发布 | 跨面执行面接入能力已实现并完成真实联调，正式发布前需使用发布分支 | NeoTask 2.0.0 |
| 运行 I/O 与事件史未实现 | 当前启动运行不接受业务输入，结果只回写状态 | v0.4 |

## 注意事项与建议

- 打包产物（二进制与镜像）构建时从版本化站点拉取并内嵌 Shared Contracts v0.4.0，运行期无外部依赖，无需克隆契约仓库或挂载外部目录；源码未内嵌包时运行期拉取并缓存固定版本；显式设置 `NEOFLOW_CONTRACTS_DIR` 时优先从外部目录加载，加载失败属于致命错误。
- 镜像内无 shell，排障依赖日志与探针，不要 `docker exec` 进入容器。
- 敏感值（DSN）通过环境变量注入，不写入镜像；显式设置 `NEOFLOW_ENV=production` 与 `NEOFLOW_LOG_LEVEL=info`。
- 容器 termination grace period 必须大于 `NEOFLOW_SHUTDOWN_TIMEOUT`。
- 当前无认证与授权、无生产备份，生产注意仅限内网/开发并依赖网关注入租户头。
