# FungiFi 🍄

The web app for fungi-fi's vaults on Cardano, built with Next.js 16 and the
[Evolution SDK](https://github.com/IntersectMBO/evolution-sdk). This repo is the one we deploy from. The
app is developed in fungi-fi's `frontend/`, next to the validators, their spec (`spec/vault.md`) and the
manager's tools.

There's a card for each of the three vaults, one per strategy: **Conservative**, **Balanced** and
**Aggressive**, with how each can lose Ada. Their shares are separate: those of one vault are worth nothing
to another. On preprod, Conservative and Balanced are open; Aggressive isn't deployed yet, so its card says
"Coming soon" in place of the form. In each open vault, a user can:

- **deposit**: place an order that pays Ada into the vault, for shares;
- **withdraw**: place an order that hands shares back, for Ada;
- **cancel** either one, until it's filled.

The page doesn't fill orders. Each vault's manager does, with `settle` (`just vault keeper` in fungi-fi).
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
| `NEXT_PUBLIC_CARDANO_NETWORK` | `preprod` | Only preprod has vaults |
| `BLOCKFROST_PROJECT_ID` | none | Server-only. If unset, the public Koios API is used. Blockfrost closes preprod on 2026-12-30: remove it by then |
| `KOIOS_TOKEN` / `KOIOS_URL` | none | Optional Koios overrides |
| `PORCINI_URL` | none | fungi-fi's Porcini, for each vault's live value. Without it, the page shows the value at the latest `settle` |

Don't set `INDEXER_URL`, `FUNGI_FI_DIR` or `DEV_MNEMONIC` on a deployment: they are for the local devnet.

### The vaults' addresses

The app uses the vaults in `src/lib/fungi/deployed/<network>/`, one file each, with the names of fungi-fi's
records in `off-chain/minswap/deployed/<network>/`. Each holds only the `onChain` part of that record, and
all of it is public:

| Vault | File |
| --- | --- |
| Balanced | `deployed/preprod/vault.json` |
| Conservative | `deployed/preprod/vault-conservative.json` |
| Aggressive | not deployed: its card says "Coming soon" |

After a new `just vault setup` on preprod, copy its `onChain` here, import the file in `DEPLOYED` in
`src/lib/fungi/vault.ts` if it's a new one, and deploy.

## How it works

```
Browser (CIP-30 wallet)                  Next.js route handlers (server)
───────────────────────                  ───────────────────────────────
GET /api/config ──────────────────────►  the network, and which vaults are deployed on it
wallet address + UTxOs ───────────────►  /api/wallet: balance, and for each vault: its value, my shares, my orders
                                         /api/tx/build: the unsigned order (or cancel), for one vault
CIP-30 signTx ◄───────────────────────   txCbor
signed tx ────────────────────────────►  /api/tx/submit → provider.submitTx
```

- `src/lib/vaults.ts`: the three vaults the page shows, their names and how each can lose Ada.
- `src/lib/fungi/vault.ts`: where each vault is, its datums, and the order datum.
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

- `src/lib/fungi/vault.ts` and `deployed/`: the vaults' addresses are part of the app (`DEPLOYED`,
  `hasVaultRecord`).
- `src/app/api/config/route.ts`: a vault is deployed if the app has its record, not if a file is on disk.
- `src/lib/cardano/env.ts`, `provider.ts`: nothing outside the app is read unless `FUNGI_FI_DIR` is set.
- `src/lib/cardano/server.ts`: Porcini is only asked when `PORCINI_URL` is set.
- `src/components/Header.tsx`: wording.
- `package.json`: its name, and no fixed port, so that the host can choose one.

Everything else in `src/` is the same as fungi-fi's `frontend/src/`, and can be copied over as it is.
