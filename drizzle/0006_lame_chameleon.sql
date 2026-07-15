ALTER TABLE "job_requirements" ADD COLUMN "fingerprint" text;--> statement-breakpoint
UPDATE "job_requirements" SET "fingerprint" = md5(lower("requirement")) WHERE "fingerprint" IS NULL;--> statement-breakpoint
ALTER TABLE "job_requirements" ALTER COLUMN "fingerprint" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_outcomes_application_kind_idx" ON "campaign_outcomes" USING btree ("application_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "job_requirements_job_fingerprint_idx" ON "job_requirements" USING btree ("job_id","fingerprint");
