import express, { type Express, type Request, type Response } from 'express';
import { drizzle } from 'drizzle-orm/postgres';
import { sql } from 'drizzle-orm';
import { env } from './env.js';

export const app: Express = express();
export const dbUrl = env.NODE_ENV === 'test' ? env.TEST_DATABASE_URL : env.DATABASE_URL;
if (env.NODE_ENV === 'test' && !dbUrl.endsWith('_test')) {
    throw new Error("Cannot perform tests on a non-test URL");
}
export const db = drizzle(dbUrl);

app.get('/health', async (_req, res) => {
    try {
        await db.execute(sql`SELECT 1`);
        return res.status(200).json({status: "ok"});
    } catch(error) {
        return res.status(503).json({ status: "error"});
    }
  });