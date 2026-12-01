/**
 * Columns of the tables listing foreign keys, shared by the foreign keys page
 * and the pages of the tables.
 */
import React from 'react';
import {translate} from '@docusaurus/Translate';

import {CellList, Code, TableLink} from './common';
import type {ForeignKey} from './data';
import type {TableColumn} from './FilterableTable';

export function foreignKeyColumns(): TableColumn<ForeignKey>[] {
  return [
    {
      id: 'name',
      label: translate({
        id: 'dbSchema.label.constraint',
        message: 'Constraint',
        description: 'Header of the name of a foreign key constraint',
      }),
      text: (fk) => fk.name,
      render: (fk) => <Code>{fk.name}</Code>,
    },
    {
      id: 'child',
      label: translate({
        id: 'dbSchema.label.childColumn',
        message: 'Child column',
        description: 'Header of the column holding a foreign key',
      }),
      text: (fk) => fk.columns.map((c) => `${fk.table}.${c}`).join(' '),
      weight: 2,
      render: (fk) => (
        <CellList>
          {fk.columns.map((c) => <TableLink key={c} table={fk.table} column={c} />)}
        </CellList>
      ),
    },
    {
      id: 'parent',
      label: translate({
        id: 'dbSchema.label.parentColumn',
        message: 'Parent column',
        description: 'Header of the column referenced by a foreign key',
      }),
      text: (fk) => fk.referencedColumns.map((c) => `${fk.referencedTable}.${c}`).join(' '),
      weight: 1,
      render: (fk) => (
        <CellList>
          {fk.referencedColumns.map((c) => (
            <TableLink key={c} table={fk.referencedTable} column={c} />
          ))}
        </CellList>
      ),
    },
    {
      id: 'update',
      label: translate({
        id: 'dbSchema.label.onUpdate',
        message: 'On update',
        description: 'Header of the action of a foreign key when the parent row is updated',
      }),
      text: (fk) => fk.onUpdate,
      render: (fk) => <Code>{fk.onUpdate}</Code>,
    },
    {
      id: 'delete',
      label: translate({
        id: 'dbSchema.label.onDelete',
        message: 'On delete',
        description: 'Header of the action of a foreign key when the parent row is deleted',
      }),
      text: (fk) => fk.onDelete,
      render: (fk) => <Code>{fk.onDelete}</Code>,
    },
  ];
}
