#!/usr/bin/env bash
# This script updates the generated parts of the documentation.
# The NumaHOP source checkout is read from the NH_SOURCE_PATH environment variable.

# The database schema is not published by the Docusaurus site yet.
echo "Update the database schema...";
# Check the db is running on port 3306.
if grep -q ":$(printf '%04X' 3306)" /proc/net/tcp; then
	# Generate the database schema
	java \
		-jar vendor/schemaspy.jar \
		-configFile developper_manual/scripts/schemaspy.properties \
		-all \
		-nopages \
		-norows \
		-noviews \
		-renderer :cairo \
		$
	
	# Get only the part containing the db schema
	mkdir -p ./developper_manual/include-cache/html/code/db_schema
	cp /tpm/numahop-db-schemaspy/numahop ./developper_manual/include-cache/html/code/db_schema
else
	echo "Data base not found. Couldn't run schema spy."
fi

echo "Update the api documentation from the source code...";
if [ -d "$NH_SOURCE_PATH" ]; then 
	python3 developper_manual/scripts/grep_api "$NH_SOURCE_PATH" -o docs/code/api/scraped-api.md
else
	echo "NumaHOP source not found please define the NH_SOURCE_PATH environement variable.";
fi

