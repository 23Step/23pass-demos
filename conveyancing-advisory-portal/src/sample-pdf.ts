/**
 * Generates lightweight, valid PDF 1.4 documents for Harbour Conveyancing & Advisory's
 * live 23Vault™ `file_drop` demonstration scenarios.
 *
 * Uses standard PDF Type1 fonts with exact byte-offset xref tables so downloaded files
 * open cleanly in every browser/PDF viewer AND receive 23Vault™'s invisible
 * `% 23Pass-Verified-Vault-Download:` audit watermark cleanly.
 */

export interface DemoVaultPdfTemplate {
  id: 'settlement-bsb' | 'contract-exchange-pack' | 'eofy-tax-certificate';
  label: string;
  fileName: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultStrength: 'lite' | 'standard' | 'strong';
  badge: string;
  heading: string;
  subtitle: string;
  lines: readonly string[];
}

export const DEMO_VAULT_PDF_TEMPLATES: readonly DemoVaultPdfTemplate[] = [
  {
    id: 'settlement-bsb',
    label: 'PEXA Settlement & Verified Trust BSB Instructions (PDF)',
    fileName: 'HCA-Settlement-Trust-BSB-Instructions.pdf',
    defaultTitle: 'PEXA Settlement & Verified Trust BSB Instructions (42 Cremorne Rd)',
    defaultDescription:
      'Identity-locked conveyancing settlement sheet. Verify with 23Pass to decrypt, watermark, and download once.',
    defaultStrength: 'standard',
    badge: 'Conveyancing · Anti-BEC',
    heading: 'HARBOUR CONVEYANCING & ADVISORY — TRUST SETTLEMENT INSTRUCTIONS',
    subtitle: 'Synthetic Demonstration Document (demo.23pass.com.au · Zero Real Client Data)',
    lines: [
      'Matter Reference:     HCA-CONV-2026-4418',
      'Property:             42 Cremorne Road, Cremorne NSW 2090',
      'Client:               Olivia Henderson (Client #HCA-4829104)',
      'Settlement Date:      18 December 2026 (PEXA Workspace #PX-884192)',
      '--------------------------------------------------------------------------',
      'VERIFIED APRA ADI LAW PRACTICE TRUST ACCOUNT DETAILS',
      'Beneficiary:          Harbour Conveyancing Law Practice Trust',
      'Institution:          Commonwealth Bank of Australia (APRA Retail ADI)',
      'BSB:                  062-000',
      'Account Number:       1048 9210',
      'Balance Due:          AUD $185,000.00 (10% Settlement Deposit)',
      '--------------------------------------------------------------------------',
      'ANTI-BEC SECURITY NOTICE:',
      'Delivered exclusively via 23Vault (AES-256-GCM encrypted in Sydney).',
      'Never act on emailed BSB changes without confirming via 23Verify.',
    ],
  },
  {
    id: 'contract-exchange-pack',
    label: 'Contract of Sale, Section 66W & Settlement Schedule (PDF)',
    fileName: 'HCA-Contract-of-Sale-Exchange-Pack.pdf',
    defaultTitle: 'Contract of Sale, Section 66W Certificate & Settlement Schedule',
    defaultDescription:
      'Encrypted conveyancing exchange pack and cooling-off waiver schedule for verified Australian purchasers.',
    defaultStrength: 'standard',
    badge: 'Legal Exchange · AES-256-GCM',
    heading: 'HARBOUR CONVEYANCING & ADVISORY — CONTRACT EXCHANGE PACK',
    subtitle: 'Synthetic Demonstration Document (demo.23pass.com.au · Zero Real Client Data)',
    lines: [
      'Matter Reference:     HCA-CONV-2026-4418',
      'Purchaser:            Olivia Henderson (Sydney, NSW 2000)',
      'Contract Price:       AUD $1,850,000.00 (42-Day Settlement)',
      'Section 66W Status:   Solicitor Certificate Prepared & Reviewed',
      'ARNECC VOI Status:    Verified via 23Pass Identity (0 Bytes ID Retained)',
      'PEXA Workspace:       PX-884192 (NSW Land Registry Ready)',
      '--------------------------------------------------------------------------',
      'NEXT STEPS FOR CLIENT:',
      '1. Confirm final settlement trust BSB via 23Verify anti-BEC check.',
      '2. Upload finance approval & building insurance via 23Vault Reverse Drop.',
      '3. Approve final PEXA disbursement mandate via Strong 3-Factor Vault.',
      '--------------------------------------------------------------------------',
      'Encrypted at rest in Sydney (australia-southeast1) and auto-purged after use.',
    ],
  },
  {
    id: 'eofy-tax-certificate',
    label: 'FY 2025-26 Consolidated ATO Tax & Trust Summary (PDF)',
    fileName: 'HCA-EOFY-2026-ATO-Tax-Trust-Summary.pdf',
    defaultTitle: 'FY 2025-26 Consolidated ATO Tax & Trust Summary (Henderson Family Trust)',
    defaultDescription:
      'Annual ATO trust distribution and interest summary encrypted in Sydney behind 23Pass Lite/Standard verification.',
    defaultStrength: 'lite',
    badge: 'Accounting · Watermarked',
    heading: 'HARBOUR CONVEYANCING & ADVISORY — FY 2025-26 ATO TAX SUMMARY',
    subtitle: 'Synthetic Demonstration Document (demo.23pass.com.au · Zero Real Client Data)',
    lines: [
      'Document Code:        HCA-EOFY-2026-CONSOLIDATED',
      'Entity / Client:      Henderson Family Trust (Client #HCA-4829104)',
      'Financial Year:       1 July 2025 to 30 June 2026',
      'Issued Date:          2 July 2026',
      '--------------------------------------------------------------------------',
      'TAX & TRUST LEDGER SUMMARY (AUD)',
      'Family Trust Distributions (#1048 9404)  Net Distribution: AUD $18,420.88',
      'Settlement Trust Interest  (#1048 9210)  Gross Interest:   AUD $3,291.42',
      'TFN Withholding Deducted:                AUD $0.00 (TFN Masked / APP 9)',
      '--------------------------------------------------------------------------',
      'Protected by 23Vault with dynamic PDF watermarking — never emailed raw.',
    ],
  },
];

