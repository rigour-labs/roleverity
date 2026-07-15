# ADR-003: Source-backed recruiter contact intelligence

Status: accepted

The product may display recruiter or hiring-team contact information only when it is explicitly published on a job/careers page or entered by the user. Every contact record stores the source URL, source label, confidence, and verification time. The system does not scrape private profiles, buy contact databases, or present inferred personal email patterns as verified.

The useful product is a **contact path**, not an email dump. It combines the best available channel, why that person is relevant, evidence suitable for outreach, and a follow-up action. When no verified contact exists, the UI says so and lets the user add a known public contact rather than fabricating one.

Manual job import scans only the public description supplied by the user. If that text contains an email address, the product stores the exact address with the job URL as its source and labels it “Published in job description.” If no address is present, extraction returns no contact; company-domain pattern generation is prohibited.
