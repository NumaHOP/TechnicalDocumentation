/**
 * Replaces the Unlisted component of @docusaurus/theme-classic to remove the
 * "Unlisted page" banner: the pages of the database schema are unlisted to
 * keep them out of the sidebar, not because they are hidden. Keeps the
 * noindex metadata of the unlisted pages.
 *
 * Based on @docusaurus/theme-classic 3.10.2
 * (lib/theme/ContentVisibility/Unlisted/index.js), check it when upgrading
 * Docusaurus.
 */
import React, {type ReactNode} from 'react';
import {UnlistedMetadata} from '@docusaurus/theme-common';

export default function Unlisted(): ReactNode {
  return <UnlistedMetadata />;
}
