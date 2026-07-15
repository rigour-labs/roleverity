# ADR-005: Opportunity trust is independent of candidate fit

## Status

Accepted.

## Decision

Opportunity discovery stores immutable source observations and derives a versioned trust assessment with one of four statuses: `confirmed_active`, `likely_active`, `uncertain`, or `closed`.

Candidate fit remains a separate calculation. An uncertain opportunity may be visible but cannot receive an Apply recommendation. A closed opportunity is excluded from recommendation surfaces.

Only policy-approved sources participate in discovery. Greenhouse, Lever, and Ashby endpoints that match a versioned built-in policy may activate without per-source administrator review after a successful health and identity check. Generic HTML, unusual APIs, credentialed sources, and licensed providers create inert proposals; a Clerk-authorized `platform_admin` must record an approval before activation. Review sites require licensed access or remain outbound links.

Two healthy-source absence observations separated by at least six hours are required before inferred closure. A source outage preserves the prior trust state and records uncertainty instead of closing jobs.

## Consequences

- Candidate-facing claims require a source URL and observation time.
- LLMs may summarize trust evidence but cannot create signals or override closure rules.
- Source configuration stores authorization evidence and allowlisted domains, never credentials.
- Manual job URLs begin as uncertain and enter the same verification workflow.
- Commercial relationships cannot alter trust or recommendation ordering.
- Administrators manage policy, exceptions, health, and quarantine; they do not manually bootstrap every ordinary ATS source.
