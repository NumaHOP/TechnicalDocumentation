alias i := install
install:
	npm ci

alias b := build
build: generate-schema (generate-translations "fr")
	npm run build

# Serve the site with live reload (one locale at a time, default: en).
alias s := serve
serve locale="en": generate-schema
	if [ "{{locale}}" != "en" ]; then python3 build_scripts/i18n generate {{locale}}; fi
	npm run start -- --locale {{locale}}

# Serve the production build with every locale.
alias o := open
open: build
	npm run serve

# Update po/<locale>/ from the english pages (needs mdpo and gettext).
alias et := extract-translations
extract-translations locale="fr":
	python3 build_scripts/i18n extract {{locale}}

# Write the translated pages of a locale from po/<locale>/ (needs mdpo).
alias gt := generate-translations
generate-translations locale="fr":
	python3 build_scripts/i18n generate {{locale}}

# Write the database schema pages from schema/*.xml (python3 only).
alias gs := generate-schema
generate-schema:
	python3 build_scripts/db_schema

# Extract the translatable UI strings (navbar, sidebar, pages) for a locale.
alias wt := write-translations
write-translations locale="fr":
	npm run write-translations -- --locale {{locale}}

alias ui := update-include
update-include:
	./build_scripts/update-include.sh

vendor:
	if [ ! -d vendor ]; then mkdir vendor; fi
	echo "Downloading schemaspy..."
	curl -sSL https://github.com/schemaspy/schemaspy/releases/download/v7.0.2/schemaspy-app.jar \
		--output-dir vendor \
		--output schemaspy.jar
	echo "Downloading mariadb connector..."
	curl -sSL https://dlm.mariadb.com/4174416/Connectors/java/connector-java-3.5.2/mariadb-java-client-3.5.2.jar \
		--output-dir vendor \
		--output mariadb-java-client-3.5.2.jar
