import fs from 'node:fs';
import path from 'node:path';
import type { SealedMasterSecret } from './privy-auth';
import type { PortableCommerceReceipt } from './receipt-verifier';
import type { PruvTemplateId } from './pruv-contracts';

export interface KitUserAccount {
  userId: string;
  email?: string;
  walletAddress: string;
  walletSource: 'auto-created' | 'imported';
  sealedMasterSecret: SealedMasterSecret;
  createdAt: string;
  updatedAt: string;
}

export interface KitProduct {
  id: string;
  name: string;
  price: number;
  asset: string;
  description: string;
  escrowTemplate?: PruvTemplateId;
  imageUrl?: string;
}

export interface KitShop {
  slug: string;
  name: string;
  category: string;
  city: string;
  payoutAddress: string;
  ownerUserId?: string;
  verified: boolean;
  escrowEnabled: boolean;
  defaultEscrowTemplate: PruvTemplateId;
  products: KitProduct[];
  createdAt: string;
}

export interface KitOrder {
  id: string;
  shopSlug: string;
  item: string;
  amount: number;
  asset: string;
  txHash: string;
  payer?: string;
  paymentRail: string;
  verifiedOnChain: boolean;
  receipt?: PortableCommerceReceipt;
  createdAt: string;
}

export interface TrackedPruvInstance {
  id: string;
  templateId: PruvTemplateId;
  contractName: string;
  openingHex?: string;
  slotIndex?: number;
  creationId?: string;
  buyerAddress: string;
  merchantAddress: string;
  expiryHeight: number;
  artifactDigest: string;
  verificationMode: 'live-pruv-z3' | 'live-z3-solver' | 'verified-artifact' | 'custom-params-require-pruv';
  createdAt: string;
}

export type SettlementStage =
  | 'WAITING_FOR_DEPOSIT'
  | 'SWAP_PROCESSING'
  | 'WAITING_SAFETRADE_CREDIT'
  | 'BUYING_NOID'
  | 'WITHDRAWING_NOID'
  | 'FORWARDING_NOID'
  | 'COMPLETED'
  | 'HOLD_NEED_WHITELIST'
  | 'FAILED';

export interface SettlementJob {
  id: string;
  depositAddress: string;
  originChain: string;
  originChainLabel: string;
  originSymbol: string;
  amountInFormatted: string;
  expectedUsdtOut: number;
  expectedNoidOut: number;
  destinationParano1dAddress: string;
  safeTradeUsdtRecipient: string;
  directSafeTradeUsdt?: boolean;
  stage: SettlementStage;
  oneClickStatus?: string;
  oneClickDestTxHash?: string;
  safeTradeDepositTid?: string;
  safeTradeUsdtCredited?: number;
  safeTradeOrderId?: string;
  noidBought?: number;
  safeTradeWithdrawId?: string;
  safeTradeWithdrawTarget?: string;
  safeTradeWithdrawTxHash?: string;
  forwardTxHash?: string;
  forwardedNoid?: number;
  parano1dTxHash?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KitDb {
  users: Record<string, KitUserAccount>;
  shops: KitShop[];
  orders: KitOrder[];
  pruvInstances: TrackedPruvInstance[];
  settlementJobs: SettlementJob[];
}

const DATA_DIR =
  process.env.KASSA1D_DATA_DIR?.trim() ||
  process.env.COMMERCE_DATA_DIR?.trim() ||
  path.join(process.cwd(), '.kassa1d-data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const SEED_MERCHANT_KOLA = 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj';
const SEED_MERCHANT_NODE = 'o1sk6hjgwlwpmcakadasu5g7dwqcmdzvk74h687dc26ec6zd204teswyr5zm';

const SEED_DB: KitDb = {
  users: {},
  shops: [
    {
      slug: 'kola-studio',
      name: 'Kola Studio Goods',
      category: 'Design & Merch',
      city: 'Jos',
      payoutAddress: SEED_MERCHANT_KOLA,
      verified: true,
      escrowEnabled: true,
      defaultEscrowTemplate: 'kassa_escrow',
      createdAt: '2027-01-01T00:00:00.000Z',
      products: [
        {
          id: 'prod-1',
          name: 'Studio Ceramic Pour-Over',
          price: 48,
          asset: 'NOID',
          escrowTemplate: 'kassa_escrow',
          imageUrl: '/images/shop/ceramic-pour-over.jpg',
          description:
            'Hand-glazed matte ceramic dripper with glass carafe, buyer delivery protection, and a verifiable receipt.',
        },
        {
          id: 'prod-2',
          name: 'Heavyweight Archival Tote',
          price: 24,
          asset: 'NOID',
          escrowTemplate: 'kassa_escrow',
          imageUrl: '/images/shop/archival-tote.jpg',
          description:
            '16oz raw organic cotton everyday carryall with reinforced handles and instant proof of purchase.',
        },
        {
          id: 'prod-3',
          name: '10-Visit Coffee Club Pass',
          price: 50,
          asset: 'NOID',
          escrowTemplate: 'kassa_pass',
          imageUrl: '/images/shop/coffee-club-pass.jpg',
          description:
            'Ten prepaid specialty coffee visits capped at 5 NOID each, with automatic refund of any unspent balance.',
        },
      ],
    },
    {
      slug: 'noid-hardware-lab',
      name: 'Noid Hardware Lab',
      category: 'Node & Security Gear',
      city: 'Global Shipping',
      payoutAddress: SEED_MERCHANT_NODE,
      verified: true,
      escrowEnabled: true,
      defaultEscrowTemplate: 'kassa_milestone',
      createdAt: '2027-01-01T00:00:00.000Z',
      products: [
        {
          id: 'hw-1',
          name: 'Stainless Seed Backup Plate',
          price: 85,
          asset: 'NOID',
          escrowTemplate: 'kassa_escrow',
          description:
            'Laser-etched 64-char hex Parano1d master secret archive plate with tamper-evident sleeve.',
        },
        {
          id: 'hw-2',
          name: 'Custom Node Deployment Retainer',
          price: 150,
          asset: 'NOID',
          escrowTemplate: 'kassa_milestone',
          description:
            'Staged 3-milestone ABI 3 escrow for dedicated Parano1d full node & prover setup.',
        },
      ],
    },
  ],
  orders: [],
  pruvInstances: [],
  settlementJobs: [],
};

function ensureDbFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(SEED_DB, null, 2), 'utf8');
  }
}

