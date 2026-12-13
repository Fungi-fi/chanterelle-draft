import "server-only";

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { NetworkName } from "./network";

/**
 * Where the chain is, from this app's environment.
 *
 * For local work, FUNGI_FI_DIR can point at a fungi-fi checkout. Its `.env` then fills in
 * what the environment doesn't set, and is re-read on every call, because the devnet's
 * `just dev` rewrites it. A deployment leaves it unset, and reads nothing outside the app.
 *
 *   INDEXER_URL set     → the local devnet (Yaci DevKit), via its Blockfrost-compatible API
 *   INDEXER_URL blank   → a public network: CARDANO_NETWORK (preprod by default), through
 *                         Blockfrost (BLOCKFROST_PROJECT_ID) or else the public Koios API
 */
export interface Connection {
  network: NetworkName;
  /** The fungi-fi checkout, where `.env` and `off-chain/` are, if FUNGI_FI_DIR names one. */
  projectDir?: string;
  yaci?: { indexerUrl: string; adminUrl: string };
}

/** The fungi-fi checkout that FUNGI_FI_DIR names, if it's set. */
export const projectDir = () =>
  process.env.FUNGI_FI_DIR ? resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.FUNGI_FI_DIR) : undefined;

/** KEY=VALUE lines; comments, blank lines and surrounding quotes are handled, nothing else. */
function parseDotenv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let value = m[2]!;
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    out[m[1]!] = value;
  }
  return out;
}

/** A variable from the real environment, else from the `.env` in FUNGI_FI_DIR. */
export function sharedEnv(): (key: string) => string {
  const dir = projectDir();
  const path = dir && resolve(/*turbopackIgnore: true*/ dir, ".env");
  const file = path && existsSync(path) ? parseDotenv(readFileSync(path, "utf-8")) : {};
  return (key) => (process.env[key] ?? file[key] ?? "").trim();
}

const PUBLIC: readonly NetworkName[] = ["preprod", "preview", "mainnet"];

export function connection(): Connection {
  const env = sharedEnv();
  const indexerUrl = env("INDEXER_URL");
  if (indexerUrl) {
    return {
      network: "devnet",
      projectDir: projectDir(),
      yaci: {
        // The Blockfrost provider joins paths as `${baseUrl}/…`: a trailing slash would 404.
        indexerUrl: indexerUrl.replace(/\/+$/, ""),
        adminUrl: (env("YACI_ADMIN_URL") || "http://localhost:10000").replace(/\/+$/, ""),
      },
    };
  }
  // NEXT_PUBLIC_CARDANO_NETWORK is this app's variable; CARDANO_NETWORK is fungi-fi's.
  const wanted = (env("NEXT_PUBLIC_CARDANO_NETWORK") || env("CARDANO_NETWORK") || "preprod").toLowerCase();
  const network = (PUBLIC as readonly string[]).includes(wanted) ? (wanted as NetworkName) : "preprod";
  return { network, projectDir: projectDir() };
}
