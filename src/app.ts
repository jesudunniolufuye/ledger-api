import express, { type Express } from "express";
import { drizzle } from "drizzle-orm/postgres";
import { sql, DrizzleQueryError, eq } from "drizzle-orm";
import { env } from "./env.js";
import bcrypt from "bcrypt";
import * as z from "zod";
import * as schema from "./db/schema.js";
import { db } from "./db/index.js";
import jwt from "jsonwebtoken";

export const app: Express = express();
app.use(express.json());



app.get("/health", async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    return res.status(200).json({ status: "ok" });
  } catch (error) {
    return res.status(503).json({ status: "error" });
  }
});

const userRegistrationSchema = z.object({
  name: z.string("Please enter a valid name").trim().min(1),
  email: z.email("Please enter a valid email address").trim().toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long")
    .regex(/[A-Z]/, "Must include at least one uppercase letter")
    .regex(/[a-z]/, "Must include at least one lowercase letter")
    .regex(/[0-9]/, "Must include at least one number")
    .regex(/[^A-Za-z0-9]/, "Must include at least one special character"),
  organizationName: z
    .string("Please enter a valid organization name")
    .trim()
    .min(1),
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const body = userRegistrationSchema.parse(req.body);
    const hash = await bcrypt.hash(body.password, 10);
    const { user, organization } = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(schema.users)
        .values({
          name: body.name,
          email: body.email,
          passwordHash: hash,
        })
        .returning();
      const [organization] = await tx
        .insert(schema.organizations)
        .values({
          name: body.organizationName,
        })
        .returning();
      if (!user || !organization)
        throw new Error(
          "An unexpected error occurred while processing your request",
        );
      const [membership] = await tx
        .insert(schema.memberships)
        .values({
          userId: user.id,
          organizationId: organization.id,
          role: "owner",
        })
        .returning();
      const ledgerAccounts = await tx
        .insert(schema.ledgerAccounts)
        .values([
          {
            organizationId: organization.id,
            type: "paystack_clearing",
          },
          {
            organizationId: organization.id,
            type: "merchant_available",
          },
          {
            organizationId: organization.id,
            type: "payout_settlement",
          },
          {
            organizationId: organization.id,
            type: "platform_fee_revenue",
          },
        ])
        .returning();

      if (!(membership && ledgerAccounts))
        throw new Error(
          "An unexpected error occurred while processing your request",
        );
      return { organization, user };
    });
    const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, {
      expiresIn: "1d",
    });
    return res.status(201).json({
      user: { id: user.id, name: user.name, email: user.email },
      org: {
        id: organization.id,
        name: organization.name,
        feeBps: organization.feeBps,
      },
      token,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues });
    }
    if (error instanceof DrizzleQueryError) {
      if (
        error.cause &&
        "code" in error.cause &&
        error.cause.code === "23505"
      ) {
        return res.status(409).json({
          message: "An account with this email address already exists",
        });
      }
    }
    return res
      .status(500)
      .json({ message: "Database could not process request" });
  }
});

const userLoginSchema = z.object({
  email: z.email("Please enter a valid email address").trim().toLowerCase(),
  password: z.string().min(1),
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const body = userLoginSchema.parse(req.body);
    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, body.email));
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) return res.status(401).json({ message: "Invalid credentials" });
    const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, {
      expiresIn: "1d",
    });
    return res.status(200).json({
      token,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues });
    }
    return res.status(500).json({
      message: "An unexpected error occurred while processing your request",
    });
  }
});
