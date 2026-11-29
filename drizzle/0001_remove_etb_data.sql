-- Equb becomes Solana-only (ETB / Chapa payment model removed, approved by the project owner on 2026-11-29).
-- Step 1 of 2: data only. Deletes every ETB Equb and everything that hangs off it, plus
-- the seeded ETB demo users. Safe to run before or after deploying the Solana-only code;
-- the schema itself is narrowed in 0002 once no running code reads the dropped columns.
CREATE TEMP TABLE _etb_equbs AS SELECT id FROM equbs WHERE payment_model::text = 'chapa_etb';--> statement-breakpoint
DELETE FROM notifications n USING _etb_equbs e WHERE n.href LIKE '/equbs/' || e.id::text || '%';--> statement-breakpoint
DELETE FROM notifications WHERE href LIKE '/payments/result%';--> statement-breakpoint
DELETE FROM payments WHERE provider::text = 'chapa' OR contribution_id IN (SELECT id FROM contributions WHERE equb_id IN (SELECT id FROM _etb_equbs));--> statement-breakpoint
DELETE FROM payouts WHERE method::text = 'manual_etb' OR equb_id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM contributions WHERE equb_id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM rounds WHERE equb_id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM equb_members WHERE equb_id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM audit_logs WHERE equb_id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM equbs WHERE id IN (SELECT id FROM _etb_equbs);--> statement-breakpoint
DELETE FROM audit_logs WHERE actor_user_id IN (SELECT id FROM users WHERE is_demo AND clerk_user_id LIKE 'demo_etb-%' AND NOT EXISTS (SELECT 1 FROM equb_members m WHERE m.user_id = users.id) AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.user_id = users.id) AND NOT EXISTS (SELECT 1 FROM equbs e WHERE e.organizer_id = users.id));--> statement-breakpoint
DELETE FROM users WHERE is_demo AND clerk_user_id LIKE 'demo_etb-%' AND NOT EXISTS (SELECT 1 FROM equb_members m WHERE m.user_id = users.id) AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.user_id = users.id) AND NOT EXISTS (SELECT 1 FROM equbs e WHERE e.organizer_id = users.id);--> statement-breakpoint
DROP TABLE _etb_equbs;
