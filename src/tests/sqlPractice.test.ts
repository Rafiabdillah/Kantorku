import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { D4_SQL_ANSWERS } from '../content/skills/d4-data-sql/quizzes';
import {
  assertReadOnlySelect,
  createPracticeDatabase,
  normalizeSqlResult,
  sqlResultsMatch,
} from '../content/skills/d4-data-sql/sqlPractice';

const require = createRequire(import.meta.url);
const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');

test('SQL practice accepts one read query and rejects PRAGMA or multiple statements', () => {
  assert.doesNotThrow(() => assertReadOnlySelect("SELECT sale_date FROM sales WHERE product = 'Laptop';"));
  assert.doesNotThrow(() => assertReadOnlySelect('WITH totals AS (SELECT SUM(amount) AS total FROM sales) SELECT total FROM totals'));
  assert.throws(() => assertReadOnlySelect('PRAGMA query_only = OFF'), /hanya menerima satu kueri/i);
  assert.throws(() => assertReadOnlySelect('DELETE FROM sales'), /hanya menerima satu kueri/i);
  assert.throws(() => assertReadOnlySelect("SELECT ';'; DELETE FROM sales"), /hanya menerima satu kueri/i);
});

test('SQL practice result matching only enforces aliases explicitly requested', () => {
  assert.equal(sqlResultsMatch(
    { columns: ['product', 'total_amount'], values: [['Laptop', 100]] },
    { columns: ['product', 'total'], values: [['Laptop', 100]] },
  ), true);
  assert.equal(sqlResultsMatch(
    { columns: ['product', 'total_amount'], values: [['Laptop', 100]] },
    { columns: ['product', 'total'], values: [['Laptop', 100]] },
    ['product', 'total_amount'],
  ), false);
  assert.equal(sqlResultsMatch(
    { columns: ['product', 'total_amount'], values: [['Laptop', 100]] },
    { columns: ['product', 'TOTAL_AMOUNT'], values: [['Laptop', 100]] },
    ['product', 'total_amount'],
  ), true);
});

test('SQL practice LEFT JOIN retains products without sales and INNER JOIN does not', async () => {
  const SQL = await initSqlJs({ locateFile: () => wasmPath });
  const database = createPracticeDatabase(SQL);
  try {
    const expected = normalizeSqlResult(database, D4_SQL_ANSWERS.leftSales);
    const unaliased = normalizeSqlResult(database, 'SELECT p.name, COUNT(s.sale_id) FROM products AS p LEFT JOIN sales AS s ON s.product = p.name GROUP BY p.name ORDER BY p.name ASC');
    const inner = normalizeSqlResult(database, 'SELECT p.name, COUNT(s.sale_id) FROM products AS p INNER JOIN sales AS s ON s.product = p.name GROUP BY p.name ORDER BY p.name ASC');

    assert.ok(expected.values.some((row) => row[0] === 'Monitor' && row[1] === 0));
    assert.equal(sqlResultsMatch(expected, unaliased), true);
    assert.equal(sqlResultsMatch(expected, inner), false);
    assert.equal(inner.values.some((row) => row[0] === 'Monitor'), false);
  } finally {
    database.close();
  }
});

test('SQL practice databases reject writes and a new submission receives fresh seed data', async () => {
  const SQL = await initSqlJs({ locateFile: () => wasmPath });
  const first = createPracticeDatabase(SQL);
  try {
    assert.throws(() => first.run('DELETE FROM sales'), /readonly|query_only/i);
    first.run('PRAGMA query_only = OFF');
    first.run('DELETE FROM sales');
  } finally {
    first.close();
  }

  const fresh = createPracticeDatabase(SQL);
  try {
    const count = normalizeSqlResult(fresh, 'SELECT COUNT(*) AS total FROM sales');
    assert.deepEqual(count.values, [[36]]);
  } finally {
    fresh.close();
  }
});
