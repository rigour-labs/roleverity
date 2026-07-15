ALTER TABLE "candidate_profiles" ADD COLUMN "onboarding_completed_at" timestamp with time zone;
--> statement-breakpoint
INSERT INTO "candidate_profiles" ("user_id", "target_roles", "onboarding_completed_at")
SELECT "users"."id", "campaign"."target_roles", now()
FROM "users"
JOIN LATERAL (
  SELECT "campaigns"."target_roles"
  FROM "campaigns"
  WHERE "campaigns"."user_id" = "users"."id"
    AND "campaigns"."status" IN ('active', 'draft')
    AND jsonb_array_length("campaigns"."target_roles") > 0
  ORDER BY "campaigns"."updated_at" DESC
  LIMIT 1
) AS "campaign" ON true
WHERE EXISTS (
  SELECT 1 FROM "career_evidence"
  WHERE "career_evidence"."user_id" = "users"."id"
)
ON CONFLICT ("user_id") DO NOTHING;
--> statement-breakpoint
UPDATE "candidate_profiles"
SET "onboarding_completed_at" = now()
WHERE "onboarding_completed_at" IS NULL
  AND jsonb_array_length("target_roles") > 0
  AND EXISTS (
    SELECT 1 FROM "career_evidence"
    WHERE "career_evidence"."user_id" = "candidate_profiles"."user_id"
  )
  AND EXISTS (
    SELECT 1 FROM "campaigns"
    WHERE "campaigns"."user_id" = "candidate_profiles"."user_id"
      AND "campaigns"."status" IN ('active', 'draft')
  );
