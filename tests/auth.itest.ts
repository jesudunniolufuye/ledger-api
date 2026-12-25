import { expect, it, describe, beforeEach } from "vitest";
import { app} from "../src/app.js";
import { db } from "../src/db/index.js";
import request from "supertest";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema.js";
import jwt from "jsonwebtoken";
import { env } from "../src/env.js";

beforeEach(async () => {
  await db.execute(sql`TRUNCATE users,organizations RESTART IDENTITY CASCADE`);
});

describe("Account Registration", () => {
  it("should send 201 and contain 1 row in users, organizations, 1 'owner' row in memberships, 4 rows in ledgerAccounts on valid credentials", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Madrigal Electromotive",
    });
    const users = await db.select().from(schema.users);

    const organizations = await db.select().from(schema.organizations);

    const memberships = await db.select().from(schema.memberships);

    const ledgerAccounts = await db.select().from(schema.ledgerAccounts);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: { id: users[0]?.id, name: users[0]?.name, email: users[0]?.email },
      org: {
        id: organizations[0]?.id,
        name: organizations[0]?.name,
        feeBps: 150,
      },
      token: expect.any(String),
    });

    const typeArray = ledgerAccounts.map((row) => row.type);

    expect(users).toHaveLength(1);
    expect(organizations).toHaveLength(1);
    expect(memberships[0]?.role).toBe("owner");
    expect(typeArray.sort()).toEqual(["merchant_available", "payout_settlement", "paystack_clearing", "platform_fee_revenue"]);
  });
  it("should register with email once and send 409 on registering again with the same email", async () => {
    let res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Madrigal Electromotive",
    });
    expect(res.status).toBe(201);

    res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Los Pollos Hermanos",
    });

    const users = await db.select().from(schema.users);

    const organizations = await db.select().from(schema.organizations);

    const ledgerAccounts = await db.select().from(schema.ledgerAccounts);

    expect(res.status).toBe(409);
    expect(users).toHaveLength(1);
    expect(organizations).toHaveLength(1);
    expect(ledgerAccounts).toHaveLength(4);
  });
});
describe("Account Login", () => {
  it("should send 200 on valid credentials wtih token and user", async () => {
    let res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Madrigal Electromotive",
    });

    res = await request(app).post("/api/auth/login").send({
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
    });

    const [user] = await db.select().from(schema.users);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      token: expect.any(String),
      user: { id: user?.id, name: user?.name, email: user?.email },
    });
    const tokenVerification = jwt.verify(res.body.token, env.JWT_SECRET);
    expect(tokenVerification.sub).toBe(user?.id);
  });

  it("Should send 401 on wrong password", async () => {
    let res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Madrigal Electromotive",
    });

    res = await request(app).post("/api/auth/login").send({
      email: "michaelehrman@gmail.com",
      password: "WrongPassword123!",
    });

    expect(res.status).toBe(401);
  });

  it("Should send 401 on unknown email", async () => {
    let res = await request(app).post("/api/auth/register").send({
      name: "Michael Ehrmantraut",
      email: "michaelehrman@gmail.com",
      password: "StrongPassword123!",
      organizationName: "Madrigal Electromotive",
    });

    res = await request(app).post("/api/auth/login").send({
      email: "lydia@gmail.com",
      password: "StrongPassword123!",
    });

    expect(res.status).toBe(401);
  });
});
