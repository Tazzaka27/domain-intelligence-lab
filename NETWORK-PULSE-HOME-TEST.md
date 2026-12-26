# Network Pulse — Home Test Checklist

Purpose: run the first local browser/runtime check of Network Pulse on the planning branch. This is a local test only. Do not deploy or merge to production during this checklist.

## Before starting

- Use the existing DomainScope repository folder on the laptop.
- Open PowerShell in that repository folder.
- Do not continue if `git status --short` shows uncommitted changes you need to keep. Send the output for review first.

## 1. Switch to the correct branch

Run these commands one at a time:

```powershell
git status --short
git fetch origin
git switch planning/domainscope-web3-expansion
git pull --ff-only origin planning/domainscope-web3-expansion
git branch --show-current
```

The last command must print:

```
planning/domainscope-web3-expansion
```

Do not switch to `main`, merge, or deploy.

## 2. Install the exact locked dependencies

```powershell
npm ci
```

If it fails, stop and share the complete error. Do not delete the lockfile or run dependency upgrades.

## 3. Run the repository validation suite

```powershell
npm run check
```

Expected: syntax checks, smoke checks, Doma timeout, RDAP, TLS, DNS-name, and Network Pulse tests all pass. If any step fails, stop and share the first complete error plus the final summary.

## 4. Start the local Vercel development server

In the same repository folder:

```powershell
npx vercel dev
```

If Vercel asks to log in or link the project, use the existing DomainScope Vercel account/project only. Do not create a new project. If it asks to change project settings or link a different project, stop and ask before accepting.

Wait until the terminal shows the local development URL, normally `http://localhost:3000`.

## 5. Test the page and API

Open these URLs on the laptop:

- `http://localhost:3000/network-pulse.html`
- `http://localhost:3000/api/domain-ecosystem?mode=network-pulse`

Check the following:

- The page loads and shows Ethereum and Base cards.
- The API response reports the expected chain IDs: Ethereum `1`, Base `8453`.
- Each network either shows valid latest-block data or a clear unavailable/degraded state. One failed network must not hide the other.
- The checked time, block timestamp/age, and RPC latency are distinguishable.
- Refresh works and does not leave the button stuck on “Checking”.
- No browser console errors appear.
- Mobile layout remains readable when the browser is narrowed.

Important: current UI review found that the API returns a per-network RPC source URL, but the card does not yet display it. Record this as a known follow-up; do not treat source provenance as fully visible until it is fixed and retested.

## 6. Send back the test result

Share:
1. A screenshot of the Network Pulse page.
2. The API JSON response (or screenshot).
3. The output of `npm run check`.
4. Any browser console or terminal errors.

Stop the local server with `Ctrl+C` when finished.

## Safety boundary

- This checklist does not authorize a production deployment, merge, or changes to `main`.
- Do not run `vercel --prod`.
- Do not change Vercel environment variables, domains, or project settings during this test.
- A successful mocked test suite and local check do not establish public RPC uptime or production reliability.
