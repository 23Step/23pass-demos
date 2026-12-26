export interface ClientTrustLedger {
  id: string;
  name: string;
  practiceArea: 'Conveyancing' | 'Tax Advisory' | 'SMSF Escrow' | 'Commercial Legal';
  matterRef: string;
  bsb: string;
  accountNumber: string;
  balanceAud: number;
  availableAud: number;
  stageLabel: string;
  status: 'Active' | 'Settling';
}

export interface MatterActivityEntry {
  id: string;
  date: string;
  description: string;
  category: string;
  rail: 'PEXA Trust' | 'NSW LRS' | 'BPAY' | 'Osko / NPP' | 'ATO Portal';
  amountAud: number;
  status: 'Cleared' | 'Pending';
}

export interface TaxAndSettlementStatement {
  financialYear: string;
  matterName: string;
  bsb: string;
  accountNumber: string;
  grossAmountAud: number;
  withheldAud: number;
  documentCode: string;
  issuedDate: string;
}

export interface EscrowMandate {
  id: string;
  mandate: string;
  currency: 'AUD' | 'USD' | 'SGD' | 'GBP';
  balance: number;
  audEquivalent: number;
  authorityRule: string;
  settlementDate: string;
}

export interface SavedPayee {
  id: string;
  name: string;
  bsb: string;
  accountNumber: string;
  payId?: string;
  bank: string;
  verifiedVia: string;
  addedAt: string;
}

export interface VerifyBsbPreset {
  id: string;
  label: string;
  tone: 'green' | 'red';
  expectedOutcome: string;
  actionSummary: string;
  recipientLabel: string;
  externalRef: string;
  bsb: string;
  accountNumber: string;
  accountName: string;
  amountAud: number;
  requiredStrength: 'lite' | 'standard' | 'strong';
}

export const DEMO_VERIFY_BSB_PRESETS: readonly VerifyBsbPreset[] = [
  {
    id: 'cba-conveyancing',
    label: 'Legit APRA ADI — CBA Law Trust (062-000)',
    tone: 'green',
    expectedOutcome: 'APRA ADI Approved',
    actionSummary: 'Confirm conveyancing settlement trust account BSB (42 Cremorne Rd)',
    recipientLabel: 'Harbour Conveyancing Law Trust',
    externalRef: 'MATTER-2026-4418',
    bsb: '062-000',
    accountNumber: '10489210',
    accountName: 'Harbour Conveyancing Law Trust',
    amountAud: 420000,
    requiredStrength: 'standard',
  },
  {
    id: 'wise-bec-attack',
    label: 'Blocked Mule BSB — Wise Australia (802-985)',
    tone: 'red',
    expectedOutcome: 'Blocked Non-ADI Fintech',
    actionSummary: 'Urgent settlement trust BSB change email #INV-9921 (Spoofed Vendor Solicitor)',
    recipientLabel: 'Apex Civil & Settlement Nominees (Spoofed)',
    externalRef: 'INV-9921-BEC',
    bsb: '802-985',
    accountNumber: '48291033',
    accountName: 'Apex Settlement Wallet',
    amountAud: 85000,
    requiredStrength: 'lite',
  },
  {
    id: 'airwallex-bec-attack',
    label: 'Blocked Non-ADI — Airwallex (774-001)',
    tone: 'red',
    expectedOutcome: 'Blocked Non-ADI Fintech',
    actionSummary: 'Commercial lease deposit & contractor BSB change #PAY-3104',
    recipientLabel: 'Pacific Cloud Advisory Pty Ltd',
    externalRef: 'PAY-3104-BEC',
    bsb: '774-001',
    accountNumber: '90412281',
    accountName: 'Pacific Cloud Multi-Currency',
    amountAud: 64500,
    requiredStrength: 'standard',
  },
  {
    id: 'nab-builder-progress',
    label: 'Legit APRA ADI — NAB Builder Trust (082-001)',
    tone: 'green',
    expectedOutcome: 'APRA ADI Approved',
    actionSummary: 'Verify builder Stage 4 progress payment BSB before A$92,400 release',
    recipientLabel: 'Bayside Master Builders Pty Ltd',
    externalRef: 'PROG-STAGE-4',
    bsb: '082-001',
    accountNumber: '77412093',
    accountName: 'Bayside Master Builders',
    amountAud: 92400,
    requiredStrength: 'lite',
  },
];

