import "dotenv/config";
import * as z from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url(),
  TEST_DATABASE_URL: z.url(),
  PORT: z.coerce.number().min(1024).max(65535).default(3000),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  JWT_SECRET: z.string().min(32),
});

export const env = envSchema.parse(process.env);