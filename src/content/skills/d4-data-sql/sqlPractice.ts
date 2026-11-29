import { Database, SqlJsStatic } from 'sql.js';
import { D4_SQL_CONSTANTS } from './constants';

export interface SqlQueryResult {
  columns: string[];
  values: unknown[][];
}

export function createPracticeDatabase(SQL: SqlJsStatic): Database {
  const database = new SQL.Database();
  database.run('CREATE TABLE sales (sale_id INTEGER PRIMARY KEY, sale_date TEXT NOT NULL, product TEXT NOT NULL, amount INTEGER NOT NULL, region TEXT NOT NULL)');
  database.run('CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)');
  const insertSale = database.prepare('INSERT INTO sales (sale_date, product, amount, region) VALUES (?, ?, ?, ?)');
  const insertProduct = database.prepare('INSERT INTO products (name) VALUES (?)');
  try {
    for (const sale of D4_SQL_CONSTANTS.sales) {
      insertSale.run([sale.saleDate, sale.product, sale.amount, sale.region]);
    }
    for (const product of D4_SQL_CONSTANTS.products) insertProduct.run([product]);
  } finally {
    insertSale.free();
    insertProduct.free();
  }
  database.run('PRAGMA query_only = ON');
  return database;
}

export function normalizeSqlResult(database: Database, sql: string): SqlQueryResult {
  const statement = database.prepare(sql);
  try {
    const columns = statement.getColumnNames();
    const values: unknown[][] = [];
    while (statement.step()) values.push([...statement.get()]);
    return { columns, values };
  } finally {
    statement.free();
  }
}

export function assertReadOnlySelect(sql: string): void {
  const withoutLiteralsAndComments = sql.replace(
    /(?:--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\])/g,
    ' ',
  );
  const statement = withoutLiteralsAndComments.trim().replace(/;\s*$/, '').trim();
  if (!/^(?:SELECT|WITH)\b/i.test(statement) || statement.includes(';')) {
    throw new Error('Latihan ini hanya menerima satu kueri SELECT atau WITH yang bersifat baca.');
  }
}

export function sqlResultsMatch(
  expected: SqlQueryResult,
  actual: SqlQueryResult,
  requiredColumns?: readonly string[],
): boolean {
  if (requiredColumns?.length) {
    const actualColumns = actual.columns.map((column) => column.toLowerCase());
    if (!requiredColumns.every((column, index) => actualColumns[index] === column.toLowerCase())) {
      return false;
    }
  }
  return expected.columns.length === actual.columns.length &&
    JSON.stringify(expected.values) === JSON.stringify(actual.values);
}
