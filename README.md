# LegacyVault

Policy-bound Solana "dead-man switch" vault. Owners check in on schedule; if they
go silent, approved guardians can start a timelocked unlock and distribute assets
to beneficiaries. The repository contains the Anchor program plus an off-chain
TypeScript stack for indexing, transaction building, notifications and a Next.js
dashboard.

> **Status:** the API, indexer and notifier run through `ts-node`; the web app
> builds with Next.js. Anchor integration tests require a local Solana validator
> and a deployed program ID (the checked-in `Anchor.toml` and program ID are
> placeholders). The duplicate `Legacyvaultdashboardbuild/` directory is an older
> static prototype and is not part of the pnpm workspace.

## Architecture

| Path | Role |
|---|---|
| `programs/legacyvault/` | Anchor program (vault state, guardians, unlock timelock, distributions). |
| `sdk/` | TypeScript SDK: PDAs, transaction builders, IDL types (`pnpm --filter @legacyvault/sdk build`). |
| `api/` | Express API for SIWS auth and building unsigned Solana transactions. Never signs for users. |
| `indexer/` | Event indexer: WebSocket logs, optional Helius webhook, derived state in Postgres. |
| `notifier/` | BullMQ workers and SMTP/Twilio notifications. |
| `web/` | Next.js dashboard using Solana wallet adapters. |
| `db/` | Prisma schema/client shared by services. |
| `idl/legacyvault.json` | Program IDL used by API and indexer. |

## Quick start

Requirements: Node.js 22.12+, pnpm 9.0.0, Docker (optional, for Postgres/Redis).

```bash
cp .env.example .env
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build          # builds SDK and Next.js web app
pnpm run typecheck
pnpm test
```

Run services directly with `pnpm dev:api`, `pnpm dev:indexer`, `pnpm dev:notifier`
or `pnpm dev:web`. To run the full stack with containers:

```bash
docker compose up --build
```

API listens on `127.0.0.1:8788` by default (`API_HOST`); indexer on `8787`,
notifier on `8789`, web on `3000`.

## Configuration

Copy `.env.example` and fill in real values. Do not commit `.env`.

- `SOLANA_CLUSTER=devnet` and `SOLANA_RPC_URL=https://api.devnet.solana.com` are
  the defaults for development. `API` accepts `SOLANA_RPC_URLS` (comma-separated
  failover list); when omitted it uses `SOLANA_RPC_URL`.
- `API_JWT_SECRET` must be a strong non-placeholder value (32+ characters) in
  production; startup fails otherwise.
- `HELIUS_WEBHOOK_AUTH` is required when `INDEXER_ENABLE_HELIUS_WEBHOOK=true` and
  must be a strong non-placeholder secret (24+ characters). The webhook route
  fails closed when it is missing.
- `API_DOMAIN` and `API_ORIGIN` must match the dashboard's `NEXT_PUBLIC_DOMAIN`
  because the SIWS message is signed over their exact values.
- Dashboard values use `NEXT_PUBLIC_API_BASE`, `NEXT_PUBLIC_SOLANA_RPC_URL` and
  `NEXT_PUBLIC_DOMAIN`; development defaults point at localhost/devnet.

## Security model

- **Auth:** SIWS nonces are random, bound to one wallet, expire after 5 minutes
  and are single-use. The server rebuilds the canonical message and checks it
  before consuming a nonce. The API returns only unsigned transactions.
- **Webhook ingest:** Helius webhook authorization uses constant-time comparison
  on hashed secrets and validated, size-limited payloads. When disabled the route
  is not mounted.
- **Secrets:** keep keys and tokens in `.env` only. Never put private keys in
  `web`, `api`, `indexer`, the database or logs.
- **Database:** use a least-privilege Postgres role in production and do not
  expose Postgres/Redis ports publicly.

## Follow-ups

- Replace placeholder program IDs with the deployed devnet/program address and
  generate the IDL with `anchor build`.
- Add Anchor integration tests (`anchor test`) and end-to-end tests against a
  local validator.
- Consider retiring the duplicate `Legacyvaultdashboardbuild/` prototype.
