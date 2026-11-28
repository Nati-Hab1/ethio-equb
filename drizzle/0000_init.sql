CREATE TYPE "public"."contribution_status" AS ENUM('unpaid', 'processing', 'paid', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('ETB', 'EQUSD');--> statement-breakpoint
CREATE TYPE "public"."equb_status" AS ENUM('pending_chain', 'open', 'active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."frequency" AS ENUM('weekly', 'biweekly', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('active', 'left', 'removed');--> statement-breakpoint
CREATE TYPE "public"."payment_model" AS ENUM('chapa_etb', 'solana_spl');--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('chapa', 'solana');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'success', 'failed', 'cancelled', 'duplicate');--> statement-breakpoint
CREATE TYPE "public"."payout_method" AS ENUM('solana_program', 'manual_etb');--> statement-breakpoint
CREATE TYPE "public"."payout_status" AS ENUM('pending', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."round_status" AS ENUM('upcoming', 'collecting', 'payout_ready', 'paid_out', 'refunded');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"equb_id" uuid,
	"action" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equb_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"currency" "currency" NOT NULL,
	"status" "contribution_status" DEFAULT 'unpaid' NOT NULL,
	"due_date" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "equb_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equb_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"wallet_address" text,
	"status" "member_status" DEFAULT 'active' NOT NULL,
	"payout_position" integer NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "equbs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"rules" text DEFAULT '' NOT NULL,
	"contribution_amount" bigint NOT NULL,
	"currency" "currency" NOT NULL,
	"payment_model" "payment_model" NOT NULL,
	"frequency" "frequency" NOT NULL,
	"max_members" integer NOT NULL,
	"grace_days" integer DEFAULT 0 NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"status" "equb_status" NOT NULL,
	"current_round" integer DEFAULT 0 NOT NULL,
	"invite_code" text NOT NULL,
	"solana_address" text,
	"solana_equb_seed" bigint,
	"solana_mint" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "equbs_invite_code_unique" UNIQUE("invite_code"),
	CONSTRAINT "equbs_solana_address_unique" UNIQUE("solana_address"),
	CONSTRAINT "equbs_amount_positive" CHECK ("equbs"."contribution_amount" > 0),
	CONSTRAINT "equbs_members_range" CHECK ("equbs"."max_members" between 2 and 20),
	CONSTRAINT "equbs_grace_range" CHECK ("equbs"."grace_days" between 0 and 14),
	CONSTRAINT "equbs_currency_matches_model" CHECK (("equbs"."payment_model" = 'chapa_etb' and "equbs"."currency" = 'ETB') or ("equbs"."payment_model" = 'solana_spl' and "equbs"."currency" = 'EQUSD'))
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"href" text,
	"dedupe_key" text NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contribution_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" "payment_provider" NOT NULL,
	"amount" bigint NOT NULL,
	"currency" "currency" NOT NULL,
	"tx_ref" text NOT NULL,
	"provider_reference" text,
	"checkout_url" text,
	"solana_signature" text,
	"payment_method" text,
	"status" "payment_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_tx_ref_unique" UNIQUE("tx_ref"),
	CONSTRAINT "payments_solana_signature_unique" UNIQUE("solana_signature")
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equb_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"recipient_member_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"currency" "currency" NOT NULL,
	"method" "payout_method" NOT NULL,
	"reference" text,
	"solana_signature" text,
	"status" "payout_status" NOT NULL,
	"recorded_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "payouts_round_id_unique" UNIQUE("round_id"),
	CONSTRAINT "payouts_solana_signature_unique" UNIQUE("solana_signature")
);
--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equb_id" uuid NOT NULL,
	"round_number" integer NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"due_date" timestamp with time zone NOT NULL,
	"recipient_member_id" uuid NOT NULL,
	"expected_amount" bigint NOT NULL,
	"confirmed_amount" bigint DEFAULT 0 NOT NULL,
	"status" "round_status" DEFAULT 'upcoming' NOT NULL,
	CONSTRAINT "rounds_confirmed_le_expected" CHECK ("rounds"."confirmed_amount" <= "rounds"."expected_amount")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"image_url" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
CREATE TABLE "wallet_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"address" text NOT NULL,
	"nonce" text NOT NULL,
	"message" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_challenges_nonce_unique" UNIQUE("nonce")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"address" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_equb_id_equbs_id_fk" FOREIGN KEY ("equb_id") REFERENCES "public"."equbs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_equb_id_equbs_id_fk" FOREIGN KEY ("equb_id") REFERENCES "public"."equbs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_member_id_equb_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."equb_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equb_members" ADD CONSTRAINT "equb_members_equb_id_equbs_id_fk" FOREIGN KEY ("equb_id") REFERENCES "public"."equbs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equb_members" ADD CONSTRAINT "equb_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equbs" ADD CONSTRAINT "equbs_organizer_id_users_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_equb_id_equbs_id_fk" FOREIGN KEY ("equb_id") REFERENCES "public"."equbs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_recipient_member_id_equb_members_id_fk" FOREIGN KEY ("recipient_member_id") REFERENCES "public"."equb_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_equb_id_equbs_id_fk" FOREIGN KEY ("equb_id") REFERENCES "public"."equbs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_recipient_member_id_equb_members_id_fk" FOREIGN KEY ("recipient_member_id") REFERENCES "public"."equb_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_challenges" ADD CONSTRAINT "wallet_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_equb_idx" ON "audit_logs" USING btree ("equb_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contributions_round_member_uq" ON "contributions" USING btree ("round_id","member_id");--> statement-breakpoint
CREATE INDEX "contributions_member_idx" ON "contributions" USING btree ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "equb_members_equb_user_uq" ON "equb_members" USING btree ("equb_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "equb_members_equb_position_uq" ON "equb_members" USING btree ("equb_id","payout_position");--> statement-breakpoint
CREATE INDEX "equb_members_user_idx" ON "equb_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "equbs_organizer_idx" ON "equbs" USING btree ("organizer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_dedupe_uq" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payments_contribution_idx" ON "payments" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "payments_user_idx" ON "payments" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_success_per_contribution_uq" ON "payments" USING btree ("contribution_id") WHERE "payments"."status" = 'success';--> statement-breakpoint
CREATE INDEX "payouts_equb_idx" ON "payouts" USING btree ("equb_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rounds_equb_number_uq" ON "rounds" USING btree ("equb_id","round_number");--> statement-breakpoint
CREATE INDEX "wallet_challenges_user_idx" ON "wallet_challenges" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wallets_address_uq" ON "wallets" USING btree ("address");--> statement-breakpoint
CREATE INDEX "wallets_user_idx" ON "wallets" USING btree ("user_id");