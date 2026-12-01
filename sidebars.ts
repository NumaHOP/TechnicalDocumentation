import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  developer: [
    'introduction',
    {
      type: 'category',
      label: 'Installation',
      link: {type: 'doc', id: 'install/index'},
      items: [
        {type: 'doc', id: 'install/config', label: 'Static Configuration'},
        {type: 'doc', id: 'install/post_install', label: 'Post Installation'},
        {type: 'doc', id: 'install/docker_usage', label: 'Docker Usage'},
      ],
    },
    {
      type: 'category',
      label: 'Code & Architecture',
      link: {type: 'doc', id: 'code/index'},
      items: [
        {
          type: 'category',
          label: 'Structure',
          link: {type: 'doc', id: 'code/structure'},
          items: [
            {type: 'doc', id: 'code/modules/docunit', label: 'DocUnit'},
            {type: 'doc', id: 'code/modules/workflow', label: 'Workflow'},
          ],
        },
        {
          type: 'category',
          label: 'REST API',
          link: {type: 'doc', id: 'code/api'},
          items: [
            {type: 'doc', id: 'code/api/open-api', label: 'OpenAPI'},
            {type: 'doc', id: 'code/api/scraped-api', label: 'Scraped API'},
          ],
        },
        {type: 'doc', id: 'code/file_storage', label: 'FileSystem'},
      ],
    },
    {
      type: 'category',
      label: 'Database',
      link: {type: 'doc', id: 'database/index'},
      items: [{type: 'doc', id: 'database/migrations', label: 'Migrations'}],
    },
    {type: 'doc', id: 'contrib', label: 'Contributing'},
    {
      type: 'category',
      label: 'Appendix',
      items: [
        {type: 'doc', id: 'appendix/glossary', label: 'Glossary'},
        {type: 'doc', id: 'appendix/contributors', label: 'Contributors'},
        {type: 'doc', id: 'appendix/design', label: 'Design Chart'},
        {type: 'doc', id: 'appendix/old_manuals', label: 'User Manuals'},
      ],
    },
  ],
};

export default sidebars;
