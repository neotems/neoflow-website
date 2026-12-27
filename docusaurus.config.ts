import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const siteUrl = process.env.DOCUSAURUS_SITE_URL ?? 'https://flow.helpenx.com';
const baseUrl = process.env.DOCUSAURUS_BASE_URL ?? '/';

const config: Config = {
  title: 'NeoFlow',
  tagline: 'HelpenX 分布式工作流控制面',
  favicon: 'img/favicon.svg',
  url: siteUrl,
  baseUrl,
  organizationName: 'neopen',
  projectName: 'neoflow',
  trailingSlash: false,
  onBrokenLinks: 'warn',
  clientModules: [require.resolve('./src/clientModules/mermaidZoom.ts')],
  i18n: {
    defaultLocale: 'zh-Hans',
    locales: ['zh-Hans', 'en'],
    localeConfigs: {
      'zh-Hans': {label: '简体中文', htmlLang: 'zh-CN'},
      en: {label: 'English', htmlLang: 'en'},
    },
  },
  markdown: {
    mermaid: true,
    format: 'md',
  },
  themes: [
    '@docusaurus/theme-mermaid',
    [
      require.resolve('@easyops-cn/docusaurus-search-local'),
      {
        hashed: 'filename',
        language: ['zh', 'en'],
        indexDocs: true,
        indexBlog: false,
        indexPages: false,
        docsRouteBasePath: 'docs',
        highlightSearchTermsOnTargetPage: true,
        searchResultLimits: 8,
        searchBarShortcut: true,
        searchBarPosition: 'right',
      },
    ],
  ],
  presets: [
    [
      'classic',
      {
        docs: {
          path: './docs',
          routeBasePath: 'docs',
          sidebarPath: './sidebars.ts',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],
  themeConfig: {
    image: 'img/logo.svg',
    colorMode: {
      defaultMode: 'light',
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'NeoFlow',
      logo: {
        alt: 'NeoFlow',
        src: 'img/logo.svg',
      },
      items: [
        {
          to: '/',
          label: '首页',
          position: 'left',
          activeBaseRegex: '^/(en/)?$',
        },
        {
          to: '/docs',
          label: '文档',
          position: 'left',
          activeBaseRegex: '^/(en/)?docs(?!/(quickstart|roadmap))',
        },
        {
          to: '/docs/quickstart',
          label: '快速开始',
          position: 'left',
        },
        {
          to: '/docs/roadmap',
          label: '路线图',
          position: 'left',
        },
        {
          type: 'dropdown',
          label: '生态',
          position: 'left',
          items: [
            {label: 'HelpenX Hub', href: 'https://helpenx.com/'},
            {label: 'NeoTask SDK', href: 'https://task.helpenx.com/'},
            {
              label: 'Shared Contracts',
              href: 'https://contracts.helpenx.com/',
            },
            {label: 'Docker Hub', href: 'https://hub.docker.com/r/neotems/neoflow'},
			{label: '技术博客', href: 'https://pengline.cn'},
            {label: '更新日志', href: 'https://github.com/neopen/neoflow/releases'},
            {label: '社区交流', href: 'https://github.com/neopen/neoflow/discussions'},
          ],
        },
        {type: 'localeDropdown', position: 'right'},
        {
          href: 'https://github.com/neopen/neoflow',
          position: 'right',
		  className: 'header-github-link',
          'aria-label': 'GitHub repository',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: '文档',
          items: [
            {label: '文档总览', to: '/docs'},
            {label: '快速开始', to: '/docs/quickstart'},
            {label: '架构设计', to: '/docs/architecture'},
            {label: 'HTTP 接口', to: '/docs/api'},
            {label: '传输与消息', to: '/docs/transport'},
            {label: '运维手册', to: '/docs/operations'},
          ],
        },
        {
          title: '项目',
          items: [
            {label: 'GitHub', href: 'https://github.com/neopen/neoflow'},
            {label: 'Issues', href: 'https://github.com/neopen/neoflow/issues'},
            {label: '联系邮箱', href: 'mailto:neopen.dev@gmail.com'},
            {label: '路线图', to: '/docs/roadmap'},
          ],
        },
        {
          title: 'HelpenX',
          items: [
            {label: '官网', href: 'https://helpenx.com/'},
            {label: 'NeoTask', href: 'https://github.com/neopen/neotask'},
            {label: 'Shared Contracts', href: 'https://contracts.helpenx.com/'},
          ],
        },
      ],
      copyright: `© ${new Date().getFullYear()} NeoFlow · 由 <a href="https://pengline.cn" target="_blank" rel="noopener">NeoPen 作者</a> 维护 · 基于 Apache-2.0 许可证开源`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
