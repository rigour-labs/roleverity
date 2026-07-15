# ADR-006: Opportunity indexing follows active campaign demand

## Status

Accepted.

## Decision

The platform maintains a short-lived shared opportunity index rather than a permanent copy of every discovered listing.

Each normalized job is stored once. Active campaigns first retrieve candidates by role and location, then apply deterministic eligibility gates. Only eligible campaign-job pairs enter evidence matching. Detailed match results and recommendation versions are persisted for explanation and calibration.

Applications retain the campaign that produced them. Interview and offer outcomes calibrate only that campaign; changing the active campaign later cannot relabel historical outcomes. Personal feedback and outcomes may adjust soft preference scoring, but never hard eligibility constraints.

Transient campaign candidates expire after 14 days. Redundant source observations expire after 30 days while the latest observation remains. Unlinked jobs with no live campaign candidate expire after 14 days. Jobs linked to an application are excluded from transient retention.

The worker runs retention independently of ingestion and nulls embeddings for inactive jobs. Raw HTTP response bodies are never persisted by the ingestion adapters.

## Consequences

- One source fetch may benefit every compatible active campaign.
- Hard-gated and unrelated jobs do not consume detailed matching work.
- Database growth follows active demand and durable candidate outcomes rather than total web inventory.
- Admin metrics distinguish active jobs, retrieved candidates, gated candidates, matched candidates, observations, and application-linked jobs.
- Candidate constraints remain deterministic and cannot be changed by learned calibration.
