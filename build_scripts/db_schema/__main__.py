"""Generate the database schema pages from the MariaDB XML dumps.

    schema/schema.xml        mariadb-dump --xml --no-data numahop
    schema/foreign_keys.xml  mariadb --xml numahop < foreign_keys.sql

Writes the data read by the components of src/components/DbSchema in
docs/database/schema/_schema.json, and a page per table in
docs/database/schema/tables/. The pages contain no text: their interface is
translated with the other UI strings (i18n/<lang>/code.json) and the data
stays as it is in the database.
"""

import json
import shutil
import sys
import xml.etree.ElementTree as ET
from argparse import ArgumentParser
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'docs' / 'database' / 'schema'

TABLE_PAGE = """\
---
sidebar_position: {position}
unlisted: true
hide_table_of_contents: true
---

# {name}

import TablePage from '@site/src/components/DbSchema/TablePage';

<TablePage name="{name}" />
"""


def read_foreign_keys(path: Path) -> dict:
    """Return {table: [foreign key]} from the foreign_keys.sql result."""
    constraints = {}
    for row in ET.parse(path).getroot().iter('row'):
        values = {field.get('name'): field.text for field in row}
        key = (values['TABLE_NAME'], values['CONSTRAINT_NAME'])
        foreign_key = constraints.setdefault(key, {
            'name': values['CONSTRAINT_NAME'],
            'table': values['TABLE_NAME'],
            'columns': [],
            'referencedTable': values['REFERENCED_TABLE_NAME'],
            'referencedColumns': [],
            'onUpdate': values['UPDATE_RULE'],
            'onDelete': values['DELETE_RULE'],
        })
        # The rows are ordered by ORDINAL_POSITION.
        foreign_key['columns'].append(values['COLUMN_NAME'])
        foreign_key['referencedColumns'].append(values['REFERENCED_COLUMN_NAME'])

    by_table = defaultdict(list)
    for foreign_key in constraints.values():
        by_table[foreign_key['table']].append(foreign_key)
    return by_table


def read_table(element: ET.Element, foreign_keys: list) -> dict:
    columns = [
        {
            'name': field.get('Field'),
            'type': field.get('Type'),
            'nullable': field.get('Null') == 'YES',
            # No Default attribute: the column has no default value.
            'default': field.get('Default'),
            'extra': field.get('Extra', ''),
            'comment': field.get('Comment', ''),
        }
        for field in element.iter('field')
    ]

    indexes = {}
    for key in element.iter('key'):
        index = indexes.setdefault(key.get('Key_name'), {
            'name': key.get('Key_name'),
            'unique': key.get('Non_unique') == '0',
            'type': key.get('Index_type'),
            'columns': [],
        })
        index['columns'].append(key.get('Column_name'))

    options = element.find('options')
    options = {} if options is None else options.attrib
    return {
        'name': element.get('name'),
        'engine': options.get('Engine', ''),
        'collation': options.get('Collation', ''),
        'comment': options.get('Comment', ''),
        'columns': columns,
        'indexes': list(indexes.values()),
        'foreignKeys': sorted(foreign_keys, key=lambda fk: fk['columns']),
    }


def generate(schema: Path, foreign_keys: Path):
    root = ET.parse(schema).getroot()
    database = root.find('database')
    if database is None:
        sys.exit(f'{schema}: no <database> element, is it a mariadb-dump XML?')

    if foreign_keys.exists():
        fks = read_foreign_keys(foreign_keys)
    else:
        print(f'warning: {foreign_keys} not found, the relationships are not documented')
        fks = {}

    tables = sorted(
        (read_table(table, fks.get(table.get('name'), []))
         for table in database.iter('table_structure')),
        key=lambda table: table['name'].lower(),
    )
    names = {table['name'] for table in tables}
    for table in tables:
        for fk in table['foreignKeys']:
            if fk['referencedTable'] not in names:
                sys.exit(f'{fk["name"]}: unknown table {fk["referencedTable"]}')

    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / '_schema.json').write_text(json.dumps(
        {'database': database.get('name'), 'tables': tables},
        ensure_ascii=False, separators=(',', ':'),
    ) + '\n')

    pages = OUTPUT / 'tables'
    if pages.exists():
        shutil.rmtree(pages)
    pages.mkdir()
    for position, table in enumerate(tables, start=1):
        (pages / f'{table["name"]}.mdx').write_text(
            TABLE_PAGE.format(name=table['name'], position=position))
    print(f'{len(tables)} tables, '
          f'{sum(len(fk) for fk in fks.values())} foreign keys')


def main():
    parser = ArgumentParser(prog='db_schema', description=__doc__.split('\n\n')[0])
    parser.add_argument('--schema', type=Path, default=ROOT / 'schema' / 'schema.xml')
    parser.add_argument('--foreign-keys', type=Path,
                        default=ROOT / 'schema' / 'foreign_keys.xml')
    args = parser.parse_args()
    generate(args.schema, args.foreign_keys)


if __name__ == '__main__':
    main()
