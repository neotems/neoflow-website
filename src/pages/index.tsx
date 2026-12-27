import {useEffect} from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './index.module.css';

type QuickLink = {
  tone: 'blue' | 'teal' | 'violet' | 'amber';
  tag: string;
  title: string;
  description: string;
  to: string;
};

type Feature = {
  index: string;
  label: string;
  title: string;
  description: string;
};

type LifecycleStep = {
  index: string;
  label: string;
  title: string;
  description: string;
  meta: string[];
};

type Mechanism = {
  label: string;
  title: string;
  description: string;
  points: string[];
  linkLabel: string;
  linkTo: string;
};

type DocCard = {
  role: string;
  title: string;
  description: string;
  linkLabel: string;
  to: string;
};

type Copy = {
  metaTitle: string;
  metaDescription: string;
  hero: {
    eyebrow: string;
    lead: string;
    meta: string[];
    primary: string;
    secondary: string;
    visualBar: string;
    online: string;
    stack: string[];
  };
  quickLinks: {
    label: string;
    items: QuickLink[];
  };
  capabilities: {
    kicker: string;
    title: string;
    lead: string;
    features: Feature[];
  };
  proof: {
    items: {value: string; label: string; note: string}[];
    noteBefore: string;
    roadmap: string;
    noteAfter: string;
  };
  lifecycle: {
    kicker: string;
    title: string;
    lead: string;
    steps: LifecycleStep[];
    flowLabel: string;
    failureLabel: string;
  };
  quickstart: {
    kicker: string;
    title: string;
    lead: string;
    steps: {index: string; title: string; description: string}[];
    primary: string;
    secondary: string;
    terminalLabel: string;
    terminalComment: string;
    terminalNote: string;
    chips: string[];
  };
  mechanisms: {
    kicker: string;
    title: string;
    lead: string;
    items: Mechanism[];
  };
  architecture: {
    kicker: string;
    title: string;
    lead: string;
    edge: {label: string; nodes: [string, string][]};
    control: {label: string; nodes: [string, string][]};
    exec: {label: string; nodes: [string, string][]};
    data: string[];
  };
  docs: {
    kicker: string;
    title: string;
    lead: string;
    allLabel: string;
    items: DocCard[];
  };
  status: {
    kicker: string;
    title: string;
    lead: string;
    deliveredTitle: string;
    delivered: string[];
    nextTitle: string;
    next: string[];
    links: {label: string; to: string}[];
  };
};

