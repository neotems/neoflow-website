# AGENTS.md

本文件面向参与本仓库维护的 AI 编程助手与开发者，说明 NeoFlow 官网的定位、约束、开发规范与内容边界。修改本仓库前请先阅读本文。

## 项目定位

| 项 | 值 |
| --- | --- |
| 官网 | https://flow.helpenx.com |
| 官网仓库 | https://github.com/neotems/neoflow-website （`main` 分支） |
| 产品源码 | https://github.com/neopen/neoflow |
| 镜像 | Docker Hub `neotems/neoflow` · GHCR `ghcr.io/neopen/neoflow` |
| 契约 | Shared Contracts v0.4.0，在线地址 https://contracts.helpenx.com/ |
| 技术博客 | https://pengline.cn |
| 更新日志 / 社区 | https://github.com/neopen/neoflow/releases · https://github.com/neopen/neoflow/discussions |
| 联系邮箱 | neopen.dev@gmail.com |
| 产品定位 | HelpenX 分布式工作流控制面 |
| 技术栈 | Docusaurus 3.10.2 + React 19 + TypeScript，Node.js ≥ 20（GitHub Actions 使用 Node 24），本地全文检索、Mermaid 图表 + 缩放预览 |

## 常用命令

```bash
npm ci
npm start              # 本地开发
npm run build          # 构建全部语言，产物在 build/
npm run serve          # 预览构建产物
npm run typecheck      # TypeScript 类型检查
```

改动文档或页面后必须执行 `npm run build` 验证，确保中英文均可构建且无新增死链 / 断链警告。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `docs/` | 文档源文件（扁平 Markdown，共 18 篇），当前为单版本结构，未启用 `versioned_docs` |
| `i18n/en/docusaurus-plugin-content-docs/current/` | 英文文档翻译，与 `docs/` 逐页对应 |
| `i18n/en/docusaurus-plugin-content-docs/current.json` | 侧边栏分类英文翻译（按 `sidebar.docs.category.<中文分类名>` 精确匹配） |
| `i18n/en/docusaurus-theme-classic/navbar.json` | 导航项英文翻译（按 `item.label.<中文标签>` 精确匹配） |
| `sidebars.ts` | 手写侧边栏分类与文档顺序 |
| `docusaurus.config.ts` | 站点配置；站点地址可通过 `DOCUSAURUS_SITE_URL`、`DOCUSAURUS_BASE_URL` 覆盖 |
| `src/pages/index.tsx`、`src/pages/index.module.css` | 首页 |
| `src/css/custom.css` | 全局样式 |
| `src/clientModules/mermaidZoom.ts` | Mermaid 图表全屏缩放客户端模块（内含 `d3-transition` 修复） |
| `static/CNAME` | 自定义域名 `flow.helpenx.com`（不要随意改动） |
| `docs/README.md` | 文档总览页（`slug: /docs` 入口） |

## 文档与内容规则

