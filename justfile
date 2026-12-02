alias i := install
install:
	npm ci

alias b := build
build: generate-schema generate-api (generate-translations "fr")
	npm run build

# Serve the site with live reload (one locale at a time, default: en).
alias s := serve
serve locale="en": generate-schema generate-api
	if [ "{{locale}}" != "en" ]; then npm run generate-translations -- {{locale}}; fi
	npm run start -- --locale {{locale}}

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

alias ui := update-include
update-include:
	./build_scripts/update-include.sh
