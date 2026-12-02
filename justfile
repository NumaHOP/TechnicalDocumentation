# Shortcuts to the npm scripts (see package.json). `npm run build`, `npm start`
# and `npm run typecheck` generate the schema, OpenAPI and translated pages
# first (`npm run generate`).

alias i := install
install:
	npm ci

alias b := build
build:
	npm run build

# Serve the site with live reload (one locale at a time, default: en).
alias s := serve
serve locale="en":
	npm start -- --locale {{locale}}

# Serve the production build with every locale.
alias o := open
open: build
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
