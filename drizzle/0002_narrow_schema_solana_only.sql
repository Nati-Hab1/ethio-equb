-- Step 2 of 2: narrow the schema to the Solana-only model (requires 0001 to have removed ETB rows).
-- The partial unique index's predicate depends on the payment_status enum being recreated below.
DROP INDEX IF EXISTS "payments_one_success_per_contribution_uq";--> statement-breakpoint
ALTER TABLE "equbs" DROP CONSTRAINT "equbs_currency_matches_model";--> statement-breakpoint
ALTER TABLE "payouts" DROP CONSTRAINT "payouts_recorded_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "contributions" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "equbs" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."currency";--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('EQUSD');--> statement-breakpoint
ALTER TABLE "contributions" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "equbs" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "equbs" ALTER COLUMN "payment_model" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."payment_model";--> statement-breakpoint
CREATE TYPE "public"."payment_model" AS ENUM('solana_spl');--> statement-breakpoint
ALTER TABLE "equbs" ALTER COLUMN "payment_model" SET DATA TYPE "public"."payment_model" USING "payment_model"::"public"."payment_model";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "provider" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."payment_provider";--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('solana');--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "provider" SET DATA TYPE "public"."payment_provider" USING "provider"::"public"."payment_provider";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DEFAULT 'pending'::text;--> statement-breakpoint
DROP TYPE "public"."payment_status";--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'success', 'failed');--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DEFAULT 'pending'::"public"."payment_status";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DATA TYPE "public"."payment_status" USING "status"::"public"."payment_status";--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "method" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."payout_method";--> statement-breakpoint
CREATE TYPE "public"."payout_method" AS ENUM('solana_program');--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "method" SET DATA TYPE "public"."payout_method" USING "method"::"public"."payout_method";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "provider_reference";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "checkout_url";--> statement-breakpoint
ALTER TABLE "payments" DROP COLUMN "failure_reason";--> statement-breakpoint
ALTER TABLE "payouts" DROP COLUMN "reference";--> statement-breakpoint
ALTER TABLE "payouts" DROP COLUMN "recorded_by_user_id";--> statement-breakpoint
ALTER TABLE "equbs" ADD CONSTRAINT "equbs_solana_only" CHECK ("equbs"."payment_model" = 'solana_spl' and "equbs"."currency" = 'EQUSD' and "equbs"."solana_equb_seed" is not null and "equbs"."solana_mint" is not null);--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_success_per_contribution_uq" ON "payments" USING btree ("contribution_id") WHERE "payments"."status" = 'success';
