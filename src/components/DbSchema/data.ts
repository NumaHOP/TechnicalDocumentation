/**
 * Database schema of a version of NumaHOP, read from the _schema.json
 * generated next to its pages by build_scripts/db_schema from the MariaDB XML
 * dumps of reference/<version>/. The pages import the file of their version
 * and give it to the components (SchemaProvider).
 */
import {createContext, useContext} from 'react';

export type Column = {
  name: string;
  type: string;
  nullable: boolean;
  /** As displayed by MariaDB ('NULL', "'text'", 'current_timestamp()'). */
  default: string | null;
  extra: string;
  comment: string;
};

export type Index = {
  name: string;
  unique: boolean;
  type: string;
  columns: string[];
};

export type ForeignKey = {
  name: string;
  table: string;
  columns: string[];
  referencedTable: string;
  referencedColumns: string[];
  onUpdate: string;
  onDelete: string;
};

export type Table = {
  name: string;
  engine: string;
  collation: string;
  comment: string;
  columns: Column[];
  indexes: Index[];
  /** Foreign keys of this table, to its parents. */
  foreignKeys: ForeignKey[];
};

/** Content of _schema.json. */
export type SchemaData = {database: string; tables: Table[]};

export function parentNames(table: Table): string[] {
  return [...new Set(table.foreignKeys.map((fk) => fk.referencedTable))];
}

export function isPrimaryKey(table: Table, column: string): boolean {
  return table.indexes.some(
    (index) => index.name === 'PRIMARY' && index.columns.includes(column),
  );
}

export class Schema {
  readonly tables: Table[];
  readonly foreignKeys: ForeignKey[];
  /** Tables referencing themselves: a parent row is inserted before its children. */
  readonly selfReferencing: Table[];
  private readonly tablesByName: Map<string, Table>;
  private readonly childrenByName = new Map<string, ForeignKey[]>();
  private order?: {tables: Table[]; deferred: ForeignKey[]};

  constructor(data: SchemaData) {
    this.tables = data.tables;
    this.tablesByName = new Map(this.tables.map((table) => [table.name, table]));
    this.foreignKeys = this.tables.flatMap((t) => t.foreignKeys);
    for (const fk of this.foreignKeys) {
      const children = this.childrenByName.get(fk.referencedTable) ?? [];
      children.push(fk);
      this.childrenByName.set(fk.referencedTable, children);
    }
    this.selfReferencing = this.tables.filter((table) =>
      table.foreignKeys.some((fk) => fk.referencedTable === table.name),
    );
  }

  getTable(name: string): Table {
    const table = this.tablesByName.get(name);
    if (!table) throw new Error(`Unknown database table ${name}`);
    return table;
  }

  /** Foreign keys of the other tables referencing this one. */
  childForeignKeys(name: string): ForeignKey[] {
    return this.childrenByName.get(name) ?? [];
  }

  childNames(name: string): string[] {
    return [...new Set(this.childForeignKeys(name).map((fk) => fk.table))];
  }

  private isNullable(fk: ForeignKey): boolean {
    const table = this.getTable(fk.table);
    return fk.columns.every(
      (name) => table.columns.find((column) => column.name === name)?.nullable,
    );
  }

  /**
   * Order in which to insert the rows of the tables (and to create them): the
   * parents before their children, by levels sorted by name. The deletion
   * order is the reverse one.
   *
   * A cycle of foreign keys is broken by inserting first the table which the
   * most remaining tables wait for, with NULL in its foreign keys to the
   * cycle: these deferred foreign keys are set once their parents are
   * inserted.
   */
  get insertionOrder(): {tables: Table[]; deferred: ForeignKey[]} {
    if (this.order) return this.order;
    const order: Table[] = [];
    const deferred: ForeignKey[] = [];
    const inserted = new Set<string>();
    const waiting = (table: Table) =>
      table.foreignKeys.filter(
        (fk) => fk.referencedTable !== table.name && !inserted.has(fk.referencedTable),
      );
    let left = this.tables;
    while (left.length) {
      let ready = left.filter((table) => !waiting(table).length);
      if (!ready.length) {
        // A cycle. A cycle of NOT NULL foreign keys can't be inserted anyway:
        // break it like the others.
        const nullable = left.filter((table) =>
          waiting(table).every((fk) => this.isNullable(fk)),
        );
        const awaited = (table: Table) =>
          left.filter((t) => waiting(t).some((fk) => fk.referencedTable === table.name))
            .length;
        const first = (nullable.length ? nullable : left).reduce((best, table) =>
          awaited(table) > awaited(best) ? table : best,
        );
        deferred.push(...waiting(first));
        ready = [first];
      }
      for (const table of ready) {
        order.push(table);
        inserted.add(table.name);
      }
      left = left.filter((table) => !inserted.has(table.name));
    }
    this.order = {tables: order, deferred};
    return this.order;
  }

  /**
   * Tables at most `degree` foreign keys away from the table, itself
   * included, with their distance to it.
   */
  closeTables(name: string, degree: number): Map<string, number> {
    const found = new Map([[name, 0]]);
    let frontier = [name];
    for (let distance = 1; distance <= degree; distance++) {
      const next: string[] = [];
      for (const current of frontier) {
        for (const neighbor of [
          ...parentNames(this.getTable(current)),
          ...this.childNames(current),
        ]) {
          if (!found.has(neighbor)) {
            found.set(neighbor, distance);
            next.push(neighbor);
          }
        }
      }
      frontier = next;
    }
    return found;
  }
}

// One Schema per version: the pages of a version share its data.
const schemas = new WeakMap<SchemaData, Schema>();

export function schemaOf(data: SchemaData): Schema {
  let schema = schemas.get(data);
  if (!schema) {
    schema = new Schema(data);
    schemas.set(data, schema);
  }
  return schema;
}

export const SchemaContext = createContext<Schema | null>(null);

/** The schema of the version of the page. */
export function useSchema(): Schema {
  const schema = useContext(SchemaContext);
  if (!schema) throw new Error('The schema components need a SchemaProvider');
  return schema;
}
