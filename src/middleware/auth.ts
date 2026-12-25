import { db } from "../db/index.js";
import { eq, and } from "drizzle-orm";
import jwt from "jsonwebtoken";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { env } from "../env.js";
import * as schema from "../db/schema.js";
import * as z from "zod";

const jwtPayloadSchema = z.object({
  sub: z.number(),
});

export async function checkOrganizationAuthorization(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.slice(7).trim();
  if (
    !authHeader ||
    !authHeader.startsWith("Bearer ") ||
    authHeader.slice(7).trim().length === 0
  ) {
    return res.status(401).json({ message: "Authentication failed" });
  }
  if (!token) return res.status(401).json({ message: "Authentication failed" });
  let payload: { sub: number };
  try {
    payload = jwtPayloadSchema.parse(jwt.verify(token, env.JWT_SECRET));
  } catch (error) {
    return res.status(401).json({ message: "Authentication Failed" });
  }
  const orgId = Number(req.params.orgId);
  const userId = payload.sub;
  if (!orgId || !Number.isInteger(orgId) || orgId < 0)
    return res.status(400).json({ message: "Bad request" });
  try {
    const [membership] = await db
      .select()
      .from(schema.memberships)
      .where(
        and(
          eq(schema.memberships.organizationId, orgId),
          eq(schema.memberships.userId, userId),
        ),
      );
    if (!membership) return res.status(403).json({ message: "Forbidden" });
    res.locals.auth = { userId, orgId, role: membership.role };
  } catch (error) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
  next();
}
