import { env } from "../env.js";
import { drizzle } from "drizzle-orm/postgres";

export const dbUrl =
  env.NODE_ENV === "test" ? env.TEST_DATABASE_URL : env.DATABASE_URL;
if (env.NODE_ENV === "test" && !dbUrl.endsWith("_test")) {
  throw new Error("Cannot perform tests on a non-test URL");
}
export const db = drizzle(dbUrl);