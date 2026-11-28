/**
 * Equb relational schema (Drizzle ORM, PostgreSQL / Neon).
 *
 * Conventions
 * - All money columns are `bigint` MINOR UNITS (ETB santim, or SPL token base units).
 *   Floating point is never used for money. See `src/lib/equb/money.ts`.
 * - Timestamps are `timestamptz` (stored UTC, rendered in Africa/Addis_Ababa by default).
 * - Uniqueness constraints are the last line of defence against duplicate
 *   memberships, contributions, payment references and payouts. Service code
 *   checks first for friendly errors, but the database is the invariant.
 * - For Solana Equbs the chain is the source of truth; rows here are a mirror
 *   written only after the server has read the confirmed transaction and the
 *   on-chain Equb account (see `src/lib/solana/sync.ts`).
 */
import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------- enums

/** ETB Equbs settle through Chapa + an off-chain ledger. Solana Equbs settle on-chain. */
export const paymentModelEnum = pgEnum("payment_model", ["chapa_etb", "solana_spl"]);
export const currencyEnum = pgEnum("currency", ["ETB", "EQUSD"]);
export const frequencyEnum = pgEnum("frequency", ["weekly", "biweekly", "monthly"]);

/**
 * pending_chain: Solana Equb created in the app but `initialize_equb` not yet confirmed.
 * open: accepting members. active: rounds running. completed / cancelled: terminal.
 */
export const equbStatusEnum = pgEnum("equb_status", [
  "pending_chain",
  "open",
  "active",
  "completed",
  "cancelled",
]);
export const memberStatusEnum = pgEnum("member_status", ["active", "left", "removed"]);
export const roundStatusEnum = pgEnum("round_status", [
  "upcoming",
  "collecting",
  "payout_ready",
  "paid_out",
  "refunded",
]);
export const contributionStatusEnum = pgEnum("contribution_status", [
  "unpaid",
  "processing",
  "paid",
  "refunded",
]);
export const paymentProviderEnum = pgEnum("payment_provider", ["chapa", "solana"]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "success",
  "failed",
  "cancelled",
  /** Verified success, but the contribution was already settled by another payment. Needs manual refund. */
  "duplicate",
]);
export const payoutMethodEnum = pgEnum("payout_method", [
  "solana_program",
  /** Organizer-recorded off-platform ETB transfer. NOT a verified money transfer. */
  "manual_etb",
]);
export const payoutStatusEnum = pgEnum("payout_status", ["pending", "completed", "failed"]);

// ---------------------------------------------------------------- tables

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  imageUrl: text("image_url"),
  /** True for rows created by `scripts/seed-demo.ts`. Shown as "Demo data" in the UI. */
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Base58 public key. Only stored after a signed-nonce ownership proof. */
    address: text("address").notNull(),
    verified: boolean("verified").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One wallet can only ever belong to one Equb account.
    uniqueIndex("wallets_address_uq").on(t.address),
    index("wallets_user_idx").on(t.userId),
  ],
);

/** Single-use nonces for wallet ownership proofs (anti-replay). */
export const walletChallenges = pgTable(
  "wallet_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    address: text("address").notNull(),
    nonce: text("nonce").notNull().unique(),
    message: text("message").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wallet_challenges_user_idx").on(t.userId)],
);

export const equbs = pgTable(
  "equbs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    rules: text("rules").notNull().default(""),
    contributionAmount: bigint("contribution_amount", { mode: "bigint" }).notNull(),
    currency: currencyEnum("currency").notNull(),
    paymentModel: paymentModelEnum("payment_model").notNull(),
    frequency: frequencyEnum("frequency").notNull(),
    maxMembers: integer("max_members").notNull(),
    graceDays: integer("grace_days").notNull().default(0),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    status: equbStatusEnum("status").notNull(),
    /** 1-based. 0 before the Equb starts. */
    currentRound: integer("current_round").notNull().default(0),
    inviteCode: text("invite_code").notNull().unique(),
    /** Solana only: Equb PDA, its numeric seed id, and the SPL mint. */
    solanaAddress: text("solana_address").unique(),
    solanaEqubSeed: bigint("solana_equb_seed", { mode: "bigint" }),
    solanaMint: text("solana_mint"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("equbs_organizer_idx").on(t.organizerId),
    check("equbs_amount_positive", sql`${t.contributionAmount} > 0`),
    check("equbs_members_range", sql`${t.maxMembers} between 2 and 20`),
    check("equbs_grace_range", sql`${t.graceDays} between 0 and 14`),
    // Currency and payment model must agree: no mixed-currency Equbs.
    check(
      "equbs_currency_matches_model",
      sql`(${t.paymentModel} = 'chapa_etb' and ${t.currency} = 'ETB') or (${t.paymentModel} = 'solana_spl' and ${t.currency} = 'EQUSD')`,
    ),
  ],
);

