import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './index.module.css';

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
  capabilities: {
    kicker: string;
    title: string;
    lead: string;
    features: {index: string; label: string; title: string; description: string}[];
  };
  proof: {
    items: {value: string; label: string; note: string}[];
    noteBefore: string;
    roadmap: string;
    noteAfter: string;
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
  status: {
    kicker: string;
    title: string;
    lead: string;
    links: string[];
  };
};

const COPY: Record<'zh-Hans' | 'en', Copy> = {
  'zh-Hans': {
    metaTitle: 'NeoFlow · 分布式工作流控制面',
    metaDescription: 'HelpenX 分布式工作流控制面：DAG 编排、执行授权与可靠状态收敛。',
    hero: {
      eyebrow: 'HelpenX Control Plane',
      lead: '面向长流程与多 Agent 的分布式工作流控制面。负责 Workflow 生命周期、DAG 编排、执行授权、故障恢复与状态收敛，通过共享契约驱动 NeoTask 执行面。',
      meta: ['DAG orchestration', 'Lease & Fencing', 'ReplaySafety', 'Outbox delivery'],
      primary: '快速开始',
      secondary: '阅读文档',
      visualBar: 'Control plane',
      online: 'online',
      stack: ['JSON Schema', 'PostgreSQL', 'Redis Streams'],
    },
    capabilities: {
      kicker: 'Core capabilities',
      title: '把复杂留给控制面',
      lead: '任务队列无法回答“下一步该运行什么、由谁运行、哪个结果仍然权威”。NeoFlow 把这些决定收敛到一套可验证的控制面。',
      features: [
        {
          index: '01',
          label: 'Contract-first',
          title: '契约优先',
          description:
            '所有跨服务消息由 Shared Contracts JSON Schema 校验。字段、状态与版本演进都有明确边界，拒绝私自定义。',
        },
        {
          index: '02',
          label: 'Deterministic DAG',
          title: '确定性编排',
          description:
            '严格校验的 YAML 定义、依赖波次推进、扇出与扇入汇聚。非法 DAG 在入口即被拒绝，不把歧义留到运行时。',
        },
        {
          index: '03',
          label: 'Execution authority',
          title: '授权与代际',
          description:
            '每次派发创建新的 Assignment、Lease 与 FencingToken。接受截止、续租、过期回收与旧代际拒绝都在控制面收口。',
        },
        {
          index: '04',
          label: 'Safe recovery',
          title: '安全恢复',
          description:
            '心跳失联先对账，再按 ReplaySafety 决策：SAFE 自动重排，其余转人工或中止。检查点恢复上下文随新任务下发。',
        },
      ],
    },
    proof: {
      items: [
        {value: '≤ 1s', label: 'READY → ASSIGNED p95', note: '设计目标'},
        {value: '≤ 5s', label: 'Outbox 投递 p95', note: '设计目标'},
        {value: '≤ 60s', label: 'SAFE 场景恢复 p95', note: '设计目标'},
        {value: '0', label: '跨服务私有字段', note: '契约约束'},
      ],
      noteBefore: '以上为设计目标，待压测校准；不是当前 SLA。已交付能力与边界以',
      roadmap: '路线图',
      noteAfter: '为准。',
    },
    architecture: {
      kicker: 'Runtime architecture',
      title: '控制面与执行面各司其职',
      lead: 'NeoFlow 只持有全局决策与权威状态：定义、调度、授权、恢复与投递。NeoTask 负责本地执行、Checkpoint 与结果上报，双方只通过 Shared Contracts 交互。',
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
          ['Agents & Sandbox', '本地执行、沙箱与执行证明'],
          ['Checkpoint', '状态引用、序号与恢复上下文'],
        ],
      },
      data: [
        'PostgreSQL · 权威状态与乐观锁',
        'Redis Streams · 至少一次投递与死信',
        'NeoTask bridge · 联调进行中',
      ],
    },
    status: {
      kicker: 'Status · v0.3 control plane',
      title: '可靠执行的控制面已成形',
      lead: '定义与调度、Assignment/Lease/Fencing、取消/暂停/恢复、超时重试、检查点、ReplaySafety 恢复、心跳对账、Outbox 死信与基础指标均已可用。NeoTask 1.x 尚未接入 NeoFlow consumer/reporter，真实执行面闭环仍依赖契约兼容 Worker 验证。',
      links: ['本地运行', '版本与边界', '了解架构'],
    },
  },
  en: {
    metaTitle: 'NeoFlow · Distributed workflow control plane',
    metaDescription:
      'The HelpenX distributed workflow control plane: DAG orchestration, execution authorization and reliable state convergence.',
    hero: {
      eyebrow: 'HelpenX Control Plane',
      lead: 'A distributed workflow control plane for long-running, multi-agent systems. It owns the workflow lifecycle, DAG orchestration, execution authorization, recovery and state convergence, driving NeoTask workers through shared contracts.',
      meta: ['DAG orchestration', 'Lease & Fencing', 'ReplaySafety', 'Outbox delivery'],
      primary: 'Quick start',
      secondary: 'Read the docs',
      visualBar: 'Control plane',
      online: 'online',
      stack: ['JSON Schema', 'PostgreSQL', 'Redis Streams'],
    },
    capabilities: {
      kicker: 'Core capabilities',
      title: 'Leave the complexity to the control plane',
      lead: 'Task queues cannot answer what should run next, who should run it, or which result is still authoritative. NeoFlow converges those decisions into one verifiable control plane.',
      features: [
        {
          index: '01',
          label: 'Contract-first',
          title: 'Contract-first by construction',
          description:
            'Every cross-service message is validated by Shared Contracts JSON Schema. Fields, states and version evolution have explicit boundaries, and private extensions are rejected.',
        },
        {
          index: '02',
          label: 'Deterministic DAG',
          title: 'Deterministic orchestration',
          description:
            'Strictly validated YAML definitions, dependency-wave progression, and fan-out/fan-in convergence. Invalid DAGs are rejected at the gate instead of leaving ambiguity for runtime.',
        },
        {
          index: '03',
          label: 'Execution authority',
          title: 'Authorization and generations',
          description:
            'Every dispatch creates a new Assignment, Lease and FencingToken. Acceptance deadlines, lease renewals, expiry reclamation and stale-generation rejection are enforced by the control plane.',
        },
        {
          index: '04',
          label: 'Safe recovery',
          title: 'Safe recovery',
          description:
            'Lost heartbeats are reconciled first, then ReplaySafety decides: SAFE runs are requeued automatically, while the rest go to manual handling or abort. Checkpoint recovery context ships with the new assignment.',
        },
      ],
    },
    proof: {
      items: [
        {value: '≤ 1s', label: 'READY → ASSIGNED p95', note: 'Design target'},
        {value: '≤ 5s', label: 'Outbox delivery p95', note: 'Design target'},
        {value: '≤ 60s', label: 'SAFE recovery p95', note: 'Design target'},
        {value: '0', label: 'Cross-service private fields', note: 'Contract guarantee'},
      ],
      noteBefore:
        'These are design targets pending benchmark calibration, not current SLAs. Delivered capabilities and boundaries are tracked in the',
      roadmap: 'roadmap',
      noteAfter: '.',
    },
    architecture: {
      kicker: 'Runtime architecture',
      title: 'Control plane and execution plane, each with a clear role',
      lead: 'NeoFlow holds only global decisions and authoritative state: definitions, scheduling, authorization, recovery and delivery. NeoTask owns local execution, checkpoints and result reporting; the two sides interact only through Shared Contracts.',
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
          ['Agents & Sandbox', 'Local execution, sandboxing and execution proofs'],
          ['Checkpoint', 'State references, sequences and recovery context'],
        ],
      },
      data: [
        'PostgreSQL · authoritative state and optimistic locks',
        'Redis Streams · at-least-once delivery and dead letters',
        'NeoTask bridge · integration in progress',
      ],
    },
    status: {
      kicker: 'Status · v0.3 control plane',
      title: 'The control plane for reliable execution is in place',
      lead: 'Definitions and scheduling, Assignment/Lease/Fencing, cancel/pause/resume, timeout retries, checkpoints, ReplaySafety recovery, heartbeat reconciliation, Outbox dead letters and baseline metrics are available. NeoTask 1.x has not yet integrated a NeoFlow consumer/reporter, so the real execution-plane loop is still verified by a contract-compatible worker stand-in.',
      links: ['Run locally', 'Versions and boundaries', 'Explore the architecture'],
    },
  },
};

