/**
 * The archived versions of the developer manual (archived-versions.json,
 * written by build_scripts/archive.mjs): removed from the site, they can be
 * downloaded and read offline.
 */
import type {ReactNode} from 'react';
import Translate, {translate} from '@docusaurus/Translate';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';

import archived from '@site/archived-versions.json';

type Archive = {version: string; released: string; archived: string; asset: string};

export default function Archives(): ReactNode {
  const archives = archived as Archive[];
  const title = translate({
    id: 'archives.title',
    message: 'Archived versions',
    description: 'Title of the page listing the archived versions of the developer manual',
  });
  return (
    <Layout title={title}>
      <main className="container margin-vert--lg">
        <Heading as="h1">{title}</Heading>
        <p>
          <Translate
            id="archives.intro"
            description="Introduction of the page listing the archived versions of the developer manual">
            The versions of the developer manual released more than two years ago
            are archived: download them to read them offline. An archive holds the
            english documentation and its sources, with their translations.
          </Translate>
        </p>
        {archives.length ? (
          <table>
            <thead>
              <tr>
                <th>
                  <Translate id="archives.version">Version</Translate>
                </th>
                <th>
                  <Translate id="archives.released">Released</Translate>
                </th>
                <th>
                  <Translate id="archives.archived">Archived</Translate>
                </th>
                <th>
                  <Translate id="archives.download">Download</Translate>
                </th>
              </tr>
            </thead>
            <tbody>
              {archives.map((archive) => (
                <tr key={archive.version}>
                  <td>NumaHOP {archive.version}</td>
                  <td>{archive.released}</td>
                  <td>{archive.archived}</td>
                  <td>
                    <a href={archive.asset}>{archive.asset.split('/').pop()}</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>
            <Translate id="archives.none">No version is archived yet.</Translate>
          </p>
        )}
      </main>
    </Layout>
  );
}
