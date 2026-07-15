# ADR-004: Clerk identity, authorization, and billing

Status: accepted

The product uses Clerk for authentication, social connections, platform roles, billing plans, and feature entitlements in both development and production. Development uses the Clerk development instance and production uses the production instance. Product behavior and authorization rules do not change between environments.

This is a B2C application. Users own their records directly; candidate data is never scoped by a Clerk Organization. One designated Clerk Organization is used only as the authorization realm for platform operators. It is not an application tenant and candidates do not need Organization membership.

## Authority boundaries

- Clerk owns credentials, verification, social login, recovery, sessions, the platform-operator Organization membership, subscriptions, plans, and features.
- PostgreSQL owns profiles, evidence, jobs, applications, product settings, usage, and audit data.
- PostgreSQL stores the last observed Clerk role, plan slug, and feature slugs only as a display and audit snapshot. Cached values never grant access.
- `user` and `platform_admin` are platform roles. Plans and features are independent billing entitlements.

The application maps `org:admin` membership in the exact `CLERK_PLATFORM_ORGANIZATION_ID` Organization to its internal `platform_admin` role. It also accepts the optional custom permission configured in `CLERK_PLATFORM_ADMIN_PERMISSION`, allowing fine-grained PBAC without changing application routes. A role in any other Organization grants no platform access. Missing Organization configuration, membership, role, or permission fails closed to `user`.

The backend resolves the membership through Clerk on each request and caches it only for that server render. PostgreSQL remains a display and audit snapshot and never grants access. Billing access uses the verified session's Clerk `has({ plan })` and `has({ feature })` checks. `CLERK_PLAN_PRIORITY` and `CLERK_FEATURE_SLUGS` contain exact slugs created in the Clerk Dashboard; source code does not invent billing identifiers.

Feature-gated endpoints compare only against feature slugs that passed Clerk's `has({ feature })` check. For example, setting `CLERK_AI_FEATURE_SLUG` makes AI generation return a named `feature_not_entitled` response when the active subscription lacks that feature. An empty value leaves that capability ungated for the initial beta.

## Request verification

Authorization is performed beside every protected resource. The application verifies only `session_token` tokens with Clerk `authenticateRequest()`, restricts `authorizedParties`, and optionally accepts `CLERK_JWT_KEY` for networkless verification. It does not use Next.js Node middleware because the selected OpenNext Cloudflare deployment currently rejects that middleware runtime.

`CLERK_AUTHORIZED_PARTIES` must contain only exact trusted application origins. Local development permits `http://127.0.0.1:1150` and `http://localhost:1150`; production contains only the production HTTPS origin.

## Clerk setup

1. Enable the required social connections in the Clerk Dashboard. The application uses Clerk's prebuilt sign-in and sign-up components and does not implement OAuth callbacks itself.
2. Create B2C plans and features in Clerk Billing. Copy their slugs into `CLERK_PLAN_PRIORITY` and `CLERK_FEATURE_SLUGS`.
3. Create or select one Clerk Organization that represents platform operators and copy its ID into `CLERK_PLATFORM_ORGANIZATION_ID`.
4. Add operators as Organization members. `org:admin` grants the current platform-admin capability.
5. For PBAC, create a custom permission such as `org:platform:manage`, assign it to the appropriate roles, and set `CLERK_PLATFORM_ADMIN_PERMISSION` to that exact key.
6. Configure a development billing gateway locally. Connect Stripe before enabling production billing.

Clerk Billing is still evolving, so the Clerk SDK is pinned to an exact version and upgraded deliberately after verification.

- [Clerk B2C Billing](https://clerk.com/docs/nextjs/guides/billing/for-b2c)
- [Clerk Roles and Permissions](https://clerk.com/docs/guides/organizations/control-access/roles-and-permissions)
- [Clerk `authenticateRequest()`](https://clerk.com/docs/reference/backend/authenticate-request)
- [Clerk SDK pinning](https://clerk.com/docs/pinning)
