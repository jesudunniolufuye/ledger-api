import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const url =
  process.env.NODE_ENV === "test"
    ? process.env.TEST_DATABASE_URL!
    : process.env.DATABASE_URL!;
export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url,
  },
});
