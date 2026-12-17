import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * A small in-memory stand-in for expo-sqlite's async database, backed by
 * Node's built-in SQLite. It covers only the calls the app's db code uses.
 */
export type MemoryDb = SQLiteDatabase & { raw: DatabaseSync };

export function createMemoryDb(): MemoryDb {
  const raw = new DatabaseSync(':memory:');
  const params = (p: unknown[]) => p as SQLInputValue[];

  const transaction = async (fn: (txn: unknown) => Promise<void>) => {
    raw.exec('BEGIN');
    try {
      await fn(db);
      raw.exec('COMMIT');
    } catch (error) {
      raw.exec('ROLLBACK');
      throw error;
    }
  };

  const db = {
    raw,
    execAsync: async (sql: string) => {
      raw.exec(sql);
    },
    runAsync: async (sql: string, ...p: unknown[]) => {
      const r = raw.prepare(sql).run(...params(p.flat()));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getAllAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).all(...params(p.flat())),
    getFirstAsync: async (sql: string, ...p: unknown[]) =>
      raw.prepare(sql).get(...params(p.flat())) ?? null,
    withTransactionAsync: (fn: () => Promise<void>) => transaction(fn),
    withExclusiveTransactionAsync: transaction,
  };

  return db as unknown as MemoryDb;
}
