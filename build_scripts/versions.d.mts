// Types of versions.mjs, imported by the Docusaurus config and the sidebars.
export const ROOT: string;
export const NEXT: 'next';
export function releasedVersions(): string[];
export function archivedVersions(): {
  version: string;
  released: string;
  archived: string;
  asset: string;
}[];
export function latestVersion(): string;
export function docsDirectory(version: string): string;
export function referenceDirectory(version: string): string;
export function pluginVersionName(version: string): string;
export function selectedVersions(selection?: string): string[];