function escapePdfLiteral(text: string): string {
  return text
    .replace(/[^\x20-\x7e]/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Builds a minimal, standards-compliant single-page PDF 1.4 binary for a given template.
 */
export function generateDemoPortalPdf(template: DemoVaultPdfTemplate): Uint8Array {
  const ops: string[] = [
    '0.043 0.145 0.220 rg',
    '42 742 511 56 re f',
    'BT',
    '/F2 11.5 Tf',
    '1 1 1 rg',
    '54 772 Td',
    `(${escapePdfLiteral(template.heading)}) Tj`,
    '/F1 9 Tf',
    '0.85 0.92 0.96 rg',
    '0 -16 Td',
    `(${escapePdfLiteral(template.subtitle)}) Tj`,
    'ET',
    'BT',
    '/F1 10 Tf',
    '0.06 0.09 0.16 rg',
    '54 714 Td',
    '16 TL',
  ];

  for (let i = 0; i < template.lines.length; i++) {
    const line = escapePdfLiteral(template.lines[i] ?? '');
    if (i === 0) {
      ops.push(`(${line}) Tj`);
    } else {
      ops.push(`T* (${line}) Tj`);
    }
  }

  ops.push('T* () Tj');
  ops.push(
    `T* (${escapePdfLiteral(`Generated: ${new Date().toISOString()} · Sovereign AU Demo (23Vault)`)}) Tj`,
  );
  ops.push('ET');

  const streamContent = `${ops.join('\n')}\n`;
  const streamBytes = Buffer.byteLength(streamContent, 'utf-8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [0];
  let cursor = Buffer.byteLength(header, 'utf-8');
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += Buffer.byteLength(obj, 'utf-8');
  }

  const xrefStart = cursor;
  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
  ];
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  const fullPdf = header + objects.join('') + xrefLines.join('') + trailer;
  return new Uint8Array(Buffer.from(fullPdf, 'utf-8'));
}

export function findDemoVaultPdfTemplate(id: string | undefined): DemoVaultPdfTemplate {
  return (
    DEMO_VAULT_PDF_TEMPLATES.find((t) => t.id === id) ?? DEMO_VAULT_PDF_TEMPLATES[0]!
  );
}
