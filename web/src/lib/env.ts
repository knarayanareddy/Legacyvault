export const WEB = {
  apiBase: process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8788",
  solanaRpc: process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com",
  domain: process.env.NEXT_PUBLIC_DOMAIN ?? "localhost:3000"
};
