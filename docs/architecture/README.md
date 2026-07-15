# Product architecture

This is one domain application across development and production, not two products.

## Boundaries

- `src/db/schema.ts` is the shared PostgreSQL domain model.
- `src/lib/providers/` isolates identity, AI, documents, notifications, and work dispatch.
- `src/lib/job-sources.ts` contains reviewed job-source adapters. Users cannot supply executable connector code.
- `src/lib/repository.ts` owns user-scoped persistence. Route handlers do not query another user's records.
- `scripts/worker.ts` claims bounded jobs with `FOR UPDATE SKIP LOCKED`, retries with backoff, and records dead letters.

## Non-negotiable invariants

1. `user` and `platform_admin` are authorization roles. Billing plans and features are entitlements. They are never interchangeable. Clerk is authoritative for both; PostgreSQL copies the latest values only for display and audit.
2. There is no organization tenant. Every private record is directly owned by a user.
3. Billable AI cannot be constructed when `MONTHLY_AI_BUDGET_CENTS=0`.
4. Cloud beta never persists original resumes. Browser extraction sends only text selected for structuring.
5. Development HTTP binds to `127.0.0.1`; this never replaces account authentication.
6. Cloud and local databases never synchronize implicitly.
7. Provider exhaustion must return a named capacity state and preserve existing work.
8. Recruiter contact data must be public or user-provided. Guessed email addresses are never labeled verified, and every displayed contact includes its source and confidence.
9. Local services reserve `127.0.0.1:1150-1154`. Containers communicate by service name and internal port; standard host ports are never assumed.
10. Development and production use the same authentication and product behavior. Infrastructure selectors cannot create an automatic owner or seeded records.
11. Authorization never trusts the cached role, plan, or feature fields in PostgreSQL. Every protected request derives access from its verified Clerk session, the configured platform Organization membership, and Clerk entitlements.
12. Opportunity trust and candidate fit are independent. Uncertain jobs cannot receive an Apply recommendation, and source outages cannot mass-close listings.
13. Known ATS sources may activate only through a versioned platform-approved URL and access policy. Generic HTML, credentialed, licensed, or otherwise exceptional sources remain inert until a Clerk-authorized platform admin approves them.
14. Discovery is campaign-driven. Jobs are stored once, pass deterministic retrieval and eligibility gates before detailed matching, and expire when no active campaign or application needs them.

## Request path

`UI -> authenticated route -> user-scoped repository -> PostgreSQL`

Authentication is checked at each page, layout, and route that accesses protected resources. The application does not depend on path-matching middleware, following Next.js 16 resource-based authorization guidance and avoiding a Cloudflare-incompatible Node.js Proxy boundary.

AI and ingestion extend this path only through their provider contracts. Platform settings are checked before dispatch and provider invocation. Admin mutations require `platform_admin` and are audit-event candidates.
