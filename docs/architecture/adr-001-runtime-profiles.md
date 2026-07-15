# ADR-001: One product, environment-specific infrastructure

Status: accepted

The application uses the same Next.js routes, Clerk integration, PostgreSQL product schema, authorization rules, empty states, and user journeys in development and production. “Local” means the development deployment on the developer machine; “cloud” means the production deployment. They are not product modes. Clerk development keys are used on localhost and production keys are used after deployment; this is environment configuration, not different product behavior.

Only infrastructure adapters vary: PostgreSQL versus Neon transport, Ollama versus Workers AI, and filesystem versus no persistent cloud document store. `DEPLOYMENT_TARGET` is informational. `DATABASE_DRIVER`, `AI_PROVIDER`, `DOCUMENT_STORE`, and `NOTIFICATION_PROVIDER` select infrastructure and must not unlock, bypass, seed, or otherwise change product behavior.

Cloud limitations are product states, not silent fallbacks. A failed free-tier action must not switch to a billable provider.