export const DEMO_CLIENT = {
  fullName: 'Olivia Henderson',
  clientNumber: 'HCA-4829104',
  tier: 'Property Conveyancing & Private Tax Advisory',
  domicile: 'Sydney, NSW 2000',
  trustBsb: '062-000',
  firmAbn: '51 824 753 556',
} as const;

export const DEMO_TRUST_LEDGERS: readonly ClientTrustLedger[] = [
  {
    id: 'mtr-cremorne',
    name: '42 Cremorne Rd — Settlement Trust',
    practiceArea: 'Conveyancing',
    matterRef: 'HCA-CONV-2026-4418',
    bsb: '062-000',
    accountNumber: '1048 9210',
    balanceAud: 185000.0,
    availableAud: 185000.0,
    stageLabel: 'PEXA Ready · Exchange Complete',
    status: 'Settling',
  },
  {
    id: 'mtr-tax',
    name: 'Henderson Family Trust — Advisory Retainer',
    practiceArea: 'Tax Advisory',
    matterRef: 'HCA-TAX-2026-1192',
    bsb: '062-000',
    accountNumber: '1048 9404',
    balanceAud: 14820.45,
    availableAud: 14685.45,
    stageLabel: 'FY 2025-26 ATO Lodgement',
    status: 'Active',
  },
  {
    id: 'mtr-smsf',
    name: 'Henderson SMSF — Bare Trust Escrow',
    practiceArea: 'SMSF Escrow',
    matterRef: 'HCA-SMSF-2026-0831',
    bsb: '062-000',
    accountNumber: '1049 1140',
    balanceAud: 112300.0,
    availableAud: 112300.0,
    stageLabel: 'Dual-Signatory Escrow',
    status: 'Active',
  },
];

export const DEMO_TRANSACTIONS: readonly MatterActivityEntry[] = [
  {
    id: 'act-01',
    date: '14 Dec 2026',
    description: '10% Deposit Lodged — 42 Cremorne Rd Settlement Trust',
    category: 'PEXA Deposit',
    rail: 'PEXA Trust',
    amountAud: 185000.0,
    status: 'Cleared',
  },
  {
    id: 'act-02',
    date: '13 Dec 2026',
    description: 'NSW Land Registry Services — Title & Dealings Search',
    category: 'Statutory Search',
    rail: 'NSW LRS',
    amountAud: -148.65,
    status: 'Cleared',
  },
  {
    id: 'act-03',
    date: '12 Dec 2026',
    description: 'North Sydney Council — Section 10.7 Planning Certificate',
    category: 'Council Certificate',
    rail: 'BPAY',
    amountAud: -214.3,
    status: 'Cleared',
  },
  {
    id: 'act-04',
    date: '11 Dec 2026',
    description: 'Strata Inspection & Section 184 Levy Certificate',
    category: 'Disbursement',
    rail: 'Osko / NPP',
    amountAud: -450.0,
    status: 'Cleared',
  },
  {
    id: 'act-05',
    date: '10 Dec 2026',
    description: 'Revenue NSW — Transfer Duty Assessment Hold',
    category: 'Stamp Duty',
    rail: 'PEXA Trust',
    amountAud: -18.4,
    status: 'Pending',
  },
  {
    id: 'act-06',
    date: '08 Dec 2026',
    description: 'ATO Franking Credit & Trust Interest Adjustment',
    category: 'Tax Advisory',
    rail: 'ATO Portal',
    amountAud: 1842.1,
    status: 'Cleared',
  },
];