const COPY: Record<'zh-Hans' | 'en', Copy> = {
  'zh-Hans': {
    metaTitle: 'NeoFlow · 分布式工作流控制面',
    metaDescription:
      'HelpenX 分布式工作流控制面：DAG 编排、执行授权、安全恢复与跨面可靠投递，驱动 NeoTask 执行面。',
    hero: {
      eyebrow: 'HelpenX Control Plane',
      lead: '面向长流程与多 Agent 的分布式工作流控制面。负责 Workflow 生命周期、{{b|DAG 编排}}、{{v|执行授权}}、{{t|故障恢复}}与{{a|状态收敛}}，通过 Shared Contracts 驱动 NeoTask 执行面。',
      meta: ['DAG orchestration', 'Lease & Fencing', 'ReplaySafety', 'Outbox delivery'],
      primary: '快速开始',
      secondary: '阅读文档',
      visualBar: 'Control plane',
      online: 'v0.3.1 online',
      stack: ['Shared Contracts 0.4.0', 'PostgreSQL', 'Redis Streams'],
    },
    quickLinks: {
      label: '快速链接',
      items: [
        {
          tone: 'blue',
          tag: 'START',
          title: '快速开始',
          description: '5 分钟在本地跑通控制面',
          to: '/docs/quickstart',
        },
        {
          tone: 'teal',
          tag: 'ARCH',
          title: '架构设计',
          description: '控制面、执行面与 Shared Contracts',
          to: '/docs/architecture',
        },
        {
          tone: 'violet',
          tag: 'AUTH',
          title: '执行授权',
          description: 'Lease、Fencing 与安全恢复',
          to: '/docs/execution-authorization',
        },
        {
          tone: 'amber',
          tag: 'ROADMAP',
          title: '路线图',
          description: '已交付边界、v0.4 与演进方向',
          to: '/docs/roadmap',
        },
      ],
    },
    capabilities: {
      kicker: 'Core capabilities',
      title: '把复杂留给控制面',
      lead: '任务队列无法回答“下一步该运行什么、由谁运行、哪个结果仍然权威”。NeoFlow 把这些决定收敛到一套{{b|可验证的控制面}}。',
      features: [
        {
          index: '01',
          label: 'Contract-first',
          title: '契约优先',
          description:
            '所有跨服务消息由 {{k|Shared Contracts JSON Schema}} 校验，当前内嵌 0.4.0（NeoFlow 画像 92 个 Schema）。字段、状态与版本演进都有明确边界，拒绝私自定义。',
        },
        {
          index: '02',
          label: 'Deterministic DAG',
          title: '确定性编排',
          description:
            '严格校验的 YAML 定义、依赖波次推进、扇出与扇入汇聚。非法 DAG 在入口即被拒绝，{{k|固定版本的 Workflow 不可变}}，不把歧义留到运行时。',
        },
        {
          index: '03',
          label: 'Execution authority',
          title: '授权与代际',
          description:
            '每次派发在同一事务内创建 {{k|Assignment}}、{{k|Lease}} 与 {{k|FencingToken}}。接受截止、续租、过期回收与旧代际拒绝都在控制面收口。',
        },
        {
          index: '04',
          label: 'Safe recovery',
          title: '对账与安全恢复',
          description:
            '心跳失联或 Lease 过期先对账，再按 {{k|ReplaySafety}} 决策：SAFE 自动重排，其余转人工或中止；检查点恢复上下文随新授权下发。',
        },
        {
          index: '05',
          label: 'Durable delivery',
          title: '可靠投递',
          description:
            'PostgreSQL 持有权威状态，{{k|Outbox}} 与业务状态同事务提交；{{k|Redis Streams}} 提供至少一次投递、消费组、ACK 与 Pending 回收，退避重试、死信重放与投递指标可用。',
        },
        {
          index: '06',
          label: 'Cross-plane',
          title: '跨面执行接入',
          description:
            'NeoTask 2.0 的 {{k|neotask[flow]}} 提供四端口、Redis Streams 与 HTTPS Webhook 适配器。5 例真实联调、6 节点双进程 DAG 与 6 类故障矩阵通过，{{a|2.0 包待发布}}。',
        },
      ],
    },
    proof: {
      items: [
        {value: '6', label: '节点双进程 DAG', note: '跨仓 CI 验收'},
        {value: '5', label: '真实联调用例', note: 'NeoFlow × NeoTask'},
        {value: '6', label: '跨面故障类别', note: '故障矩阵通过'},
        {value: '92', label: '内嵌契约 Schema', note: 'Shared Contracts 0.4.0'},
      ],
      noteBefore: '以上为 v0.3.1 已验收结果；能力、限制与后续版本以',
      roadmap: '路线图',
      noteAfter: '为准。',
    },
    lifecycle: {
      kicker: 'How a run converges',
      title: '一次运行如何被收敛',
      lead: '从不可变定义到终态收敛，每一步都由控制面留下可审计的状态与代际，而不是依赖某个 Worker 的自觉上报。',
      steps: [
        {
          index: '01',
          label: 'DEFINE',
          title: '定义',
          description:
            '用 YAML 描述节点与依赖；validate 严格校验 {{k|DAG}}、版本与字段，稳定错误码可直接作为 CI 门禁。',
          meta: ['neoflow.io/v1alpha1', '不可变版本'],
        },
        {
          index: '02',
          label: 'PLAN',
          title: '调度',
          description:
            '按依赖波次、节点/租户优先级、Agent 能力、Worker 容量与沙箱策略匹配，只有满足条件的节点进入派发。',
          meta: ['READY 队列', '能力与容量匹配'],
        },
        {
          index: '03',
          label: 'AUTHORIZE',
          title: '授权',
          description:
            '同一事务创建 Assignment、Lease 与 {{k|FencingToken}}；Worker 在截止前确认，并携带代际在有效期内续租。',
          meta: ['Lease 续租', 'FencingToken'],
        },
        {
          index: '04',
          label: 'EXECUTE',
          title: '执行',
          description:
            '执行面运行节点并回传进度、检查点与终态；暂停、恢复、取消经受控通道下发，拒绝、失败或超时按 {{a|fail-closed}} 收敛。',
          meta: ['neotask[flow]', 'Checkpoint'],
        },
        {
          index: '05',
          label: 'CONVERGE',
          title: '对账',
          description:
            '心跳失联、Lease 过期或状态冲突先对账；只有 {{k|SAFE}} 且条件满足才自动重排，其余进入人工 REQUEUE / ABORT 闭环。',
          meta: ['ReplaySafety', '人工闭环'],
        },
      ],
      flowLabel: 'RUNNING 主链路：READY → ASSIGNED → ACCEPTED → RUNNING → SUCCEEDED',
      failureLabel: '异常分支：LEASE_EXPIRED / HEARTBEAT_LOST → RECONCILE → REQUEUE | MANUAL',
    },
    quickstart: {
      kicker: 'Quick start',
      title: '5 分钟在本地跑通控制面',
      lead: '{{b|PostgreSQL}} 保存权威状态，{{t|Redis Streams}} 负责传输，控制面只负责决策。镜像与发布二进制已内嵌 {{v|Shared Contracts 0.4.0}}，首次启动无需克隆契约仓库。',
      steps: [
        {
          index: '01',
          title: '拉起依赖',
          description: '用 Compose 启动 PostgreSQL 15+ 与 Redis 7+，或直接 docker compose up -d 启动全栈。',
        },
        {
          index: '02',
          title: '迁移并启动',
          description: '迁移必须显式执行；/readyz 同时检查 contracts、database 与 redis 三项依赖。',
        },
        {
          index: '03',
          title: '校验并创建运行',
          description:
            'validate 通过后创建定义与运行；还没有已注册 Worker 时，入口节点保持 READY 是预期行为。',
        },
      ],
      primary: '快速开始',
      secondary: 'CLI 命令',
      terminalLabel: 'bash · local quickstart',
      terminalComment: '# 启动依赖（或直接 docker compose up -d 启动全栈）',
      terminalNote: '也可直接拉取镜像：neotems/neoflow:latest 或 ghcr.io/neopen/neoflow:latest',
      chips: ['Go 1.26+', 'PostgreSQL 15+', 'Redis 7+', 'Shared Contracts 0.4.0'],
    },
    mechanisms: {
      kicker: 'Reliability model',
      title: '故障下依然成立的三条约束',
      lead: '控制面把授权、恢复决策和状态投递分开建模，让“谁有权写结果、能不能重跑、状态如何收敛”都有确定答案。',
      items: [
        {
          label: 'AUTHORITY',
          title: 'Lease + FencingToken',
          description:
            '每次重排都会生成新的 Assignment、Lease 与 {{k|FencingToken}}；旧 Worker 恢复通信后提交旧 execution_id 或 fencing_token 的结果会被直接拒绝。',
          points: [
            '派发、接受截止、撤销与过期在控制面统一收口',
            '续租按 {{k|renewal_id}} 幂等，单次窗口不超过 5 分钟',
            '不提供强制覆盖旧代际的旁路',
          ],
          linkLabel: '查看执行授权',
          linkTo: '/docs/execution-authorization',
        },
        {
          label: 'RECOVERY',
          title: '先对账，再按 ReplaySafety 决策',
          description:
            '心跳超时不等于任务失败。控制面先核对授权与执行状态，再根据 Agent 声明的 {{k|ReplaySafety}} 决定自动重排、转人工或中止。',
          points: [
            '仅 SAFE、代际匹配、有重试额度且存在可用 Worker 时自动 REQUEUE',
            'CONDITIONAL / UNSAFE / UNKNOWN 转人工或中止',
            '人工记录通过 REQUEUE 或 ABORT 幂等闭环',
          ],
          linkLabel: '查看恢复与对账',
          linkTo: '/docs/recovery',
        },
        {
          label: 'CONSISTENCY',
          title: '权威状态 + 事务性 Outbox',
          description:
            '业务状态与 {{k|Outbox}} 消息在同一事务提交，由 Dispatcher 投递到 Redis Streams；投递至少一次，消费端以幂等与 ACK 收敛。',
          points: [
            'Redis 不承担执行授权，丢失后可重建或阻断调度',
            '退避重试、死信查询与重放 CLI 可用',
            '/metrics 暴露 Outbox 尝试、成功、重试与死信计数',
          ],
          linkLabel: '查看传输与消息',
          linkTo: '/docs/transport',
        },
      ],
    },
    architecture: {
      kicker: 'Runtime architecture',
      title: '控制面与执行面各司其职',
      lead: '{{b|NeoFlow}} 持有全局决策与权威状态：定义、调度、授权、恢复与投递。{{t|NeoTask}} 负责本地执行、Checkpoint 与结果上报，双方只通过 {{v|Shared Contracts}} 交互。',
      edge: {
        label: '接入层',
        nodes: [
          ['HTTP API / CLI', '定义、运行、探针、指标'],
          ['Shared Contracts', 'Schema 校验与版本冻结'],
        ],
      },
      control: {
        label: 'NeoFlow 控制面',
        nodes: [
          ['DAG & Scheduler', '依赖波次、优先级、能力与容量'],
          ['Assignment / Lease / Fencing', '授权、续租、过期与旧代际拒绝'],
          ['Recovery & Reconciliation', 'ReplaySafety、检查点恢复、心跳对账'],
          ['Outbox Dispatcher', '退避重试、死信与投递指标'],
        ],
      },
      exec: {
        label: '执行面',
        nodes: [
          ['NeoTask Workers', '注册、心跳、接受与续租'],
          ['Agents & Sandbox Policy', '本地执行、沙箱策略与执行证明'],
          ['Checkpoint', '状态引用、序号与恢复上下文'],
        ],
      },
      data: [
        'PostgreSQL · 权威状态与乐观锁',
        'Redis Streams · 至少一次投递与死信',
        'neotask[flow] · NeoTask 2.0 适配器（待发布）',
      ],
    },
    docs: {
      kicker: 'Explore the docs',
      title: '按角色开始阅读',
      lead: '从本地验证到生产接入，文档覆盖定义、调度、授权、恢复、传输与运维的完整边界。',
      allLabel: '全部文档',
      items: [
        {
          role: '01 · 第一次接触',
          title: '快速开始',
          description: '启动 PostgreSQL、Redis 与控制面，校验定义、启动第一次运行并排查常见失败。',
          linkLabel: '进入快速开始',
          to: '/docs/quickstart',
        },
        {
          role: '02 · 编排作者',
          title: '工作流定义',
          description: 'YAML 结构、节点字段、DAG 规则与版本冻结；用 validate 把非法定义挡在入口。',
          linkLabel: '查看工作流定义',
          to: '/docs/workflow-definition',
        },
        {
          role: '03 · 执行面接入',
          title: '执行授权与恢复',
          description: 'Assignment / Lease / Fencing 语义、续租与撤销规则，以及心跳失联后的 ReplaySafety 对账与恢复决策。',
          linkLabel: '查看执行授权',
          to: '/docs/execution-authorization',
        },
        {
          role: '04 · 运维与 SRE',
          title: '部署与运维',
          description: '镜像与 Compose 部署、GitHub Pages 发布流程，以及探针指标、后台循环与死信重放。',
          linkLabel: '查看部署指南',
          to: '/docs/deployment',
        },
      ],
    },
    status: {
      kicker: 'Status · v0.3.1 · Shared Contracts 0.4.0',
      title: '可靠执行的控制面已交付，跨面闭环已验收',
      lead: '控制面 v0.3.1 内嵌 Shared Contracts 0.4.0：定义与调度、Lease/Fencing、取消/暂停/恢复、检查点生命周期、Recovery 与人工闭环、心跳与状态清单对账、Outbox 死信与指标均已可用。NeoTask 2.0 的 {{t|neotask[flow]}} 适配器已实现并通过真实联调，{{a|2.0 包待发布}}；沙箱隔离运行时延后，当前 sandbox_policy {{a|fail-closed}}。',
      deliveredTitle: '已交付与已验收',
      delivered: [
        'YAML 定义、不可变版本与无副作用校验',
        'DAG 依赖波次、优先级、容量与沙箱准入',
        'Assignment / Lease / Fencing 与取消、暂停、恢复',
        'Checkpoint 生命周期与 ReplaySafety 恢复闭环',
        'Outbox 死信、重放 CLI 与基础指标',
        'NeoTask 2.0 neotask[flow]：5 例联调 + 6 节点 DAG + 6 类故障矩阵',
      ],
      nextTitle: 'v0.4 下一步',
      next: [
        '节点输入/输出与结果持久化',
        '运行事件史与重放基础',
        '持久化定时器、Incident 与 DLQ 重放',
        'Worker 与任务类型版本兼容',
      ],
      links: [
        {label: '本地运行', to: '/docs/quickstart'},
        {label: '版本与边界', to: '/docs/roadmap'},
        {label: '了解架构', to: '/docs/architecture'},
        {label: '部署指南', to: '/docs/deployment'},
      ],
    },
  },
  en: {
    metaTitle: 'NeoFlow · Distributed workflow control plane',
    metaDescription:
      'The HelpenX distributed workflow control plane: DAG orchestration, execution authorization, safe recovery and reliable cross-plane delivery for NeoTask execution.',
    hero: {
      eyebrow: 'HelpenX Control Plane',
      lead: 'A distributed workflow control plane for long-running, multi-agent systems. It owns the workflow lifecycle, {{b|DAG orchestration}}, {{v|execution authorization}}, {{t|recovery}} and {{a|state convergence}}, driving NeoTask execution through shared contracts.',
      meta: ['DAG orchestration', 'Lease & Fencing', 'ReplaySafety', 'Outbox delivery'],
      primary: 'Quick start',
      secondary: 'Read the docs',
      visualBar: 'Control plane',
      online: 'v0.3.1 online',
      stack: ['Shared Contracts 0.4.0', 'PostgreSQL', 'Redis Streams'],
    },
    quickLinks: {
      label: 'Quick links',
      items: [
        {
          tone: 'blue',
          tag: 'START',
          title: 'Quick start',
          description: 'Run the control plane locally in 5 minutes',
          to: '/docs/quickstart',
        },
        {
          tone: 'teal',
          tag: 'ARCH',
          title: 'Architecture',
          description: 'Control plane, execution plane and Shared Contracts',
          to: '/docs/architecture',
        },
        {
          tone: 'violet',
          tag: 'AUTH',
          title: 'Execution authority',
          description: 'Lease, Fencing and safe recovery',
          to: '/docs/execution-authorization',
        },
        {
          tone: 'amber',
          tag: 'ROADMAP',
          title: 'Roadmap',
          description: 'Delivered scope, v0.4 and what comes next',
          to: '/docs/roadmap',
        },
      ],
    },
    capabilities: {
      kicker: 'Core capabilities',
      title: 'Leave the complexity to the control plane',
      lead: 'Task queues cannot answer what should run next, who should run it, or which result is still authoritative. NeoFlow converges those decisions into one {{b|verifiable control plane}}.',
      features: [
        {
          index: '01',
          label: 'Contract-first',
          title: 'Contract-first by construction',
          description:
            'Every cross-service message is validated by {{k|Shared Contracts JSON Schema}}, currently embedding 0.4.0 (92 schemas in the NeoFlow profile). Fields, states and version evolution have explicit boundaries, and private extensions are rejected.',
        },
        {
          index: '02',
          label: 'Deterministic DAG',
          title: 'Deterministic orchestration',
          description:
            'Strictly validated YAML definitions, dependency-wave progression, and fan-out/fan-in convergence. Invalid DAGs are rejected at the gate, and {{k|a pinned workflow version is immutable}} instead of leaving ambiguity for runtime.',
        },
        {
          index: '03',
          label: 'Execution authority',
          title: 'Authorization and generations',
          description:
            'Every dispatch creates an {{k|Assignment}}, {{k|Lease}} and {{k|FencingToken}} in one transaction. Acceptance deadlines, lease renewals, expiry reclamation and stale-generation rejection are enforced by the control plane.',
        },
        {
          index: '04',
          label: 'Safe recovery',
          title: 'Reconciliation and safe recovery',
          description:
            'Lost heartbeats or expired leases are reconciled first, then {{k|ReplaySafety}} decides: SAFE runs are requeued automatically, while the rest go to manual handling or abort. Checkpoint recovery context ships with the new assignment.',
        },
        {
          index: '05',
          label: 'Durable delivery',
          title: 'Durable delivery',
          description:
            'PostgreSQL holds authoritative state and {{k|Outbox}} messages commit in the same transaction; {{k|Redis Streams}} provides at-least-once delivery, consumer groups, ACK and pending reclaim, with backoff retries, dead-letter replay and delivery metrics.',
        },
        {
          index: '06',
          label: 'Cross-plane',
          title: 'Cross-plane execution',
          description:
            'NeoTask 2.0 {{k|neotask[flow]}} provides four ports plus Redis Streams and HTTPS Webhook adapters. Five real integration cases, a 6-node two-process DAG and a 6-class fault matrix passed; {{a|the 2.0 package is pending release}}.',
        },
      ],
    },
    proof: {
      items: [
        {value: '6', label: 'Node two-process DAG', note: 'Cross-repo CI'},
        {value: '5', label: 'Real integration cases', note: 'NeoFlow × NeoTask'},
        {value: '6', label: 'Cross-plane fault classes', note: 'Fault matrix passed'},
        {value: '92', label: 'Embedded contract schemas', note: 'Shared Contracts 0.4.0'},
      ],
      noteBefore:
        'These are validated results for v0.3.1; capabilities, limits and upcoming versions are tracked in the',
      roadmap: 'roadmap',
      noteAfter: '.',
    },
    lifecycle: {
      kicker: 'How a run converges',
      title: 'How a run converges',
      lead: 'From immutable definition to terminal convergence, every step leaves auditable state and a generation in the control plane instead of trusting a worker to report honestly.',
      steps: [
        {
          index: '01',
          label: 'DEFINE',
          title: 'Define',
          description:
            'Describe nodes and dependencies in YAML; validate strictly checks the {{k|DAG}}, version and fields, with stable error codes usable as a CI gate.',
          meta: ['neoflow.io/v1alpha1', 'Immutable version'],
        },
        {
          index: '02',
          label: 'PLAN',
          title: 'Schedule',
          description:
            'Match dependency waves, node/tenant priority, agent capabilities, worker capacity and sandbox policy; only eligible nodes are dispatched.',
          meta: ['READY queue', 'Capability & capacity'],
        },
        {
          index: '03',
          label: 'AUTHORIZE',
          title: 'Authorize',
          description:
            'Create Assignment, Lease and {{k|FencingToken}} in one transaction; the worker accepts before the deadline and renews with its generation inside the lease window.',
          meta: ['Lease renewal', 'FencingToken'],
        },
        {
          index: '04',
          label: 'EXECUTE',
          title: 'Execute',
          description:
            'The execution plane runs nodes and reports progress, checkpoints and terminal state; pause, resume and cancel go through the control channel, and rejection, failure or timeout converges {{a|fail-closed}}.',
          meta: ['neotask[flow]', 'Checkpoint'],
        },
        {
          index: '05',
          label: 'CONVERGE',
          title: 'Reconcile',
          description:
            'Lost heartbeats, expired leases or state conflicts are reconciled first; only {{k|SAFE}} runs meeting all conditions are requeued automatically, and the rest enter the manual REQUEUE / ABORT loop.',
          meta: ['ReplaySafety', 'Manual closure'],
        },
      ],
      flowLabel: 'RUNNING happy path: READY → ASSIGNED → ACCEPTED → RUNNING → SUCCEEDED',
      failureLabel: 'Failure branch: LEASE_EXPIRED / HEARTBEAT_LOST → RECONCILE → REQUEUE | MANUAL',
    },
    quickstart: {
      kicker: 'Quick start',
      title: 'Run the control plane locally in 5 minutes',
      lead: '{{b|PostgreSQL}} keeps authoritative state, {{t|Redis Streams}} carries delivery and the control plane makes decisions. Images and release binaries embed {{v|Shared Contracts 0.4.0}}, so no contract repository clone is needed on first start.',
      steps: [
        {
          index: '01',
          title: 'Start dependencies',
          description: 'Start PostgreSQL 15+ and Redis 7+ with Compose, or run docker compose up -d to bring up the full stack.',
        },
        {
          index: '02',
          title: 'Migrate and start',
          description: 'Migration is always explicit; /readyz checks contracts, database and redis together.',
        },
        {
          index: '03',
          title: 'Validate and create a run',
          description:
            'After validate passes, create the definition and a run; with no registered worker yet, the entry node staying READY is expected.',
        },
      ],
      primary: 'Quick start',
      secondary: 'CLI reference',
      terminalLabel: 'bash · local quickstart',
      terminalComment: '# start dependencies (or: docker compose up -d)',
      terminalNote: 'Or pull the image directly: neotems/neoflow:latest or ghcr.io/neopen/neoflow:latest',
      chips: ['Go 1.26+', 'PostgreSQL 15+', 'Redis 7+', 'Shared Contracts 0.4.0'],
    },
    mechanisms: {
      kicker: 'Reliability model',
      title: 'Three constraints that still hold under failure',
      lead: 'The control plane models authority, recovery decisions and state delivery separately, so "who may write a result, may this rerun, and how state converges" all have definite answers.',
      items: [
        {
          label: 'AUTHORITY',
          title: 'Lease + FencingToken',
          description:
            'Every requeue creates a new Assignment, Lease and {{k|FencingToken}}; when an old worker reconnects, results carrying its old execution_id or fencing_token are rejected outright.',
          points: [
            'Dispatch, acceptance deadlines, revocation and expiry are enforced in the control plane',
            'Renewal is idempotent by {{k|renewal_id}} and capped at a 5-minute window per approval',
            'There is no bypass to force-overwrite a stale generation',
          ],
          linkLabel: 'Execution authorization',
          linkTo: '/docs/execution-authorization',
        },
        {
          label: 'RECOVERY',
          title: 'Reconcile first, then decide by ReplaySafety',
          description:
            'A heartbeat timeout is not a task failure. The control plane reconciles authority and execution state first, then decides to requeue, go manual or abort based on the agent-declared {{k|ReplaySafety}}.',
          points: [
            'Automatic REQUEUE only for SAFE with matching generation, retry budget and an available worker',
            'CONDITIONAL / UNSAFE / UNKNOWN go manual or abort',
            'Manual records close idempotently through REQUEUE or ABORT',
          ],
          linkLabel: 'Recovery and reconciliation',
          linkTo: '/docs/recovery',
        },
        {
          label: 'CONSISTENCY',
          title: 'Authoritative state + transactional Outbox',
          description:
            'Business state and {{k|Outbox}} messages commit in the same transaction and the dispatcher delivers them to Redis Streams; delivery is at-least-once and consumers converge with idempotency and ACK.',
          points: [
            'Redis never holds execution authority and can be rebuilt or blocked on loss',
            'Backoff retries plus dead-letter query and replay CLI are available',
            '/metrics exposes Outbox attempt, success, retry and dead-letter counters',
          ],
          linkLabel: 'Transport and messages',
          linkTo: '/docs/transport',
        },
      ],
    },
    architecture: {
      kicker: 'Runtime architecture',
      title: 'Control plane and execution plane, each with a clear role',
      lead: '{{b|NeoFlow}} holds global decisions and authoritative state: definitions, scheduling, authorization, recovery and delivery. {{t|NeoTask}} owns local execution, checkpoints and result reporting; the two sides interact only through {{v|Shared Contracts}}.',
      edge: {
        label: 'Edge layer',
        nodes: [
          ['HTTP API / CLI', 'Definitions, runs, probes and metrics'],
          ['Shared Contracts', 'Schema validation and frozen versions'],
        ],
      },
      control: {
        label: 'NeoFlow control plane',
        nodes: [
          ['DAG & Scheduler', 'Dependency waves, priority, capability and capacity'],
          ['Assignment / Lease / Fencing', 'Authorization, renewal, expiry and stale-generation rejection'],
          ['Recovery & Reconciliation', 'ReplaySafety, checkpoint recovery and heartbeat reconciliation'],
          ['Outbox Dispatcher', 'Backoff retries, dead letters and delivery metrics'],
        ],
      },
      exec: {
        label: 'Execution plane',
        nodes: [
          ['NeoTask Workers', 'Registration, heartbeat, acceptance and lease renewal'],
          ['Agents & Sandbox Policy', 'Local execution, sandbox policy and execution proofs'],
          ['Checkpoint', 'State references, sequences and recovery context'],
        ],
      },
      data: [
        'PostgreSQL · authoritative state and optimistic locks',
        'Redis Streams · at-least-once delivery and dead letters',
        'neotask[flow] · NeoTask 2.0 adapter (pending release)',
      ],
    },
    docs: {
      kicker: 'Explore the docs',
      title: 'Start reading by role',
      lead: 'From local verification to production integration, the docs cover definitions, scheduling, authorization, recovery, transport and operations.',
      allLabel: 'All docs',
      items: [
        {
          role: '01 · First contact',
          title: 'Quick start',
          description: 'Start PostgreSQL, Redis and the control plane, validate a definition, launch a first run and troubleshoot common failures.',
          linkLabel: 'Open quick start',
          to: '/docs/quickstart',
        },
        {
          role: '02 · Workflow author',
          title: 'Workflow definition',
          description: 'YAML structure, node fields, DAG rules and version freezing; use validate to stop invalid definitions at the gate.',
          linkLabel: 'Read workflow definition',
          to: '/docs/workflow-definition',
        },
        {
          role: '03 · Execution integration',
          title: 'Authorization and recovery',
          description: 'Assignment / Lease / Fencing semantics, renewal and revocation rules, plus ReplaySafety reconciliation after lost heartbeats.',
          linkLabel: 'Read execution authorization',
          to: '/docs/execution-authorization',
        },
        {
          role: '04 · Operations and SRE',
          title: 'Deployment and operations',
          description: 'Image and Compose deployment, GitHub Pages release flow, plus probes, metrics, background loops and dead-letter replay.',
          linkLabel: 'Read the deployment guide',
          to: '/docs/deployment',
        },
      ],
    },
    status: {
      kicker: 'Status · v0.3.1 · Shared Contracts 0.4.0',
      title: 'The reliable control plane is delivered and the cross-plane loop is validated',
      lead: 'Control plane v0.3.1 embeds Shared Contracts 0.4.0: definitions and scheduling, Lease/Fencing, cancel/pause/resume, checkpoint lifecycle, Recovery and manual closure, heartbeat and inventory reconciliation, Outbox dead letters and metrics are available. NeoTask 2.0 {{t|neotask[flow]}} is implemented and passed real integration; {{a|the 2.0 package is pending release}}, and the isolated sandbox runtime is deferred with sandbox_policy {{a|fail-closed}}.',
      deliveredTitle: 'Delivered and validated',
      delivered: [
        'YAML definitions, immutable versions and side-effect-free validation',
        'DAG dependency waves, priority, capacity and sandbox admission',
        'Assignment / Lease / Fencing plus cancel, pause and resume',
        'Checkpoint lifecycle and ReplaySafety recovery loop',
        'Outbox dead letters, replay CLI and baseline metrics',
        'NeoTask 2.0 neotask[flow]: 5 integration cases + 6-node DAG + 6 fault classes',
      ],
      nextTitle: 'Next in v0.4',
      next: [
        'Node inputs/outputs and result persistence',
        'Run event history and replay foundation',
        'Durable timers, Incident and DLQ replay',
        'Worker and task-type version compatibility',
      ],
      links: [
        {label: 'Run locally', to: '/docs/quickstart'},
        {label: 'Versions and boundaries', to: '/docs/roadmap'},
        {label: 'Explore the architecture', to: '/docs/architecture'},
        {label: 'Deployment guide', to: '/docs/deployment'},
      ],
    },
  },
};