function hydrateSeedMedia(shops: KitShop[]): KitShop[] {
  const seedMap = new Map(SEED_DB.shops.map((s) => [s.slug, s]));
  return shops.map((shop) => {
    const seed = seedMap.get(shop.slug);
    if (!seed) return shop;
    const seedProducts = new Map(seed.products.map((p) => [p.id, p]));
    return {
      ...shop,
      products: shop.products.map((prod) => {
        const sp = seedProducts.get(prod.id);
        if (!sp) return prod;
        return {
          ...prod,
          imageUrl: prod.imageUrl || sp.imageUrl,
          description:
            prod.description.includes('O(1)') || prod.description.includes('survives chain pruning')
              ? sp.description
              : prod.description,
        };
      }),
    };
  });
}

export function readKitDb(): KitDb {
  ensureDbFile();
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<KitDb>;
    const rawShops =
      Array.isArray(parsed.shops) && parsed.shops.length > 0 ? parsed.shops : SEED_DB.shops;
    return {
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      shops: hydrateSeedMedia(rawShops),
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      pruvInstances: Array.isArray(parsed.pruvInstances) ? parsed.pruvInstances : [],
      settlementJobs: Array.isArray(parsed.settlementJobs) ? parsed.settlementJobs : [],
    };
  } catch {
    return structuredClone(SEED_DB);
  }
}

let writeQueue: Promise<unknown> = Promise.resolve();

const MAX_SHOPS = 200;
const MAX_ORDERS = 500;
const MAX_PRUV_INSTANCES = 200;
const MAX_SETTLEMENT_JOBS = 200;

/**
 * Serialized atomic JSON store for single-replica persistent volume deployments (e.g. Railway Volume).
 * Swap for PostgreSQL when scaling horizontally across multiple stateless containers.
 */
export function mutateKitDb<T>(fn: (db: KitDb) => T): Promise<T> {
  const next = writeQueue.then(() => {
    const db = readKitDb();
    const result = fn(db);
    if (db.shops.length > MAX_SHOPS) db.shops = db.shops.slice(0, MAX_SHOPS);
    if (db.orders.length > MAX_ORDERS) db.orders = db.orders.slice(0, MAX_ORDERS);
    if (db.pruvInstances.length > MAX_PRUV_INSTANCES) {
      db.pruvInstances = db.pruvInstances.slice(0, MAX_PRUV_INSTANCES);
    }
    if (db.settlementJobs.length > MAX_SETTLEMENT_JOBS) {
      db.settlementJobs = db.settlementJobs.slice(0, MAX_SETTLEMENT_JOBS);
    }
    const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
    return result;
  });
  writeQueue = next.catch(() => {});
  return next;
}
