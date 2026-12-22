import express, { type Express, type Request, type Response } from 'express';
import { drizzle } from 'drizzle-orm/postgres';
import { sql, DrizzleQueryError, eq } from 'drizzle-orm';
import { env } from './env.js';
import bcrypt from "bcrypt";
import * as z from 'zod';
import { ledgerAccounts, memberships, organizations, users } from './db/schema.js'
import jwt from 'jsonwebtoken';

export const app: Express = express();
app.use(express.json());

export const dbUrl = env.NODE_ENV === 'test' ? env.TEST_DATABASE_URL : env.DATABASE_URL;
if (env.NODE_ENV === 'test' && !dbUrl.endsWith('_test')) {
    throw new Error("Cannot perform tests on a non-test URL");
}
export const db = drizzle(dbUrl);

app.get('/health', async (_req, res) => {
    try {
        await db.execute(sql`SELECT 1`);
        return res.status(200).json({ status: "ok" });
    } catch (error) {
        return res.status(503).json({ status: "error" });
    }
});

const userRegistrationSchema = z.object({
    name: z.string("Please enter a valid name").trim().min(1),
    email: z.email("Please enter a valid email address"),
    password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128, "Password is too long")
        .regex(/[A-Z]/, "Must include at least one uppercase letter")
        .regex(/[a-z]/, "Must include at least one lowercase letter")
        .regex(/[0-9]/, "Must include at least one number")
        .regex(/[^A-Za-z0-9]/, "Must include at least one special character"),
    organizationName: z.string("Please enter a valid organization name").trim().min(1)
})

app.post('/api/auth/register', async (req, res) => {
    try {
        const body = userRegistrationSchema.parse(req.body);
        const hash = await bcrypt.hash(body.password, 10);
        const { user, organization } = await db.transaction(async (tx) => {
            const [user] = await tx
                .insert(users).values({
                    name: body.name,
                    email: body.email,
                    passwordHash: hash
                }).returning();
            const [organization] = await tx
                .insert(organizations).values({
                    name: body.organizationName
                }).returning();
            if (!user || !organization) throw new Error("Database Error");
            const [membership] = await tx
                .insert(memberships).values({
                    userId: user.id,
                    organizationId: organization.id,
                    role: 'owner'
                }).returning();
            const [paystackClearing] = await tx.insert(ledgerAccounts).values({
                organizationId: organization.id,
                type: 'paystack_clearing'
            }).returning();
            const [merchantAvailable] = await tx.insert(ledgerAccounts).values({
                organizationId: organization.id,
                type: 'merchant_available'
            }).returning();
            const [payoutSettlement] = await tx.insert(ledgerAccounts).values({
                organizationId: organization.id,
                type: 'payout_settlement'
            }).returning();
            const [platformFeeRevenue] = await tx.insert(ledgerAccounts).values({
                organizationId: organization.id,
                type: 'platform_fee_revenue'
            }).returning();
            if (!(membership && paystackClearing && merchantAvailable && payoutSettlement && platformFeeRevenue)) throw new Error("Database Error");
            return { organization, user };
        })
        const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: '1d' });
        return res.status(201).json({ user: {id: user.id, name: user.name, email: user.email}, org: { id: organization.id, name: organization.name, feeBps: organization.feeBps}, token });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({message: error.issues});
        }
        if (error instanceof DrizzleQueryError) {
            if (error.cause && 'code' in error.cause && error.cause.code === '23505') {
                return res.status(409).json({ message: "An account with this email address already exists" });
            }
        }
        return res.status(500).json({message: "Database could not process request"});

    }
});

const userLoginSchema = z.object({
    email: z.email("Please enter a valid email address"),
    password: z.string().min(1)
});

app.post("/api/auth/login", async (req, res) => {
    try{
        const body = userLoginSchema.parse(req.body);
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.email, body.email));
        if (!user) return res.status(401).json({ message: 'Invalid credentials'});
        if (!await bcrypt.compare(body.password, user.passwordHash)) return res.status(401).json({ message: "Invalid credentials" });
        const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: '1d' });
        return res.status(200).json({ token, user: { id: user.id, name: user.name, email: user.email}});
    } catch(error) {
        if( error instanceof z.ZodError) {
            return res.status(400).json({message: error.issues});
        }
        return res.status(500).json({ message: "An unexpected error occurred while processing your request." });
    }
})