const TERMINAL_LINES: {prompt?: string; text: string; comment?: boolean}[] = [
  {prompt: '$', text: 'docker compose up -d postgres redis'},
  {text: ''},
  {prompt: '$', text: "export NEOFLOW_DB_DSN='postgres://neoflow:neoflow@localhost:5432/neoflow?sslmode=disable'"},
  {prompt: '$', text: "export NEOFLOW_REDIS_URL='redis://localhost:6379/0'"},
  {text: ''},
  {prompt: '$', text: 'go run ./cmd/neoflow migrate'},
  {prompt: '$', text: 'go run ./cmd/neoflow'},
  {text: ''},
  {prompt: '$', text: 'curl -s http://localhost:8080/readyz'},
  {comment: true, text: '# readyz: contracts · database · redis'},
];

const QUICK_TONE_CLASS: Record<QuickLink['tone'], string> = {
  blue: styles.quickBlue,
  teal: styles.quickTeal,
  violet: styles.quickViolet,
  amber: styles.quickAmber,
};

const KEYWORD_CLASS: Record<string, string> = {
  b: styles.kwBlue,
  t: styles.kwTeal,
  v: styles.kwViolet,
  a: styles.kwAmber,
  k: styles.kwAccent,
};

const RICH_TOKEN = /(\{\{[btvak]\|[^}]+\}\})/g;
const RICH_PART = /^\{\{([btvak])\|([^}]+)\}\}$/;

