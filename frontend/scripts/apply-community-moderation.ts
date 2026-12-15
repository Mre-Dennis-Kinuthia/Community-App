/**
 * Apply community moderation tables to the shared database.
 * Usage: npx tsx --env-file=.env.local scripts/apply-community-moderation.ts
 */
import { neon } from "@neondatabase/serverless"
import { config } from "dotenv"
import { resolve } from "node:path"

const root = resolve(__dirname, "..")
config({ path: resolve(root, ".env.local") })
config({ path: resolve(root, ".env") })

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
if (!connectionString) {
  console.log("[apply-community-moderation] Skipping: database URL is not configured")
  process.exit(0)
}

const sql = neon(connectionString)

async function main() {
  await sql`
    CREATE TABLE IF NOT EXISTS "moderation_cases" (
      "id" TEXT PRIMARY KEY,
      "member_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "field_id" TEXT NOT NULL,
      "issue_category" TEXT NOT NULL,
      "detection_source" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'flagged',
      "priority" TEXT NOT NULL DEFAULT 'medium',
      "assigned_moderator_id" TEXT REFERENCES "admin_users"("id") ON DELETE SET NULL,
      "original_value" TEXT,
      "current_value" TEXT,
      "reason" TEXT NOT NULL,
      "resolution_reason" TEXT,
      "open_case_key" TEXT UNIQUE,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "resolved_at" TIMESTAMP(3),
      "last_contact_at" TIMESTAMP(3),
      "follow_up_at" TIMESTAMP(3)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS "correction_requests" (
      "id" TEXT PRIMARY KEY,
      "case_id" TEXT NOT NULL REFERENCES "moderation_cases"("id") ON DELETE CASCADE,
      "member_id" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'sent',
      "message" TEXT NOT NULL,
      "current_value" TEXT,
      "submitted_value" TEXT,
      "response_type" TEXT,
      "follow_up_at" TIMESTAMP(3),
      "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "responded_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS "moderation_actions" (
      "id" TEXT PRIMARY KEY,
      "case_id" TEXT NOT NULL REFERENCES "moderation_cases"("id") ON DELETE CASCADE,
      "actor_id" TEXT REFERENCES "admin_users"("id") ON DELETE SET NULL,
      "action" TEXT NOT NULL,
      "details" JSONB,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS "moderation_notification_events" (
      "id" TEXT PRIMARY KEY,
      "request_id" TEXT NOT NULL REFERENCES "correction_requests"("id") ON DELETE CASCADE,
      "channel" TEXT NOT NULL,
      "status" TEXT NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 1,
      "last_error" TEXT,
      "sent_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `

  await sql`CREATE INDEX IF NOT EXISTS "moderation_cases_member_id_idx" ON "moderation_cases"("member_id")`
  await sql`CREATE INDEX IF NOT EXISTS "moderation_cases_status_idx" ON "moderation_cases"("status")`
  await sql`CREATE INDEX IF NOT EXISTS "moderation_cases_assigned_moderator_id_idx" ON "moderation_cases"("assigned_moderator_id")`
  await sql`CREATE INDEX IF NOT EXISTS "moderation_cases_created_at_idx" ON "moderation_cases"("created_at")`
  await sql`CREATE INDEX IF NOT EXISTS "correction_requests_case_id_idx" ON "correction_requests"("case_id")`
  await sql`CREATE INDEX IF NOT EXISTS "correction_requests_member_id_idx" ON "correction_requests"("member_id")`
  await sql`CREATE INDEX IF NOT EXISTS "moderation_actions_case_id_idx" ON "moderation_actions"("case_id")`
  await sql`CREATE INDEX IF NOT EXISTS "moderation_notification_events_request_id_idx" ON "moderation_notification_events"("request_id")`

  console.log("[apply-community-moderation] Moderation tables are ready")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
