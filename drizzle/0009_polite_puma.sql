CREATE TYPE "public"."opportunity_report_status" AS ENUM('open', 'reviewing', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."opportunity_trust_status" AS ENUM('confirmed_active', 'likely_active', 'uncertain', 'closed');--> statement-breakpoint
CREATE TYPE "public"."source_access_method" AS ENUM('official_api', 'public_feed', 'reviewed_html', 'licensed_api', 'manual_url');--> statement-breakpoint
CREATE TYPE "public"."source_approval_status" AS ENUM('proposed', 'approved', 'paused', 'quarantined', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."trust_signal_outcome" AS ENUM('supports', 'conflicts', 'unknown');--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"primary_domain" text,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"industry" text,
	"locations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" jsonb NOT NULL,
	"source_url" text NOT NULL,
	"publisher" text NOT NULL,
	"confidence" integer NOT NULL,
	"licensed" boolean DEFAULT false NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "job_observations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"source_id" uuid,
	"check_type" text NOT NULL,
	"available" boolean NOT NULL,
	"response_status" integer,
	"source_url" text NOT NULL,
	"content_hash" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_trust_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"status" "opportunity_trust_status" NOT NULL,
	"signals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"uncertainties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"next_check_at" timestamp with time zone NOT NULL,
	"policy_version" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opportunity_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"detail" text,
	"status" "opportunity_report_status" DEFAULT 'open' NOT NULL,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employer_id" uuid,
	"source_type" "source_access_method" NOT NULL,
	"name" text NOT NULL,
	"base_url" text NOT NULL,
	"domains" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"authorization_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"configuration" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"proposed_rate_budget" integer DEFAULT 3 NOT NULL,
	"status" "source_approval_status" DEFAULT 'proposed' NOT NULL,
	"discovered_by_run_id" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "approval_status" "source_approval_status" DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "access_method" "source_access_method" DEFAULT 'official_api' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "approved_domains" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "authorization_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "rate_budget" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "terms_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "last_failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "company_id" uuid;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "trust_status" "opportunity_trust_status" DEFAULT 'uncertain' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "last_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "next_verification_at" timestamp with time zone;--> statement-breakpoint
UPDATE "job_sources" SET
	"access_method" = CASE WHEN "kind" = 'manual' THEN 'manual_url'::"source_access_method" ELSE 'official_api'::"source_access_method" END,
	"approved_domains" = CASE WHEN "base_url" LIKE 'https://%' THEN jsonb_build_array(split_part(split_part("base_url", '://', 2), '/', 1)) ELSE '[]'::jsonb END,
	"authorization_evidence" = CASE WHEN "kind" IN ('greenhouse','lever','ashby') THEN '["Existing reviewed official ATS adapter"]'::jsonb ELSE '[]'::jsonb END,
	"terms_reviewed_at" = CASE WHEN "kind" IN ('greenhouse','lever','ashby') THEN now() ELSE NULL END;--> statement-breakpoint
UPDATE "jobs" SET "trust_status"='uncertain', "next_verification_at"=now() WHERE "status"='active';--> statement-breakpoint
INSERT INTO "job_trust_assessments" ("job_id","status","signals","uncertainties","next_check_at","policy_version")
SELECT "id",'uncertain','[]'::jsonb,'["This existing opportunity is waiting for its first official-source verification."]'::jsonb,now(),'opportunity-trust-v1' FROM "jobs";--> statement-breakpoint
ALTER TABLE "company_facts" ADD CONSTRAINT "company_facts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_observations" ADD CONSTRAINT "job_observations_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_observations" ADD CONSTRAINT "job_observations_source_id_job_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."job_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_trust_assessments" ADD CONSTRAINT "job_trust_assessments_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_reports" ADD CONSTRAINT "opportunity_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_reports" ADD CONSTRAINT "opportunity_reports_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_reports" ADD CONSTRAINT "opportunity_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_proposals" ADD CONSTRAINT "source_proposals_employer_id_companies_id_fk" FOREIGN KEY ("employer_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_proposals" ADD CONSTRAINT "source_proposals_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "companies_normalized_name_idx" ON "companies" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "companies_primary_domain_idx" ON "companies" USING btree ("primary_domain");--> statement-breakpoint
CREATE INDEX "company_facts_company_kind_idx" ON "company_facts" USING btree ("company_id","kind","observed_at");--> statement-breakpoint
CREATE INDEX "job_observations_job_time_idx" ON "job_observations" USING btree ("job_id","observed_at");--> statement-breakpoint
CREATE INDEX "job_observations_source_time_idx" ON "job_observations" USING btree ("source_id","observed_at");--> statement-breakpoint
CREATE INDEX "job_trust_assessments_job_time_idx" ON "job_trust_assessments" USING btree ("job_id","assessed_at");--> statement-breakpoint
CREATE INDEX "opportunity_reports_job_status_idx" ON "opportunity_reports" USING btree ("job_id","status");--> statement-breakpoint
CREATE INDEX "opportunity_reports_user_time_idx" ON "opportunity_reports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "source_proposals_status_created_idx" ON "source_proposals" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "source_proposals_base_url_idx" ON "source_proposals" USING btree ("base_url");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;
