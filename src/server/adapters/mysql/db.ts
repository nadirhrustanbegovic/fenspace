import "server-only";
import {
  createPool,
  type Pool,
  type PoolOptions,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";

export type { Pool } from "mysql2/promise";

/** Pool settings for a `mysql://user:password@host:port/database` URL. */
export function poolOptions(url: string): PoolOptions {
  const parsed = new URL(url);
  return {
    host: parsed.hostname || "localhost",
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    charset: "UTF8MB4_0900_AI_CI",
    // Times are stored in UTC (the dump also sets TIME_ZONE='+00:00'). DATE columns are
    // read as 'YYYY-MM-DD' strings, which is what the app's contracts use.
    timezone: "Z",
    dateStrings: ["DATE"],
    connectionLimit: 10,
    waitForConnections: true,
    enableKeepAlive: true,
  };
}

const globalForMysql = globalThis as typeof globalThis & {
  __fenspaceMysqlPools?: Map<string, Pool>;
};

/**
 * One connection pool per database and server process. Kept on `globalThis` so hot reloads
 * in development don't open a new pool each time.
 */
export function getSharedPool(url: string): Pool {
  const pools = (globalForMysql.__fenspaceMysqlPools ??= new Map());
  let pool = pools.get(url);
  if (!pool) {
    pool = createPool(poolOptions(url));
    pools.set(url, pool);
  }
  return pool;
}

/**
 * Thin query helper. Values are always passed as `?` parameters, never concatenated into
 * SQL. An array parameter expands to a list, so callers must not pass an empty one to IN.
 */
export class Db {
  constructor(private readonly pool: Pool) {}

  async select<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(sql, params);
    return rows as unknown as T[];
  }

  /**
   * Runs one write statement. Each statement is its own transaction, so when InnoDB picks it
   * as a deadlock victim (possible when two upserts of the same row race) it was rolled back
   * completely and can safely be sent again.
   */
  async run(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const [result] = await this.pool.query<ResultSetHeader>(sql, params);
        return result;
      } catch (error) {
        if (attempt >= DEADLOCK_RETRIES || !isDeadlock(error)) throw error;
      }
    }
  }
}

const DEADLOCK_RETRIES = 3;

function isDeadlock(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "ER_LOCK_DEADLOCK";
}
