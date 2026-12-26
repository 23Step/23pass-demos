export interface StoreProduct {
  sku: string;
  name: string;
  category: string;
  priceAud: number;
  memberPriceAud: number;
  weightKg: number;
  stockCount: number;
  originTag: string;
  summary: string;
}

export interface LimitedDropItem {
  id: string;
  sku: string;
  name: string;
  batchLabel: string;
  priceAud: number;
  totalUnits: number;
  remainingUnits: number;
  releaseWindow: string;
  antiScalperPolicy: string;
  summary: string;
}

export interface StoreOrderRecord {
  orderId: string;
  createdAt: string;
  itemsSummary: string;
  totalAud: number;
  shippingRegion: string;
  status: 'Confirmed' | 'Pending Dispatch' | 'Refunded';
  verifiedTier: string;
  verifiedBy: string;
  cfColo: string;
}

export interface SyntheticCustomerRecord {
  customerId: string;
  name: string;
  state: string;
  tier: string;
  ordersCount: number;
  lifetimeSpendAud: number;
}

export const CATALOG_PRODUCTS: readonly StoreProduct[] = [
  {
    sku: 'OSC-SWAG-1100',
    name: 'Kimberley Heavy Canvas Swag 1100',
    category: 'Shelter',
    priceAud: 549,
    memberPriceAud: 479,
    weightKg: 9.4,
    stockCount: 38,
    originTag: 'Sewn in Adelaide, SA',
    summary:
      '420gsm tear-stop Australian cotton duck canvas, high-density 70mm mattress, sandfly-proof mesh.',
  },
  {
    sku: 'OSC-MRN-320',
    name: 'Snowy Mountains 320gsm Merino Fleece',
    category: 'Apparel',
    priceAud: 229,
    memberPriceAud: 195,
    weightKg: 0.58,
    stockCount: 64,
    originTag: 'Gippsland Wool, VIC',
    summary:
      '18.5-micron Australian merino mid-layer engineered for high-country alpine nights and multi-day treks.',
  },
  {
    sku: 'OSC-UHF-5W2',
    name: 'Pilbara 5W Waterproof UHF Twin-Pack',
    category: 'Comms',
    priceAud: 369,
    memberPriceAud: 319,
    weightKg: 0.92,
    stockCount: 21,
    originTag: 'AU 80-Channel CB',
    summary:
      'IP67 sealed 5-watt UHF CB handheld radios pre-programmed with Australian emergency repeater channels 5 & 35.',
  },
  {
    sku: 'OSC-FLSK-2L',
    name: 'Nullarbor Vacuum Insulated 2L Jug',
    category: 'Hydration',
    priceAud: 89,
    memberPriceAud: 74,
    weightKg: 0.85,
    stockCount: 112,
    originTag: 'Red Centre Tested',
    summary:
      'Double-wall 18/8 stainless steel keeps water icy for 48 hours in 45°C outback cabin heat.',
  },
  {
    sku: 'OSC-HAT-FLN',
    name: 'Flinders Oilskin Waxed Bush Hat',
    category: 'Headwear',
    priceAud: 119,
    memberPriceAud: 99,
    weightKg: 0.24,
    stockCount: 47,
    originTag: 'UPF 50+ Rated',
    summary:
      'Crushable waxed cotton brim with breathable eyelet crown and kangaroo-leather chin cord.',
  },
  {
    sku: 'OSC-MED-EXP',
    name: 'Tasman Remote Expedition First-Aid Kit',
    category: 'Safety',
    priceAud: 159,
    memberPriceAud: 135,
    weightKg: 1.15,
    stockCount: 29,
    originTag: 'TGA Listed Components',
    summary:
      'Pressure-immobilisation snakebite bandages, thermal blanket, trauma shears, and waterproof dry-bag.',
  },
];