export const equbMembers = pgTable(
  "equb_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    equbId: uuid("equb_id")
      .notNull()
      .references(() => equbs.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    walletAddress: text("wallet_address"),
    status: memberStatusEnum("status").notNull().default("active"),
    /** 1-based payout position == the round in which this member receives the pot. */
    payoutPosition: integer("payout_position").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("equb_members_equb_user_uq").on(t.equbId, t.userId),
    // Reordering is done in two phases (negative temp positions first) inside one transaction.
    uniqueIndex("equb_members_equb_position_uq").on(t.equbId, t.payoutPosition),
    index("equb_members_user_idx").on(t.userId),
  ],
);

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    equbId: uuid("equb_id")
      .notNull()
      .references(() => equbs.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    recipientMemberId: uuid("recipient_member_id")
      .notNull()
      .references(() => equbMembers.id),
    expectedAmount: bigint("expected_amount", { mode: "bigint" }).notNull(),
    confirmedAmount: bigint("confirmed_amount", { mode: "bigint" }).notNull().default(sql`0`),
    status: roundStatusEnum("status").notNull().default("upcoming"),
  },
  (t) => [
    uniqueIndex("rounds_equb_number_uq").on(t.equbId, t.roundNumber),
    check("rounds_confirmed_le_expected", sql`${t.confirmedAmount} <= ${t.expectedAmount}`),
  ],
);

export const contributions = pgTable(
  "contributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    equbId: uuid("equb_id")
      .notNull()
      .references(() => equbs.id, { onDelete: "cascade" }),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => equbMembers.id),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    currency: currencyEnum("currency").notNull(),
    status: contributionStatusEnum("status").notNull().default("unpaid"),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [
    // Exactly one obligation per member per round.
    uniqueIndex("contributions_round_member_uq").on(t.roundId, t.memberId),
    index("contributions_member_idx").on(t.memberId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contributionId: uuid("contribution_id")
      .notNull()
      .references(() => contributions.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    provider: paymentProviderEnum("provider").notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    currency: currencyEnum("currency").notNull(),
    /** Chapa `tx_ref` we generated (unique), or the Solana signature for on-chain payments. */
    txRef: text("tx_ref").notNull().unique(),
    /** Chapa's own reference returned by verify (receipt id). */
    providerReference: text("provider_reference"),
    checkoutUrl: text("checkout_url"),
    solanaSignature: text("solana_signature").unique(),
    paymentMethod: text("payment_method"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    failureReason: text("failure_reason"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payments_contribution_idx").on(t.contributionId),
    index("payments_user_idx").on(t.userId),
    // At most one successful payment per contribution (duplicates are recorded as 'duplicate').
    uniqueIndex("payments_one_success_per_contribution_uq")
      .on(t.contributionId)
      .where(sql`${t.status} = 'success'`),
  ],
);

export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    equbId: uuid("equb_id")
      .notNull()
      .references(() => equbs.id, { onDelete: "cascade" }),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id)
      .unique(), // one payout per round, ever
    recipientMemberId: uuid("recipient_member_id")
      .notNull()
      .references(() => equbMembers.id),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    currency: currencyEnum("currency").notNull(),
    method: payoutMethodEnum("method").notNull(),
    /** Manual ETB: organizer-entered bank/telebirr reference (unverified). */
    reference: text("reference"),
    solanaSignature: text("solana_signature").unique(),
    status: payoutStatusEnum("status").notNull(),
    recordedByUserId: uuid("recorded_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("payouts_equb_idx").on(t.equbId)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    href: text("href"),
    /** Idempotency key so reminders/events are never duplicated. */
    dedupeKey: text("dedupe_key").notNull(),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notifications_user_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    equbId: uuid("equb_id").references(() => equbs.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    /** Non-sensitive metadata only (no card data, no keys, no PII beyond ids). */
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_equb_idx").on(t.equbId, t.createdAt)],
);

// ---------------------------------------------------------------- relations

export const usersRelations = relations(users, ({ many }) => ({
  wallets: many(wallets),
  memberships: many(equbMembers),
}));

export const equbsRelations = relations(equbs, ({ one, many }) => ({
  organizer: one(users, { fields: [equbs.organizerId], references: [users.id] }),
  members: many(equbMembers),
  rounds: many(rounds),
  contributions: many(contributions),
  payouts: many(payouts),
}));

export const equbMembersRelations = relations(equbMembers, ({ one, many }) => ({
  equb: one(equbs, { fields: [equbMembers.equbId], references: [equbs.id] }),
  user: one(users, { fields: [equbMembers.userId], references: [users.id] }),
  contributions: many(contributions),
}));

export const roundsRelations = relations(rounds, ({ one, many }) => ({
  equb: one(equbs, { fields: [rounds.equbId], references: [equbs.id] }),
  recipient: one(equbMembers, { fields: [rounds.recipientMemberId], references: [equbMembers.id] }),
  contributions: many(contributions),
  payout: one(payouts),
}));

export const contributionsRelations = relations(contributions, ({ one, many }) => ({
  equb: one(equbs, { fields: [contributions.equbId], references: [equbs.id] }),
  round: one(rounds, { fields: [contributions.roundId], references: [rounds.id] }),
  member: one(equbMembers, { fields: [contributions.memberId], references: [equbMembers.id] }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  contribution: one(contributions, {
    fields: [payments.contributionId],
    references: [contributions.id],
  }),
  user: one(users, { fields: [payments.userId], references: [users.id] }),
}));

export const payoutsRelations = relations(payouts, ({ one }) => ({
  equb: one(equbs, { fields: [payouts.equbId], references: [equbs.id] }),
  round: one(rounds, { fields: [payouts.roundId], references: [rounds.id] }),
  recipient: one(equbMembers, { fields: [payouts.recipientMemberId], references: [equbMembers.id] }),
}));

export type User = typeof users.$inferSelect;
export type Equb = typeof equbs.$inferSelect;
export type EqubMember = typeof equbMembers.$inferSelect;
export type Round = typeof rounds.$inferSelect;
export type Contribution = typeof contributions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Payout = typeof payouts.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