export const DEMO_TAX_STATEMENTS: readonly TaxAndSettlementStatement[] = [
  {
    financialYear: 'FY 2025–26',
    matterName: '42 Cremorne Rd — Settlement Adjustment & Trust Statement',
    bsb: '062-000',
    accountNumber: '1048 9210',
    grossAmountAud: 3291.42,
    withheldAud: 0.0,
    documentCode: 'HCA-SET-2026-4418',
    issuedDate: '02 Jul 2026',
  },
  {
    financialYear: 'FY 2025–26',
    matterName: 'Henderson Family Trust — Consolidated ATO Distribution Summary',
    bsb: '062-000',
    accountNumber: '1048 9404',
    grossAmountAud: 18420.88,
    withheldAud: 0.0,
    documentCode: 'HCA-EOFY-2026-1192',
    issuedDate: '02 Jul 2026',
  },
  {
    financialYear: 'FY 2024–25',
    matterName: 'Henderson SMSF — Audited Property & Tax Return Pack',
    bsb: '062-000',
    accountNumber: '1049 1140',
    grossAmountAud: 12840.15,
    withheldAud: 0.0,
    documentCode: 'HCA-SMSF-2025-0831',
    issuedDate: '03 Jul 2025',
  },
];

export const DEMO_ESCROW_MANDATES: readonly EscrowMandate[] = [
  {
    id: 'esc-pexa-pool',
    mandate: '42 Cremorne Rd — Multi-Party PEXA Completion Pool',
    currency: 'AUD',
    balance: 1850000,
    audEquivalent: 1850000,
    authorityRule: 'Partner + Client Strong 3FA',
    settlementDate: '18 Dec 2026',
  },
  {
    id: 'esc-firb-usd',
    mandate: 'FIRB Approved Overseas Acquisition Escrow (Barangaroo)',
    currency: 'USD',
    balance: 840000,
    audEquivalent: 1292307,
    authorityRule: 'Strong 3FA + FIRB Clearance',
    settlementDate: '15 Mar 2027',
  },
  {
    id: 'esc-sg-trust',
    mandate: 'APAC Family Office Commercial Lease Bond (Singapore)',
    currency: 'SGD',
    balance: 520000,
    audEquivalent: 590909,
    authorityRule: 'Dual Signatory Trust Release',
    settlementDate: '30 Jan 2027',
  },
  {
    id: 'esc-uk-estate',
    mandate: 'Cross-Border Estate & Probate Distribution (UK Beneficiary)',
    currency: 'GBP',
    balance: 265000,
    audEquivalent: 516667,
    authorityRule: 'Strong 3FA + Probate Seal',
    settlementDate: '28 Feb 2027',
  },
];

export const DEMO_SAVED_PAYEES: readonly SavedPayee[] = [
  {
    id: 'pay-01',
    name: 'Bridgewater & Co Law Practice Trust',
    bsb: '062-000',
    accountNumber: '1048 9210',
    bank: 'Commonwealth Bank of Australia (APRA ADI)',
    verifiedVia: '23Pass Standard (VOI + SMS)',
    addedAt: '04 Nov 2026',
  },
  {
    id: 'pay-02',
    name: 'North Shore Strata & Building Reports Trust',
    bsb: '032-099',
    accountNumber: '5510 3829',
    payId: 'trust@northshorestrata.example.com.au',
    bank: 'Westpac Banking Corporation (APRA ADI)',
    verifiedVia: '23Pass Standard (VOI + SMS)',
    addedAt: '19 Oct 2026',
  },
];

export function formatAud(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-AU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-A$${formatted}` : `A$${formatted}`;
}

export function formatCurrency(amount: number, currency: string): string {
  const prefix =
    currency === 'AUD'
      ? 'A$'
      : currency === 'USD'
        ? 'US$'
        : currency === 'SGD'
          ? 'S$'
          : currency === 'GBP'
            ? '£'
            : `${currency} `;
  return `${prefix}${amount.toLocaleString('en-AU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}
