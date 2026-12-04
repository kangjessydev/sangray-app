-- Batch N-4: Indeks query optimal untuk tabel notifications (pinned DESC, audience timeline, dan partial unread)
CREATE INDEX IF NOT EXISTS "notifications_broadcast_pinned_desc_idx"
  ON "notifications" ("is_pinned" DESC, "created_at" DESC)
  WHERE ("audience" = 'guest_broadcast');--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "notifications_audience_created_desc_idx"
  ON "notifications" ("audience", "created_at" DESC);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "notifications_audience_unread_created_idx"
  ON "notifications" ("audience", "created_at" DESC)
  WHERE ("is_read" = false);