export const LIMITED_DROPS: readonly LimitedDropItem[] = [
  {
    id: 'drop-uluru-swag',
    sku: 'DROP-ULR-04',
    name: 'Uluru Titanium Bilby Swag — Red Ochre Edition',
    batchLabel: 'Batch #04 · 50 Numbered Units',
    priceAud: 790,
    totalUnits: 50,
    remainingUnits: 14,
    releaseWindow: 'Live AU-Only Release',
    antiScalperPolicy: '1 allocation per verified Australian human (Lite AU SMS / 1-Tap Passkey)',
    summary:
      'Ultra-light titanium poles with limited Red Ochre ripstop canvas. Gated at the Cloudflare edge so scalper bots never reach Cloud Run.',
  },
  {
    id: 'drop-gor-jacket',
    sku: 'DROP-GOR-02',
    name: 'Great Ocean Road Waxed Storm Shell',
    batchLabel: 'Batch #02 · 30 Numbered Units',
    priceAud: 460,
    totalUnits: 30,
    remainingUnits: 8,
    releaseWindow: 'Live AU-Only Release',
    antiScalperPolicy: 'Edge-enforced all_traffic + Lite AU identity',
    summary:
      'Hand-waxed coastal storm parka cut in Geelong with storm-sealed seams and brass snaps.',
  },
  {
    id: 'drop-cape-poles',
    sku: 'DROP-CYK-09',
    name: 'Cape York Carbon-Cork Trekking Poles',
    batchLabel: 'Founders Run · 40 Pairs',
    priceAud: 245,
    totalUnits: 40,
    remainingUnits: 19,
    releaseWindow: 'Live AU-Only Release',
    antiScalperPolicy: 'Edge-enforced all_traffic + Lite AU identity',
    summary:
      '195g per pole high-modulus carbon shafts with Tasmanian cork grips and tungsten carbide tips.',
  },
];

export const INITIAL_ORDERS: readonly StoreOrderRecord[] = [
  {
    orderId: 'OSC-2026-8419',
    createdAt: '2026-12-20 09:42 AEDT',
    itemsSummary: '1x Kimberley Heavy Canvas Swag 1100, 1x Nullarbor 2L Jug',
    totalAud: 553,
    shippingRegion: 'Melbourne, VIC 3000',
    status: 'Confirmed',
    verifiedTier: 'STANDARD · Passkey',
    verifiedBy: 'usr_au_4f91…c20a',
    cfColo: 'MEL',
  },
  {
    orderId: 'OSC-2026-8412',
    createdAt: '2026-12-20 08:15 AEDT',
    itemsSummary: '1x Pilbara 5W Waterproof UHF Twin-Pack',
    totalAud: 319,
    shippingRegion: 'Brisbane, QLD 4000',
    status: 'Pending Dispatch',
    verifiedTier: 'STANDARD · Photo ID',
    verifiedBy: 'usr_au_91bc…8e41',
    cfColo: 'BNE',
  },
  {
    orderId: 'OSC-2026-8398',
    createdAt: '2026-12-19 21:04 AEDT',
    itemsSummary: '2x Snowy Mountains 320gsm Merino Fleece',
    totalAud: 390,
    shippingRegion: 'Sydney, NSW 2000',
    status: 'Confirmed',
    verifiedTier: 'STRONG · 3FA',
    verifiedBy: 'usr_au_77d2…a109',
    cfColo: 'SYD',
  },
];

export const SYNTHETIC_CUSTOMERS: readonly SyntheticCustomerRecord[] = [
  {
    customerId: 'CUS-SYN-1001',
    name: 'Lachlan Reid (Synthetic)',
    state: 'NSW',
    tier: 'Outback Club',
    ordersCount: 6,
    lifetimeSpendAud: 1840,
  },
  {
    customerId: 'CUS-SYN-1002',
    name: 'Matilda Chen (Synthetic)',
    state: 'VIC',
    tier: 'Expedition Pro',
    ordersCount: 11,
    lifetimeSpendAud: 3420,
  },
  {
    customerId: 'CUS-SYN-1003',
    name: 'Callum O’Connor (Synthetic)',
    state: 'WA',
    tier: 'Outback Club',
    ordersCount: 4,
    lifetimeSpendAud: 1195,
  },
];

export function formatAud(amount: number): string {
  return `A$${amount.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
