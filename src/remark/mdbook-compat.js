// Remark plugin adapting markdown written for mdbook (mostly the generated
// API pages) to Docusaurus conventions.
//
// - Docusaurus only renders the first H1 with an anchor: the following H1s
//   are demoted to H2 so they get an id and appear in the table of contents.
// - Same-page links (`#Some.Anchor`) are slugified the way Docusaurus builds
//   heading ids (lowercase, punctuation removed).
const {createSlugger} = require('@docusaurus/utils');

module.exports = function mdbookCompat() {
  return async (root) => {
    const {visit} = await import('unist-util-visit');

    let firstH1Seen = false;
    visit(root, 'heading', (heading) => {
      if (heading.depth !== 1) return;
      if (firstH1Seen) heading.depth = 2;
      firstH1Seen = true;
    });

    visit(root, 'link', (link) => {
      if (!link.url.startsWith('#')) return;
      link.url = '#' + createSlugger().slug(decodeURIComponent(link.url.slice(1)));
    });
  };
};
