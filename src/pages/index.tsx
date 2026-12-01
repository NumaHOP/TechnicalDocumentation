import type {ReactNode} from 'react';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';

import styles from './index.module.css';

type Manual = {
  title: ReactNode;
  to: string;
  description: ReactNode;
};

const manuals: Manual[] = [
  {
    title: <Translate id="home.developer.title">Developer Manual</Translate>,
    to: '/developer/',
    description: (
      <Translate id="home.developer.description">
        This document is intended to be used by developers and administrators
        of NumaHOP instances.
      </Translate>
    ),
  },
  {
    title: <Translate id="home.releaseNotes.title">Release Notes</Translate>,
    to: '/release-notes/',
    description: (
      <Translate id="home.releaseNotes.description">
        This document stores all the release notes since version 26.03.
      </Translate>
    ),
  },
];

export default function Home(): ReactNode {
  return (
    <Layout
      title={translate({id: 'home.title', message: 'NumaHOP Manuals'})}
      description={translate({
        id: 'home.description',
        message: 'NumaHOP technical documentation',
      })}>
      <main className="container margin-vert--xl">
        <Heading as="h1" className="text--center">
          <Translate id="home.heading">NumaHOP Manuals</Translate>
        </Heading>
        <div className={`row ${styles.manuals}`}>
          {manuals.map(({title, to, description}) => (
            <div key={to} className="col col--5">
              <Link to={to} className={`card padding--lg ${styles.card}`}>
                <Heading as="h2">{title}</Heading>
                <p>{description}</p>
              </Link>
            </div>
          ))}
        </div>
      </main>
    </Layout>
  );
}
