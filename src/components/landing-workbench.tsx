'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ReceiptSpecimen } from './receipt-specimen';

interface LandingWorkbenchProps {
  chainCount: number;
  tokenCount: number;
  currentHeight: number;
  noidUsdPrice: number;
}

type WorkbenchTab = 'deposit' | 'escrow' | 'verifier' | 'vault';

const TABS: Array<{ id: WorkbenchTab; label: string }> = [
  { id: 'deposit', label: '39-Chain Deposit' },
  { id: 'escrow', label: 'Z3 Pruv Escrow' },
  { id: 'verifier', label: 'Forever Receipt' },
  { id: 'vault', label: 'Parano1dX Vault' },
];

export function LandingWorkbench({
  chainCount,
  tokenCount,
  currentHeight,
  noidUsdPrice,
}: LandingWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('deposit');

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  }

  return (
    <div className="space-y-8">
      <div
        className="specimen-toggle"
        role="tablist"
        aria-label="Kassa1d protocol modules"
      >
        {TABS.map((tab, idx) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`wb-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`wb-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className="specimen-toggle-tab"
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: 39-Chain Deposit */}
      <section
        id="wb-panel-deposit"
        role="tabpanel"
        aria-labelledby="wb-tab-deposit"
        hidden={activeTab !== 'deposit'}
        className="grid grid-cols-1 gap-8 border-t border-[var(--color-rule)] pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div className="space-y-4">
          <h3>Route any major chain straight into NOID.</h3>
          <p className="text-[var(--color-ink-2)]">
            Buyers pay from Bitcoin, Ethereum, Solana, Base, Arbitrum, Zcash, TRON, TON, or
            Stellar without acquiring NOID first. Live quotes use lossless minor-unit math and
            fail-closed origin refund addresses.
          </p>
          <p className="pt-2">
            <Link href="/deposit" className="text-sm font-medium text-[var(--color-ink)]">
              Open 39-chain deposit desk
            </Link>
          </p>
        </div>

        <div className="specimen-well space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
            <span className="text-sm font-medium text-[var(--color-ink)]">
              Live 1Click intent routing
            </span>
            <span className="font-mono-fig text-xs text-[var(--color-accent)]">
              {chainCount} chains / {tokenCount} tokens
            </span>
          </div>

          <dl className="divide-y divide-[var(--color-rule)] text-sm">
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Origin rail</dt>
              <dd className="font-mono text-xs text-[var(--color-ink)]">
                Base USDC, Ethereum, Solana, Bitcoin, Zcash, and 34 more
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Destination</dt>
              <dd className="font-mono text-xs text-[var(--color-ink)]">
                Canonical Parano1d bech32m (o1…)
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Market feed</dt>
              <dd className="font-mono-fig text-xs text-[var(--color-ink)]">
                {noidUsdPrice > 0 ? `1 NOID = $${noidUsdPrice.toFixed(4)} USD` : 'Live SafeTrade rate'}
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Refund guard</dt>
              <dd className="font-mono text-xs text-[var(--color-accent)]">
                Origin-chain buyer address required; zero burn fallback
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Tab 2: Z3 Pruv Escrow */}
      <section
        id="wb-panel-escrow"
        role="tabpanel"
        aria-labelledby="wb-tab-escrow"
        hidden={activeTab !== 'escrow'}
        className="grid grid-cols-1 gap-8 border-t border-[var(--color-rule)] pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div className="space-y-4">
          <h3>Three commerce contracts proven across every 64-bit input.</h3>
          <p className="text-[var(--color-ink-2)]">
            Delivery escrow, capped prepaid passes, and staged milestone releases compile into
            Parano1d&apos;s bounded 16-instruction ABI 3 core and emit reproducible Z3 SMT-LIB2
            proofs.
          </p>
          <p className="pt-2">
            <Link href="/escrow" className="text-sm font-medium text-[var(--color-ink)]">
              Open Pruv contract studio
            </Link>
          </p>
        </div>

        <pre className="specimen-code">{`contract KassaBuyerEscrow {
  // 7 of 16 ABI 3 integer ops · Z3 4.12.5 QF_BV: sat + unsat
  authority claim:    merchant_o1;
  authority recovery: buyer_o1;
  deadline_height:    ${currentHeight > 0 ? currentHeight + 20_160 : 467_280};
  ensures state0_after <= max_releases;
  ensures payout <= max_payout_micronoid;
}`}</pre>
      </section>

      {/* Tab 3: Offline Receipt Verifier */}
      <section
        id="wb-panel-verifier"
        role="tabpanel"
        aria-labelledby="wb-tab-verifier"
        hidden={activeTab !== 'verifier'}
        className="grid grid-cols-1 gap-8 border-t border-[var(--color-rule)] pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div className="space-y-4">
          <h3>Verify 699-byte openings without an archive node.</h3>
          <p className="text-[var(--color-ink-2)]">
            Decode binary NOIDOBJ3 openings offline, test SHA-256 commerce receipts with strict
            integrity versus settlement checks, or cross-check any 64-character Mainnet hash live.
          </p>
          <p className="pt-2">
            <Link href="/verify" className="text-sm font-medium text-[var(--color-ink)]">
              Open offline verifier
            </Link>
          </p>
        </div>

        <ReceiptSpecimen currentHeight={currentHeight} noidUsdPrice={noidUsdPrice} />
      </section>

      {/* Tab 4: Parano1dX Vault */}
      <section
        id="wb-panel-vault"
        role="tabpanel"
        aria-labelledby="wb-tab-vault"
        hidden={activeTab !== 'vault'}
        className="grid grid-cols-1 gap-8 border-t border-[var(--color-rule)] pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div className="space-y-4">
          <h3>Post-quantum merchant treasuries on Base Sepolia.</h3>
          <p className="text-[var(--color-ink-2)]">
            Derive deterministic CREATE2 vaults from any Parano1d o1… authority through the live
            deployed Parano1dFactory and immutable 64-query FRI VVerifier with zero ECDSA admin
            keys.
          </p>
          <p className="pt-2">
            <Link href="/vault" className="text-sm font-medium text-[var(--color-ink)]">
              Inspect Base Sepolia vault
            </Link>
          </p>
        </div>

        <div className="specimen-well space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
            <span className="text-sm font-medium text-[var(--color-ink)]">
              Parano1dX Base Sepolia state
            </span>
            <span className="font-mono-fig text-xs text-[var(--color-accent)]">
              Chain ID 84532
            </span>
          </div>

          <dl className="divide-y divide-[var(--color-rule)] text-sm">
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Parano1dFactory</dt>
              <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Immutable VVerifier</dt>
              <dd className="font-mono text-xs text-[var(--color-ink)] break-all">
                0xF99629B775f873830906EB6D747D50A5979059f6
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Proof schedule</dt>
              <dd className="font-mono-fig text-xs text-[var(--color-ink)]">
                64 FRI queries across 7 stepwise transactions
              </dd>
            </div>
            <div className="audit-pair-row">
              <dt className="text-[var(--color-muted)]">Treasury extension</dt>
              <dd className="font-mono text-xs text-[var(--color-accent)]">
                Kassa1dTreasuryVault.sol (ETH + USDC)
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
