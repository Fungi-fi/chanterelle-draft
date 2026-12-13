# FungiFi 🍄

The web app for fungi-fi's vault on Cardano, built with Next.js 16 and the
[Evolution SDK](https://github.com/IntersectMBO/evolution-sdk). This repo is the one we deploy from. The
app is developed in fungi-fi's `frontend/`, next to the validators, their spec (`spec/vault.md`) and the
manager's tools. A user can:

- **deposit**: place an order that pays Ada into the vault, for shares;
- **withdraw**: place an order that hands shares back, for Ada;
- **cancel** either one, until it's filled.

The page doesn't fill orders. The vault's manager does, with `settle` (`just vault keeper` in fungi-fi).
**While nobody runs that, deposits and withdrawals wait**, though users can still cancel them. Shares are
minted and paid at the NAV of that `settle`, so the figures the page shows before then are estimates.

> **Not audited, and not ready for mainnet.** It runs on preprod.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000, switch your wallet to the **preprod** testnet, and get test ADA from the
[faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/). Before you push: `npm run typecheck`,
`npm run lint` and `npm run build`.

## Deploy it

It needs a Node.js host, not a static export: the server builds and submits the transactions. Every
variable is optional, and without any of them it runs on preprod through Koios.

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_CARDANO_NETWORK` | `preprod` | Only preprod has a vault |
| `BLOCKFROST_PROJECT_ID` | none | Server-only. If unset, the public Koios API is used. Blockfrost closes preprod on 2026-12-30: remove it by then |
| `KOIOS_TOKEN` / `KOIOS_URL` | none | Optional Koios overrides |
| `PORCINI_URL` | none | fungi-fi's Porcini, for the vault's live value. Without it, the page shows the value at the latest `settle` |

Don't set `INDEXER_URL`, `FUNGI_FI_DIR` or `DEV_MNEMONIC` on a deployment: they are for the local devnet.

### The vault's addresses

The app uses the vault in `src/lib/fungi/deployed/preprod.json`. That's the `onChain` part of fungi-fi's
`off-chain/minswap/deployed/preprod/vault.json`, and all of it is public. After a new `just vault setup` on
preprod, copy it again and deploy.

## How it works

```
Browser (CIP-30 wallet)                  Next.js route handlers (server)
───────────────────────                  ───────────────────────────────
GET /api/config ──────────────────────►  the network
wallet address + UTxOs ───────────────►  /api/wallet: balance, shares, the vault, my orders
                                         /api/tx/build: the unsigned order (or cancel)
CIP-30 signTx ◄───────────────────────   txCbor
signed tx ────────────────────────────►  /api/tx/submit → provider.submitTx
```

- `src/lib/fungi/vault.ts`: where the vault is, its datums, and the order datum.
- `src/lib/cardano/server.ts`: the wallet's context, the summary, and the three transactions.
- `src/lib/cardano/provider.ts`: Blockfrost or Koios (and fungi-fi's local devnet).
- `src/lib/cardano/browser.ts`, `src/components/wallet/WalletProvider.tsx`: wallets, and the page's state.

| Action | What it does |
| --- | --- |
| Deposit | Pays `amount + 3 ADA` to the order address, with an inline order datum: `[owner, payout, Deposit(amount), fee 1 ADA, min_out 1]` |
| Withdraw | Pays the shares and 3 ADA to the order address, with `Withdraw(shares)` |
| Cancel | Spends your orders with the `Cancel` redeemer, using the order script's reference UTxO, signed by your key |

Of the 3 ADA, the manager keeps 1 for filling the order, and 2 come back with the shares or the Ada.

### Copying changes from fungi-fi

These differ here on purpose, so that the app runs without a fungi-fi checkout next to it. Don't overwrite
them:

- `src/lib/fungi/vault.ts` and `deployed/`: the vault's addresses are part of the app.
- `src/lib/cardano/env.ts`, `provider.ts`: nothing outside the app is read unless `FUNGI_FI_DIR` is set.
- `src/lib/cardano/server.ts`, `src/components/vault/parts.tsx`: Porcini is only asked when `PORCINI_URL` is set.
- `src/components/Header.tsx`, `src/lib/vaults.ts`, `src/lib/cardano/types.ts`: wording.
- `package.json`: its name, and no fixed port, so that the host can choose one.
