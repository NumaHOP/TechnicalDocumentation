import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  releaseNotes: [
    'introduction',
    {
      type: 'category',
      label: 'Releases',
      collapsed: false,
      // Newest release first.
      items: ['releases/26.09', 'releases/26.03'],
    },
  ],
};

export default sidebars;
