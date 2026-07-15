CREATE TYPE "public"."campaign_job_stage" AS ENUM('retrieved', 'gated_out', 'eligible', 'matched');--> statement-breakpoint
CREATE TABLE "campaign_job_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"stage" "campaign_job_stage" DEFAULT 'retrieved' NOT NULL,
	"retrieval_score" integer NOT NULL,
	"hard_gate_failures" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"first_considered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_considered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "last_observed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_job_candidates" ADD CONSTRAINT "campaign_job_candidates_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_job_candidates" ADD CONSTRAINT "campaign_job_candidates_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_job_candidates_campaign_job_idx" ON "campaign_job_candidates" USING btree ("campaign_id","job_id");--> statement-breakpoint
CREATE INDEX "campaign_job_candidates_campaign_stage_idx" ON "campaign_job_candidates" USING btree ("campaign_id","stage","retrieval_score");--> statement-breakpoint
CREATE INDEX "campaign_job_candidates_expiry_idx" ON "campaign_job_candidates" USING btree ("expires_at");