# Kassa1d

[![Kassa1d CI & Z3 Formal Verification](https://github.com/dimka90/kassa1d/actions/workflows/ci.yml/badge.svg)](https://github.com/dimka90/kassa1d/actions/workflows/ci.yml)

**Commerce that proves itself.**

Deposit assets from Bitcoin, Ethereum, Solana, Base, and 35 other chains into NOID on Parano1d. Launch online storefronts with Z3-verified Pruv ABI 3 escrow, dual-mode Counter QR Tills, offline O(1) forever receipts, and a live Parano1dX Base Sepolia post-quantum vault.

Built for the **Parano1d BEYONDQUANTUM Hackathon** (Finance & Payments track).

## What Kassa1d Ships

1. **39-Chain to NOID Deposit & Checkout (`/deposit`, `/store/[slug]`):**
   Live 1Click NEAR Intents token discovery (39 chains, 235 assets) paired with live SafeTrade / NoidExplorer NOID market rates and fail-closed origin refund address validation.
2. **Three Real Z3-Verified Pruv ABI 3 Commerce Contracts (`/escrow`, `contracts/pruv/`):**
   - `KassaBuyerEscrow` (`kassa_escrow.pruv`): 7/16 instructions, 3 Z3-verified postconditions (`sat` + `unsat`). Buyer-released delivery escrow with automatic block-height refund.
   - `KassaPrepaidPass` (`kassa_pass.pruv`): 6/16 instructions, 2 Z3-verified postconditions (`sat` + `unsat`). Metered prepaid merchant tab with per-visit cap, max visit cap, and automatic buyer recovery after expiry.
   - `KassaMilestoneEscrow` (`kassa_milestone.pruv`): 4/16 instructions, 2 Z3-verified postconditions (`sat` + `unsat`). Fixed milestone tranche releases separated by mandatory block cooldowns.
3. **Offline O(1) Forever Receipt Verifier (`/verify`):**
   Accepts files up to 4 MB (covering full 1,110,624-byte ABI 3 contract receipts), decodes canonical 699-byte `NOIDOBJ3` openings offline, checks SHA-256 sealed Kassa1d portable commerce receipts for tamper resistance, and cross-checks 64-character Mainnet txids against NoidExplorer or a local `parano1d` node.
4. **Dual-Mode Counter QR Tills (`/till/[slug]`):**
   Tab 1 renders strictly raw canonical bech32m `o1...` addresses (required by the official Paramo1d Android wallet scanner). Tab 2 renders a web checkout QR for buyers paying from any of 39 chains.
5. **Parano1dX Base Sepolia Post-Quantum Vault (`/vault`, `contracts/parano1dx/`):**
   Queries the live deployed `Parano1dFactory` (`0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550`) and immutable `VVerifier` (`0xF99629B775f873830906EB6D747D50A5979059f6`) on Base Sepolia to derive deterministic `CREATE2` post-quantum treasury vaults from any `o1...` Parano1d authority, alongside `Kassa1dTreasuryVault.sol` extending FRI authorization to Base USDC (ERC-20).
6. **Local Browser Vault & Live UTXO Ledger (`/dashboard`):**
   Encrypts 32-byte Parano1d master secrets locally using WebCrypto `PBKDF2-SHA256` (600,000 iterations) + `AES-256-GCM` (`parano1d-web3/master-secret-v1`), and inspects live Mainnet UTXO slots with lossless 64-bit `creation_id` tracking.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Verify TypeScript and Production Build

```bash
npm run typecheck
npm run build
```

### Reproduce the Pruv ABI 3 + Z3 Formal Proofs Locally

Install Z3 (`sudo apt install z3`) and build `pruv` from `ignotusnemo/parano1d` (`v2.1.0`):

```bash
cargo build --release --locked -p noid_pruv
pruv check contracts/pruv/kassa_escrow.pruv --params contracts/pruv/kassa_escrow.params.json
pruv verify contracts/pruv/kassa_escrow.pruv --params contracts/pruv/kassa_escrow.params.json
z3 contracts/pruv/proofs/kassa_escrow.smt2
# Expected output:
# sat
# unsat
```

Repeat for `kassa_pass` and `kassa_milestone`.

## Architecture Overview

- `contracts/pruv/`: `.pruv` source contracts, compiled ABI 3 JSON definitions (`compiled/`), and reproducible `QF_BV` SMT-LIB2 proofs (`proofs/`).
- `contracts/parano1dx/`: `Kassa1dTreasuryVault.sol` extending `Parano1dVault.sol` to ERC-20 USDC authorization against the live Base Sepolia `VVerifier`.
- `src/lib/parano1d-bech32.ts`: Exact canonical Parano1d `o1...` Bech32m codec matching `noid_poseidon2b/src/primitives.rs`.
- `src/lib/parano1d-client.ts`: Live NoidExplorer REST + optional local `parano1d` JSON-RPC client preserving 64-bit `creation_id` integers.
- `src/lib/pruv-contracts.ts`: Live `pruv` + Z3 compiler runner with bundled Z3-verified artifact fallback for stateless hosts.
- `src/lib/receipt-verifier.ts`: Offline `NOIDOBJ3` 699-byte binary decoder, SHA-256 portable receipt verifier, and Mainnet txid checker.
- `src/lib/multichain-39.ts`: Live 39-chain / 235-token 1Click NEAR Intents quote and status client.
- `src/lib/parano1dx-vault.ts`: Live Base Sepolia JSON-RPC `eth_call` client for `Parano1dFactory` and `VVerifier`.

## License

MIT