function renderRich(text: string) {
  return text.split(RICH_TOKEN).map((part, index) => {
    const match = part.match(RICH_PART);
    if (!match) {
      return part;
    }
    return (
      <span className={`${styles.keyword} ${KEYWORD_CLASS[match[1]]}`} key={index}>
        {match[2]}
      </span>
    );
  });
}

export default function Home() {
  const {i18n} = useDocusaurusContext();
  const t = COPY[i18n.currentLocale === 'en' ? 'en' : 'zh-Hans'];
  const terminalLines: {prompt?: string; text: string; comment?: boolean}[] = [
    {comment: true, text: t.quickstart.terminalComment},
    ...TERMINAL_LINES,
  ];

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) {
      return;
    }
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)
    ) {
      nodes.forEach((node) => node.classList.add(styles.revealVisible));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add(styles.revealVisible);
            observer.unobserve(entry.target);
          }
        });
      },
      {rootMargin: '0px 0px -8% 0px', threshold: 0.08},
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <Layout title={t.metaTitle} description={t.metaDescription}>
      <header className={styles.hero}>
        <div className={`container ${styles.heroGrid}`}>
          <div className={styles.copy}>
            <span className={styles.eyebrow}>
              <span className={styles.eyebrowDot} />
              {t.hero.eyebrow}
            </span>
            <h1 className={styles.title}>NeoFlow</h1>
            <p className={styles.lead}>{renderRich(t.hero.lead)}</p>
            <ul className={styles.meta}>
              {t.hero.meta.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className={styles.actions}>
              <Link className={styles.primaryAction} to="/docs/quickstart">
                {t.hero.primary}
                <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.secondaryAction} to="/docs">
                {t.hero.secondary}
              </Link>
            </div>
          </div>

          <div className={styles.visual}>
            <div className={styles.visualBar}>
              <span>{t.hero.visualBar}</span>
              <span className={styles.online}>
                <span className={styles.onlineDot} />
                {t.hero.online}
              </span>
            </div>
            <svg
              className={styles.diagram}
              viewBox="0 0 520 372"
              role="img"
              aria-label="NeoFlow control plane orchestration diagram"
            >
              <path className={styles.edge} d="M230 77H290" />
              <path className={styles.edge} d="M135 106V168" />
              <path className={styles.edge} d="M385 106V168" />
              <path className={styles.edgeAccent} d="M233 197H287" />
              <path className={styles.edge} d="M135 226V266H260V292" />
              <path className={styles.edge} d="M385 226V266H260V292" />

              <circle className={styles.dot} cx="260" cy="77" r="3" />
              <circle className={styles.dotAccent} cx="260" cy="197" r="3" />
              <circle className={styles.dot} cx="260" cy="266" r="3" />

              <g>
                <rect className={styles.node} x="40" y="48" width="190" height="58" rx="10" />
                <text className={styles.nodeTitle} x="58" y="74">
                  Workflow
                </text>
                <text className={styles.nodeMeta} x="58" y="92">
                  DEFINE
                </text>
              </g>
              <g>
                <rect className={styles.node} x="290" y="48" width="190" height="58" rx="10" />
                <text className={styles.nodeTitle} x="308" y="74">
                  Scheduler
                </text>
                <text className={styles.nodeMeta} x="308" y="92">
                  PLAN
                </text>
              </g>
              <g>
                <rect
                  className={`${styles.node} ${styles.nodeAccent}`}
                  x="40"
                  y="168"
                  width="190"
                  height="58"
                  rx="10"
                />
                <text className={styles.nodeTitle} x="58" y="194">
                  Assignment
                </text>
                <text className={styles.nodeMetaAccent} x="58" y="212">
                  AUTHORIZE
                </text>
              </g>
              <g>
                <rect className={styles.node} x="290" y="168" width="190" height="58" rx="10" />
                <text className={styles.nodeTitle} x="308" y="194">
                  NeoTask
                </text>
                <text className={styles.nodeMeta} x="308" y="212">
                  EXECUTE
                </text>
              </g>
              <g>
                <rect className={styles.nodeState} x="170" y="292" width="180" height="54" rx="10" />
                <text className={styles.nodeTitleState} x="188" y="316">
                  State
                </text>
                <text className={styles.nodeMetaState} x="188" y="334">
                  CONVERGE
                </text>
              </g>
            </svg>
            <div className={styles.stack}>
              {t.hero.stack.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </div>

        <div className={`container ${styles.quickLinksWrap}`}>
          <div className={styles.quickLinksHead}>
            <span className={styles.quickLinksLabel}>{t.quickLinks.label}</span>
          </div>
          <nav className={styles.quickLinks} aria-label={t.quickLinks.label}>
            {t.quickLinks.items.map((item) => (
              <Link
                className={`${styles.quickLink} ${QUICK_TONE_CLASS[item.tone]}`}
                to={item.to}
                key={item.tag}
              >
                <span className={styles.quickLinkTop}>
                  <span className={styles.quickLinkTag}>{item.tag}</span>
                  <span className={styles.quickLinkArrow} aria-hidden="true">
                    →
                  </span>
                </span>
                <strong>{item.title}</strong>
                <span className={styles.quickLinkDesc}>{item.description}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main>
        <section className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.capabilities.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.capabilities.title}</h2>
              <p className={styles.sectionLead}>{renderRich(t.capabilities.lead)}</p>
            </div>

            <div className={`${styles.features} ${styles.reveal}`} data-reveal>
              {t.capabilities.features.map((feature) => (
                <article className={styles.feature} key={feature.index}>
                  <div className={styles.featureTop}>
                    <span className={styles.featureIndex}>{feature.index}</span>
                    <span className={styles.featureLabel}>{feature.label}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{renderRich(feature.description)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.proofSection}>
          <div className="container">
            <div className={`${styles.proofGrid} ${styles.reveal}`} data-reveal>
              {t.proof.items.map((proof) => (
                <div className={styles.proof} key={proof.label}>
                  <span className={styles.proofValue}>{proof.value}</span>
                  <span className={styles.proofLabel}>{proof.label}</span>
                  <span className={styles.proofNote}>{proof.note}</span>
                </div>
              ))}
            </div>
            <p className={styles.proofFootnote}>
              {t.proof.noteBefore}
              <Link to="/docs/roadmap">{t.proof.roadmap}</Link>
              {t.proof.noteAfter}
            </p>
          </div>
        </section>

        <section className={styles.lifecycleSection}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.lifecycle.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.lifecycle.title}</h2>
              <p className={styles.sectionLead}>{renderRich(t.lifecycle.lead)}</p>
            </div>

            <div className={`${styles.lifecycleGrid} ${styles.reveal}`} data-reveal>
              {t.lifecycle.steps.map((step) => (
                <article className={styles.lifeStep} key={step.index}>
                  <div className={styles.lifeStepTop}>
                    <span className={styles.lifeStepIndex}>{step.index}</span>
                    <span className={styles.lifeStepLabel}>{step.label}</span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{renderRich(step.description)}</p>
                  <ul className={styles.lifeStepMeta}>
                    {step.meta.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div className={styles.flowBar}>
              <span className={styles.flowAccent}>{t.lifecycle.flowLabel}</span>
              <span>{t.lifecycle.failureLabel}</span>
            </div>
          </div>
        </section>

        <section className={styles.quickstartSection}>
          <div className="container">
            <div className={`${styles.quickstartPanel} ${styles.reveal}`} data-reveal>
              <div className={styles.quickCopy}>
                <p className={styles.kicker}>{t.quickstart.kicker}</p>
                <h2 className={styles.quickTitle}>{t.quickstart.title}</h2>
                <p className={styles.quickLead}>{renderRich(t.quickstart.lead)}</p>

                <ol className={styles.quickSteps}>
                  {t.quickstart.steps.map((step) => (
                    <li key={step.index}>
                      <span className={styles.quickStepIndex}>{step.index}</span>
                      <div>
                        <strong>{step.title}</strong>
                        <p>{renderRich(step.description)}</p>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className={styles.quickActions}>
                  <Link className={styles.primaryAction} to="/docs/quickstart">
                    {t.quickstart.primary}
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link className={styles.secondaryAction} to="/docs/cli">
                    {t.quickstart.secondary}
                  </Link>
                </div>
              </div>

              <div className={styles.terminalWrap}>
                <div className={styles.terminal}>
                  <div className={styles.terminalBar}>
                    <span className={styles.terminalDots} aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span className={styles.terminalTitle}>{t.quickstart.terminalLabel}</span>
                  </div>
                  <pre className={styles.terminalBody}>
                    <code>
                      {terminalLines.map((line, index) => (
                        <span
                          className={
                            line.comment ? styles.cmdComment : styles.cmdLine
                          }
                          key={index}
                        >
                          {line.comment ? (
                            `${line.text}\n`
                          ) : line.text === '' ? (
                            '\n'
                          ) : (
                            <>
                              <span className={styles.cmdPrompt}>{line.prompt} </span>
                              {line.text}
                              {'\n'}
                            </>
                          )}
                        </span>
                      ))}
                    </code>
                  </pre>
                </div>
                <p className={styles.terminalNote}>{t.quickstart.terminalNote}</p>
                <div className={styles.quickChips}>
                  {t.quickstart.chips.map((chip) => (
                    <span key={chip}>{chip}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.mechanismsSection}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.mechanisms.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.mechanisms.title}</h2>
              <p className={styles.sectionLead}>{renderRich(t.mechanisms.lead)}</p>
            </div>

            <div className={`${styles.mechanismsGrid} ${styles.reveal}`} data-reveal>
              {t.mechanisms.items.map((item) => (
                <article className={styles.mechanism} key={item.label}>
                  <span className={styles.mechanismLabel}>{item.label}</span>
                  <h3>{item.title}</h3>
                  <p className={styles.mechanismDesc}>{renderRich(item.description)}</p>
                  <ul className={styles.mechanismPoints}>
                    {item.points.map((point) => (
                      <li key={point}>{renderRich(point)}</li>
                    ))}
                  </ul>
                  <Link className={styles.mechanismLink} to={item.linkTo}>
                    <span>{item.linkLabel}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.architectureSection}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.architecture.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.architecture.title}</h2>
              <p className={styles.sectionLead}>{renderRich(t.architecture.lead)}</p>
            </div>

            <div className={`${styles.architectureBoard} ${styles.reveal}`} data-reveal>
              <div className={`${styles.archColumn} ${styles.archEdge}`}>
                <span className={styles.archLabel}>{t.architecture.edge.label}</span>
                {t.architecture.edge.nodes.map(([name, desc]) => (
                  <div className={styles.archNode} key={name}>
                    <strong>{name}</strong>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>

              <div className={styles.archArrow} aria-hidden="true">→</div>

              <div className={`${styles.archColumn} ${styles.archPrimary}`}>
                <span className={styles.archLabel}>{t.architecture.control.label}</span>
                {t.architecture.control.nodes.map(([name, desc]) => (
                  <div className={styles.archNode} key={name}>
                    <strong>{name}</strong>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>

              <div className={styles.archArrow} aria-hidden="true">→</div>

              <div className={`${styles.archColumn} ${styles.archExec}`}>
                <span className={styles.archLabel}>{t.architecture.exec.label}</span>
                {t.architecture.exec.nodes.map(([name, desc]) => (
                  <div className={styles.archNode} key={name}>
                    <strong>{name}</strong>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.archData}>
              {t.architecture.data.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.docsSection}>
          <div className="container">
            <div className={`${styles.sectionHeader} ${styles.docsHeader}`}>
              <div>
                <p className={styles.kicker}>{t.docs.kicker}</p>
                <h2 className={styles.sectionTitle}>{t.docs.title}</h2>
                <p className={styles.sectionLead}>{t.docs.lead}</p>
              </div>
              <Link className={styles.docsAll} to="/docs">
                <span>{t.docs.allLabel}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className={`${styles.docsGrid} ${styles.reveal}`} data-reveal>
              {t.docs.items.map((item) => (
                <Link className={styles.docCard} to={item.to} key={item.title}>
                  <span className={styles.docRole}>{item.role}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <span className={styles.docLink}>
                    {item.linkLabel}
                    <span aria-hidden="true">→</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.statusSection}>
          <div className={`container ${styles.statusPanel} ${styles.reveal}`} data-reveal>
            <div>
              <p className={styles.kicker}>{t.status.kicker}</p>
              <h2 className={styles.statusTitle}>{t.status.title}</h2>
              <p className={styles.statusLead}>{renderRich(t.status.lead)}</p>
            </div>
            <div className={styles.statusLinks}>
              {t.status.links.map((link) => (
                <Link className={styles.statusLink} to={link.to} key={link.to}>
                  <span>{link.label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </div>

            <div className={styles.statusColumns}>
              <div className={styles.statusColumn}>
                <h3>{t.status.deliveredTitle}</h3>
                <ul>
                  {t.status.delivered.map((item) => (
                    <li key={item}>
                      <span className={styles.statusMark} aria-hidden="true">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.statusColumn}>
                <h3>{t.status.nextTitle}</h3>
                <ul>
                  {t.status.next.map((item) => (
                    <li key={item}>
                      <span className={`${styles.statusMark} ${styles.statusMarkNext}`} aria-hidden="true">+</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}