1. **单版本现状**：当前没有 `versions.json` 与 `versioned_docs/`，文档只有当前版本；如未来启用版本管理，遵循「保留各版本独立路径 + `/docs/latest/` 别名指向最新版本，升级只改 `versions.json`」的通用规则，不要散落手写路径。
2. **中英文同步**：中文为准，`docs/` 与英文翻译目录逐页同步。新增/重命名/删除文档时同步更新 `sidebars.ts`、英文翻译文件（或删除对应英文文件）。
3. **侧边栏与导航翻译**：`sidebars.ts` 的分类标签为中文，英文翻译位于 `i18n/en/docusaurus-plugin-content-docs/current.json`；导航标签英文翻译位于 `i18n/en/docusaurus-theme-classic/navbar.json`。新增分类或导航项必须同步补翻译，否则英文环境显示中文。
4. **官网文档风格**：清晰易懂、少废话、有依据；每个知识点尽量包含「使用场景」「注意事项与建议」；参数/字段/命令优先表格化；说明页精简，参考页保持完整。
5. **功能描述真实**：只描述 NeoFlow 实际能力与当前边界，不把路线图（`docs/roadmap.md`）中的计划写成已交付特性。文档与 `docs/roadmap.md` 状态必须一致。
6. **契约与版本引用**：契约基线统一指向 https://contracts.helpenx.com/ ；当前内嵌 Shared Contracts v0.4.0（NeoFlow 默认画像 92 个 Schema），可用 `NEOFLOW_CONTRACTS_DIR` 覆盖外部目录。契约版本或内嵌状态变化时需同步核对 `docs/quickstart.md`、`docs/deployment.md`、`docs/README.md` 与英文翻译。
7. **Docker 镜像规范**：拉取命令统一写 `neotems/neoflow`（Docker Hub）与 `ghcr.io/neopen/neoflow`（GHCR）；发布同时推送到两处，支持 `linux/amd64` 与 `linux/arm64`，标签为 `X.Y.Z`、`X.Y`、`latest` 与 `sha-<commit>`；生产建议固定版本或 digest。不要写旧组织名或未经确认的镜像地址。

## Mermaid 图表

- 本站使用 ```` ```mermaid ```` 代码围栏，由 `@docusaurus/theme-mermaid` 渲染。
- 图表缩放 / 全屏预览由 `src/clientModules/mermaidZoom.ts` 提供；文件内已显式 `import 'd3-transition'`（修复 webpack 摇树导致的 `tooltipElem.transition is not a function`），不要删除。
- 修改 Mermaid 后执行构建并检查页面渲染。

## 通用开发约束

- 所有官网联系邮箱统一使用 `neopen.dev@gmail.com`；页脚「联系邮箱」已验证渲染为 `mailto:` 链接。
- 手工引用 CSS / JS 静态资源时必须追加版本号（如 `?v=1`），避免浏览器缓存导致更新不生效；构建产物自带哈希的资源除外。
- 通用能力优先沉淀常量与统一配置，按标准架构与合适的设计模式实现。
- 表格样式不要强制 `display: table; width: 100%`，否则会覆盖默认横向滚动，导致超宽表格溢出页面。
- 前端交互提示不要使用原生 `alert` / `confirm`，沿用站点现有组件与样式。
- 顶部「生态」菜单（HelpenX Hub、NeoTask SDK、Shared Contracts、Docker Hub、技术博客、更新日志、社区交流）改动时，同步维护 `i18n/en/docusaurus-theme-classic/navbar.json`。
- 提交按功能分次进行，并按 `docs` / `chore` / `feat` / `fix` 等类型分别提交；完成开发后先提交 Git，再触发部署。
- 推送到 `main` 会自动触发 `.github/workflows/deploy-docusaurus.yml` 部署到 GitHub Pages（仅当 `docs/`、`i18n/`、`src/`、`static/`、配置或工作流文件变化时触发）；未确认前不要推送。

## 内容特别说明

- 文档模块：开始使用（`README.md`、`quickstart.md`、`deployment.md`）、功能详解（`workflow-definition`、`scheduling`、`execution-authorization`、`recovery`、`sandbox`）、核心概念（`architecture`、`domain-model`、`state-machine`、`database`）、接口与协议（`api`、`transport`）、运行与维护（`operations`）、参考（`cli`、`configuration`）、版本规划（`roadmap`）。
- 定位是 HelpenX 生态的分布式工作流控制面，与 HelpenX Hub、NeoTask SDK、Shared Contracts 共同构成生态入口；生态链接统一使用 `https://helpenx.com/`、`https://task.helpenx.com/`、`https://contracts.helpenx.com/`。
- `docusaurus.config.ts` 中 `onBrokenLinks: 'warn'`，但维护时仍应主动消除断链，不要新增死链。
- 首页与配置中的品牌文案、页脚版权（`© NeoFlow · 由 NeoPen 作者维护 · 基于 Apache-2.0 许可证开源`）保持现有风格。
