# Product behavior and UX states

## Today

The primary surface chooses one next-best action. Interview preparation outranks new applications; overdue follow-ups outrank new discovery. The action always states why it was selected, estimated effort, and expected impact.

## Jobs

Campaign role retrieval and hard constraints are applied before detailed evidence matching and score ordering. A match exposes fit, reality, potential, effort, recommendation, and reasons. Saving is optimistic, but rolls back visibly when persistence fails. An empty filtered list explains how to recover.

Every opportunity also exposes a categorical trust status, last verification time, decisive source evidence, contradictions, and unknowns. Internal trust scores and database identifiers are never candidate-facing. `uncertain` opportunities are capped at Investigate; `closed` opportunities do not appear in recommendations. Company information without sourced facts displays Unknown.

Each match also exposes a source-backed contact path. A verified public recruiter email is shown with its source and age. User-provided contacts are labeled as such. Missing contact information produces an honest empty state and an add-contact workflow; the product never guesses a personal email.

## Applications

Stage movement is optimistic and user-scoped. A failed write restores the previous board and says so. Destructive closing or withdrawal requires a separate confirmation flow before it is added.

## Career evidence

PDF and DOCX byte extraction occurs in-browser and original files are never uploaded. Source-mapped text may be sent to the configured AI provider for bounded structuring. Deterministic candidates appear first; AI enrichment cannot block review. Every enriched candidate must resolve to valid source-line IDs, and nothing becomes reusable until the user verifies it.

## Capacity

Capacity is never represented as an unknown server error. The UI distinguishes daily limit, zero monthly budget, provider unavailable, and feature disabled. Existing user work remains unchanged.

## Accessibility and growth

All interactive controls require a text label, visible keyboard focus, touch-safe size, and reduced-motion behavior. Mobile keeps the five primary user journeys; platform administration remains outside the mobile primary navigation. New features should extend an existing journey before adding navigation.

Phone is the baseline layout. Tablet progressively adds columns without shrinking touch targets. Desktop adds persistent navigation and denser comparison views. Application stages use horizontal snap on phones so each stage remains readable instead of compressing into narrow columns.

## Appearance

The interface uses semantic design tokens rather than page-specific colors. Light and dark themes must preserve hierarchy, visible focus, readable status colors, and sufficient contrast. The system preference follows operating-system changes in real time; an explicit light or dark choice persists on the device. Theme resolution runs before hydration so navigation does not flash the wrong appearance.
