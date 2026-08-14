import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { SQLiteTransaction } from "drizzle-orm/sqlite-core";
import type * as schema from "./schema";

export type DbSchema = typeof schema;
export type DbClient = LibSQLDatabase<DbSchema>;
export type DbTransaction = SQLiteTransaction<
  "async",
  any,
  DbSchema,
  any
>;

export type DbOrTx = {
  select: DbClient["select"];
  insert: DbClient["insert"];
  update: DbClient["update"];
  delete: DbClient["delete"];
  transaction?: DbClient["transaction"];
};
