'use client';

import Link from 'next/link';
import { useState } from 'react';

interface LandingWorkbenchProps {
  chainCount: number;
  tokenCount: number;
  currentHeight: number;
  noidUsdPrice: number;
}

type TourId = 'deposit' | 'escrow' | 'verifier' | 'vault';

const TOUR_STEPS: Array<{ id: TourId; title: string; summary: string }> = [
  {
    id: 'deposit',
    title: '39-chain deposit',
    summary:
      'Live Ed25519-signed 1Click routes convert Bitcoin, Ethereum, Solana, Base, and 35 other chains into NOID.',
  },
  {
    id: 'escrow',
    title: 'Z3 Pruv escrow',
    summary:
      'Delivery escrow, prepaid passes, and staged milestones compile inside 16 ABI 3 ops with Z3 sat and unsat proofs.',
  },
  {
    id: 'verifier',
    title: 'Forever receipts',
    summary:
      'Decode canonical 699-byte NOIDOBJ3 openings and SHA-256 commerce receipts offline after block bodies prune.',
  },
  {
    id: 'vault',
    title: 'Post-quantum vault',
    summary:
      'Derive deterministic Base Sepolia CREATE2 merchant treasuries from any o1… authority with zero ECDSA admin keys.',
  },
];

export function LandingWorkbench({
  chainCount,
  tokenCount,
  currentHeight,
  noidUsdPrice,
}: LandingWorkbenchProps) {
  const [active, setActive] = useState<TourId>('deposit');

  return (
    <div className="dusk-tour-grid">
      {/* Left: Dusk Ruled List with Periwinkle Indicator Dot */}
      <div role="tablist" aria-label="Kassa1d protocol tour">
        {TOUR_STEPS.map((step) => {
          const isSelected = active === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              id={`tour-tab-${step.id}`}
              aria-selected={isSelected}
              aria-controls={`tour-panel-${step.id}`}
              onClick={() => setActive(step.id)}
              className="dusk-tour-item"
            >
              <div className="flex items-center gap-3">
                <span
                  className="dusk-dot"
                  style={{ opacity: isSelected ? 1 : 0.2 }}
                  aria-hidden="true"
                />
                <span className="text-lg font-medium">{step.title}</span>
              </div>
              {isSelected ? (
                <p className="mt-2.5 pl-5 text-sm leading-relaxed text-[var(--color-muted)]">
                  {step.summary}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Right: Single Smoked-Glass Pane that cross-fades cleanly */}
      <div className="dusk-glass min-w-0">
        {active === 'deposit' ? (
          <div
            key="deposit"
            id="tour-panel-deposit"
            role="tabpanel"
            aria-labelledby="tour-tab-deposit"
            className="dusk-pane-fade space-y-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
              <p className="text-base font-medium text-[var(--color-ink)]">
                Live 1Click mainnet routing
              </p>
              <span className="dusk-pill-signal">
                {chainCount} chains · {tokenCount} tokens
              </span>
            </div>

            <dl className="divide-y divide-[color-mix(in_oklab,var(--color-light)_8%,transparent)] text-sm">
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Origin chains</dt>
                <dd className="text-[var(--color-ink)]">
                  Bitcoin, Ethereum, Solana, Base, Arbitrum, Zcash, TRON, TON, and 31 more
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Quote proof</dt>
                <dd className="text-[var(--color-accent-hi)]">
                  Ed25519-signed live 1Click solver quote
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Live NOID rate</dt>
                <dd className="font-mono-fig text-[var(--color-ink)]">
                  {noidUsdPrice > 0 ? `1 NOID = $${noidUsdPrice.toFixed(4)} USD` : 'Live SafeTrade feed'}
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Refund protection</dt>
                <dd className="text-[var(--color-accent-2)]">
                  Fail-closed buyer origin address required
                </dd>
              </div>
            </dl>

            <div className="pt-2">
              <Link href="/deposit" className="btn btn--secondary">
                Open 39-chain deposit desk
              </Link>
            </div>
          </div>
        ) : null}

        {active === 'escrow' ? (
          <div
            key="escrow"
            id="tour-panel-escrow"
            role="tabpanel"
            aria-labelledby="tour-tab-escrow"
            className="dusk-pane-fade space-y-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
              <p className="text-base font-medium text-[var(--color-ink)]">
                KassaBuyerEscrow (ABI 3)
              </p>
              <span className="dusk-pill-signal">Z3 sat + unsat</span>
            </div>

            <pre className="dusk-code">{`contract KassaBuyerEscrow {
  // 7 of 16 ABI 3 integer ops · Z3 4.12.5 QF_BV verified
  authority claim:    merchant_o1;
  authority recovery: buyer_o1;
  deadline_height:    ${currentHeight > 0 ? currentHeight + 20_160 : 467_280};
  ensures state0_after <= max_releases;
  ensures payout <= max_payout_micronoid;
}`}</pre>

            <div className="pt-1">
              <Link href="/escrow" className="btn btn--secondary">
                Open Pruv contract studio
              </Link>
            </div>
          </div>
        ) : null}

        {active === 'verifier' ? (
          <div
            key="verifier"
            id="tour-panel-verifier"
            role="tabpanel"
            aria-labelledby="tour-tab-verifier"
            className="dusk-pane-fade space-y-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
              <p className="text-base font-medium text-[var(--color-ink)]">
                Canonical 699-byte NOIDOBJ3 decoder
              </p>
              <span className="dusk-pill-signal">O(1) offline</span>
            </div>

            <dl className="divide-y divide-[color-mix(in_oklab,var(--color-light)_8%,transparent)] text-sm">
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Binary header</dt>
                <dd className="font-mono text-xs text-[var(--color-ink)]">
                  Magic NOIDOBJ3 · ABI v3 · 4 x 32-byte authorities
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Receipt check</dt>
                <dd className="text-[var(--color-ink)]">
                  Separates SHA-256 integrity from Mainnet settlement confirmation
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Upload limit</dt>
                <dd className="font-mono-fig text-xs text-[var(--color-accent-hi)]">
                  Up to 4 MB full proof bundle
                </dd>
              </div>
            </dl>

            <div className="pt-1">
              <Link href="/verify" className="btn btn--secondary">
                Open offline verifier
              </Link>
            </div>
          </div>
        ) : null}

        {active === 'vault' ? (
          <div
            key="vault"
            id="tour-panel-vault"
            role="tabpanel"
            aria-labelledby="tour-tab-vault"
            className="dusk-pane-fade space-y-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color-mix(in_oklab,var(--color-light)_9%,transparent)] pb-4">
              <p className="text-base font-medium text-[var(--color-ink)]">
                Parano1dX Base Sepolia Vault
              </p>
              <span className="dusk-pill-signal">Chain ID 84532</span>
            </div>

            <dl className="divide-y divide-[color-mix(in_oklab,var(--color-light)_8%,transparent)] text-sm">
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Parano1dFactory</dt>
                <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                  0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Immutable VVerifier</dt>
                <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                  0xF99629B775f873830906EB6D747D50A5979059f6 (17,713 B)
                </dd>
              </div>
              <div className="audit-pair-row">
                <dt className="text-[var(--color-muted)]">Treasury extension</dt>
                <dd className="font-mono text-xs text-[var(--color-accent-hi)]">
                  Kassa1dTreasuryVault.sol (ETH + ERC-20 USDC)
                </dd>
              </div>
            </dl>

            <div className="pt-1">
              <Link href="/vault" className="btn btn--secondary">
                Inspect Base Sepolia vault
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
