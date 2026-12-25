import {
  integer,
  pgTable,
  pgEnum,
  unique,
  bigint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Tenancy and RBAC

export const users = pgTable("users", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
});

export const organizations = pgTable("organizations", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  feeBps: integer("fee_bps").notNull().default(150),
});

export const membershipRoleEnum = pgEnum("role", ["member", "owner"]);
export const memberships = pgTable(
  "memberships",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizations.id),
    role: membershipRoleEnum().notNull(),
  },
  (table) => [unique().on(table.userId, table.organizationId)],
);

// Double-Entry Core
export const ledgerAccountsTypeEnum = pgEnum("type", [
  "paystack_clearing",
  "merchant_available",
  "platform_fee_revenue",
  "payout_settlement",
]);
export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizations.id),
    type: ledgerAccountsTypeEnum().notNull(),
  },
  (table) => [unique().on(table.organizationId, table.type)],
);

export const journalEntries = pgTable("journal_entries", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  organizationId: integer("organization_id")
    .notNull()
    .references(() => organizations.id),
  description: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const ledgerPostingsDirectionEnum = pgEnum("direction", [
  "credit",
  "debit",
]);
export const ledgerPostings = pgTable("ledger_postings", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  journalEntryId: integer("journal_entry_id")
    .references(() => journalEntries.id)
    .notNull(),
  ledgerAccountId: integer("ledger_account_id")
    .references(() => ledgerAccounts.id)
    .notNull(),
  organizationId: integer("organization_id")
    .notNull()
    .references(() => organizations.id),
  direction: ledgerPostingsDirectionEnum().notNull(),
  amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
});

// invoices webhooks and payouts
export const invoicesStatusEnum = pgEnum("status", ["issued", "paid"]);
export const invoices = pgTable("invoices", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  organizationId: integer("organization_id")
    .notNull()
    .references(() => organizations.id),
  reference: text().unique().notNull(),
  status: invoicesStatusEnum().notNull().default("issued"),
  amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
  customerEmail: text("customer_email").notNull(),
  description: text(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    paystackDataId: bigint("paystack_data_id", { mode: "number" }).notNull(),
    event: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.paystackDataId, table.event)],
);

export const payouts = pgTable(
  "payouts",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    organizationId: integer("organization_id")
      .references(() => organizations.id)
      .notNull(),
    amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    destination: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique().on(table.idempotencyKey, table.organizationId)],
);
