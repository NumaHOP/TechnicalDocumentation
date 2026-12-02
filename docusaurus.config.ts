import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import type * as OpenApiPlugin from 'docusaurus-plugin-openapi-docs';
import mdbookCompat from './src/remark/mdbook-compat';
import {
  docsDirectory,
  NEXT,
  pluginVersionName,
  releasedVersions,
  selectedVersions,
} from './build_scripts/versions.mjs';

const repositoryUrl = 'https://github.com/NumaHOP/Documentation';

// Versions of the developer manual (see build_scripts/versions.mjs): "next"
// (NumaHOP master, docs/) and the releases (versioned_docs/). DOCS_VERSIONS
// selects the built ones.
const released = releasedVersions();
const included = selectedVersions();
// The latest release is the default version, when it is built.
const lastVersion = pluginVersionName(
  included.find((version) => version !== NEXT) ?? NEXT,
);

const config: Config = {
  title: 'NumaHOP Documentation',
  tagline: 'Technical documentation for NumaHOP developers and administrators',
  favicon: 'img/favicon.png',

  future: {
    v4: true,
  },

  url: 'https://numahop.github.io',
  baseUrl: '/Documentation/',
  organizationName: 'NumaHOP',
  projectName: 'Documentation',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'fr'],
  },

  markdown: {
    // .md files are parsed as CommonMark, .mdx files as MDX.
    // The generated API pages and the raw HTML snippets are not valid MDX.
    format: 'detect',
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  themes: [
    '@docusaurus/theme-mermaid',
    'docusaurus-theme-openapi-docs',
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        language: ['en', 'fr'],
        docsRouteBasePath: ['developer', 'release-notes'],
        docsPluginIdForPreferredVersion: 'default',
        indexBlog: false,
      },
    ],
  ],

  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: 'developer',
          sidebarPath: './sidebars.ts',
          beforeDefaultRemarkPlugins: [mdbookCompat],
          editUrl: `${repositoryUrl}/edit/main/`,
          // Pages of the OpenAPI endpoints, the other docs are unchanged.
          docItemComponent: '@theme/ApiItem',
          onlyIncludeVersions: included.map(pluginVersionName),
          lastVersion,
          versions: {
            // Before the first release, "next" is the only version, at the
            // root of the manual.
            ...(released.length > 0 && {
              current: {
                label: 'Next',
                path: 'next',
                banner: 'unreleased',
                noIndex: true,
              },
            }),
          },
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    // The OpenAPI pages, generated from the specification of NumaHOP by
    // `npm run generate-api` (see build_scripts/openapi).
    [
      'docusaurus-plugin-openapi-docs',
      {
        id: 'openapi',
        docsPluginId: 'classic',
        // A configuration per version, named after it
        // (`docusaurus gen-api-docs <version>`).
        config: Object.fromEntries(
          [NEXT, ...released].map((version) => [
            version,
            {
              specPath: `${docsDirectory(version)}/code/api/_openapi.json`,
              outputDir: `${docsDirectory(version)}/code/api/openapi`,
              // No NumaHOP server to send the requests to.
              hideSendButton: true,
              sidebarOptions: {
                groupPathsBy: 'tag',
                categoryLinkSource: 'tag',
              },
            } satisfies OpenApiPlugin.Options,
          ]),
        ),
      },
    ],
    // Styles of the OpenAPI theme.
    'docusaurus-plugin-sass',
    [
      '@docusaurus/plugin-content-docs',
      {
        id: 'release-notes',
        path: 'release-notes',
        routeBasePath: 'release-notes',
        sidebarPath: './sidebars-release-notes.ts',
        editUrl: `${repositoryUrl}/edit/main/`,
        // Release files are named after the version (26.09.md): keep the
        // number as part of the id instead of parsing it as a sort prefix.
        numberPrefixParser: false,
      },
    ],
  ],

  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    docs: {
      // Button at the bottom of the sidebar to hide it, for the wide pages
      // (database tables, diagrams).
      sidebar: {hideable: true},
    },
    navbar: {
      title: 'NumaHOP',
      logo: {
        alt: 'NumaHOP Logo',
        src: 'img/favicon.png',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'developer',
          position: 'left',
          label: 'Developer Manual',
        },
        {
          type: 'docSidebar',
          sidebarId: 'releaseNotes',
          docsPluginId: 'release-notes',
          position: 'left',
          label: 'Release Notes',
        },
        ...(released.length > 0
          ? [{type: 'docsVersionDropdown', position: 'right'} as const]
          : []),
        {
          type: 'localeDropdown',
          position: 'right',
        },
        {
          href: repositoryUrl,
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {label: 'Developer Manual', to: '/developer/'},
            {label: 'Release Notes', to: '/release-notes/'},
          ],
        },
        {
          title: 'NumaHOP',
          items: [
            {label: 'Website', href: 'https://www.numahop.fr/'},
            {label: 'Source code', href: 'https://github.com/NumaHOP/NumaHOP'},
            {label: 'Documentation sources', href: repositoryUrl},
          ],
        },
      ],
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'java', 'sql', 'toml', 'yaml'],
    },
    mermaid: {
      // The palette of each mode is set in src/theme/Mermaid/palettes.ts.
      theme: {light: 'base', dark: 'base'},
      options: {
        // The graphs were designed with the dagre layout, the default of
        // mermaid 11. Mermaid 12 changed the default and breaks their order.
        layout: 'dagre',
      },
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
