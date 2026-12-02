#!/usr/bin/env bash
# This script updates the generated parts of the documentation.
# The NumaHOP source checkout is read from the NH_SOURCE_PATH environment variable.

echo "Update the api documentation from the source code...";
if [ -d "$NH_SOURCE_PATH" ]; then 
	python3 developper_manual/scripts/grep_api "$NH_SOURCE_PATH" -o docs/code/api/scraped-api.md
else
	echo "NumaHOP source not found please define the NH_SOURCE_PATH environement variable.";
fi

