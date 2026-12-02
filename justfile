# Shortcuts to the npm scripts (see package.json). `npm run build`, `npm start`
# and `npm run typecheck` generate the schema, OpenAPI and translated pages
# first. `versions`: all, latest, next or a list ("26.09,next"), see
# build_scripts/versions.mjs.

alias i := install
install:
	npm ci

# Build the selected versions, every locale (default: every version).
alias b := build
build versions="all":
	npm run build -- --versions {{versions}}

# Serve the site with live reload (one locale and, by default, the "next"
# version).
alias s := serve
serve locale="en" versions="next":
	npm start -- --locale {{locale}} --versions {{versions}}

# Serve the production build with every locale.
alias o := open
open versions="all": (build versions)
	npm run serve

# Update po/<locale>/ from the english pages.
alias et := extract-translations
extract-translations locale="fr":
	npm run extract-translations -- {{locale}}

# Write the translated pages of a locale from po/<locale>/.
alias gt := generate-translations
generate-translations locale="fr":
	npm run generate-translations -- {{locale}}

# Write the database schema pages from schema/*.xml.
alias gs := generate-schema
generate-schema:
	npm run generate-schema

# Write the OpenAPI pages from developper_manual/assets/api.json.
alias ga := generate-api
generate-api:
	npm run generate-api

# Extract the translatable UI strings (navbar, sidebar, pages) for a locale.
alias wt := write-translations
write-translations locale="fr":
	npm run write-translations -- --locale {{locale}}

# Update the scraped API page from a NumaHOP checkout (NH_SOURCE_PATH).
alias ui := update-include
update-include:
	npm run update-include

# Backport a page of docs/ to the released versions, down to `to` (default:
# the oldest one of the site).
alias bp := backport
backport page to="":
	npm run backport -- {{page}} {{ if to != "" { "--to " + to } else { "" } }}

# The versions to archive, then archive one (see build_scripts/archive.mjs).
archive-check:
	npm run archive -- --check

archive version:
	npm run archive -- {{version}}
