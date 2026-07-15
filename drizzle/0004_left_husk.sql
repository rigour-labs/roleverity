ALTER TABLE "users" ADD COLUMN "plan_key" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "feature_keys" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "entitlements_updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "plan";