# DomainScope Production Rollback Runbook

**Purpose:** Restore the last known-good Vercel Production deployment if a release causes a material outage or critical regression.

**Safety:** This document describes a controlled rollback. Do not execute a Production rollback for rehearsal. A real rollback changes live traffic and requires an explicit incident decision.

## Current release baseline

- Project: `domain-intelligence-lab-44ko`
- Production domain: `https://www.domainscopelab.xyz`
- Current Production deployment: `dpl_2noK6B5msVmM6XQoM2ChBYxCToo3`
- Current commit: `6ff37dfe8aaf54dad2d7024d20a72ede62ea1f6c`
- Previous known-good Production deployment: `dpl_GWVFo1a12L4A5Lr2rGS2wGfc46df`
- Previous commit: `a773214154fabae0810288b82fe4edab498a02c8`

Both deployments were observed in Vercel as `READY`. The previous deployment is marked by Vercel as a rollback candidate and has the same production aliases, including `www.domainscopelab.xyz`.

## Rollback triggers

Consider rollback when one or more of the following are confirmed after release:

- Production homepage or critical pages return persistent 5xx errors.
- Core APIs or MCP transport fail for a material portion of requests.
- Rate limiting blocks legitimate users unexpectedly or fails in a way that creates unacceptable abuse exposure.
- A critical regression cannot be mitigated safely with a small forward fix.

Do not roll back solely because an unrelated provider integration check is red. First establish whether the issue affects the Vercel-hosted production application.

## Controlled rollback procedure

1. Confirm the incident, affected routes, start time, and impact. Capture relevant Vercel runtime logs.
2. Confirm the target deployment is still `READY` and belongs to this Vercel project:
   - Target deployment: `dpl_GWVFo1a12L4A5Lr2rGS2wGfc46df`
   - Target commit: `a773214154fabae0810288b82fe4edab498a02c8`
3. Obtain explicit approval from the project owner before changing Production traffic.
4. In Vercel, use the project's rollback action to point Production traffic to the exact target deployment above. Do not create a new deployment from an arbitrary branch or use an unverified commit.
5. Wait until Vercel confirms the rollback/alias update has completed.
6. Verify `https://www.domainscopelab.xyz/`, key public pages, and critical API routes. Check HTTP status, response body shape, and Vercel runtime logs.
7. Verify the active Production deployment and aliases in Vercel. Record the resulting deployment ID, commit SHA, timestamp, and incident reason.
8. Keep the failed release and its logs available for diagnosis. Fix forward on a new branch/PR; do not force-push or rewrite `main`.

## Expected behavior after rolling back this release

The previous release predates the shared Upstash rate-limit implementation. Its rate limiting is therefore expected to use the previous per-instance/local behavior, not the new shared Redis counter. This is a deliberate temporary trade-off during incident recovery.

- Do not delete or rotate the Vercel Marketplace KV/Upstash environment variables as part of rollback.
- Do not assume `X-RateLimit-Mode: shared` after rollback; the expected mode for the previous code is `local`.
- Re-deploy the fixed release only through the normal reviewed GitHub-to-Vercel flow.

## Rehearsal record (non-disruptive)

The following readiness checks were completed without changing Production traffic:

- Current release was observed as `READY` on Vercel.
- Previous Production deployment was observed as `READY`.
- Vercel marked the previous deployment as a rollback candidate.
- Current and previous deployments list the same production aliases.
- The Vercel project and exact rollback target deployment ID were identified.

**Not performed:** No live Production rollback, no alias reassignment, and no deliberate failure injection. These actions would affect real users and are not part of a safe read-only rehearsal.

## Post-incident follow-up

- Preserve runtime/build logs and identify root cause.
- Add a regression test for the failure.
- Open a focused fix PR and validate it in Preview.
- Obtain approval before merging and releasing.
- Confirm Production health and rate-limit mode after the fix.