export default function Home() {
  const {i18n} = useDocusaurusContext();
  const t = COPY[i18n.currentLocale === 'en' ? 'en' : 'zh-Hans'];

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
            <p className={styles.lead}>{t.hero.lead}</p>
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
              aria-label="NeoFlow 控制面编排示意图"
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
                  Execution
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
      </header>

      <main>
        <section className={styles.section}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.capabilities.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.capabilities.title}</h2>
              <p className={styles.sectionLead}>{t.capabilities.lead}</p>
            </div>

            <div className={styles.features}>
              {t.capabilities.features.map((feature) => (
                <article className={styles.feature} key={feature.index}>
                  <div className={styles.featureTop}>
                    <span className={styles.featureIndex}>{feature.index}</span>
                    <span className={styles.featureLabel}>{feature.label}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.proofSection}>
          <div className="container">
            <div className={styles.proofGrid}>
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

        <section className={styles.architectureSection}>
          <div className="container">
            <div className={styles.sectionHeader}>
              <p className={styles.kicker}>{t.architecture.kicker}</p>
              <h2 className={styles.sectionTitle}>{t.architecture.title}</h2>
              <p className={styles.sectionLead}>{t.architecture.lead}</p>
            </div>

            <div className={styles.architectureBoard}>
              <div className={styles.archColumn}>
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

              <div className={styles.archColumn}>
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

        <section className={styles.statusSection}>
          <div className={`container ${styles.statusPanel}`}>
            <div>
              <p className={styles.kicker}>{t.status.kicker}</p>
              <h2 className={styles.statusTitle}>{t.status.title}</h2>
              <p className={styles.statusLead}>{t.status.lead}</p>
            </div>
            <div className={styles.statusLinks}>
              <Link className={styles.statusLink} to="/docs/quickstart">
                <span>{t.status.links[0]}</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.statusLink} to="/docs/roadmap">
                <span>{t.status.links[1]}</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.statusLink} to="/docs/architecture">
                <span>{t.status.links[2]}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}
