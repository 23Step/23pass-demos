import type { KycStrength } from '@23pass/node';

export type DemoIdentitySessionType =
  | 'document_selfie'
  | 'age_check'
  | 'bank_and_id'
  | 'australian_human';

export type DemoIdentitySessionStatus =
  | 'requires_input'
  | 'processing'
  | 'verified'
  | 'canceled'
  | 'expired';

export interface DemoIdentitySessionDto {
  id: string;
  object?: string;
  type: DemoIdentitySessionType;
  status: DemoIdentitySessionStatus;
  url: string | null;
  client_reference_id?: string | null;
  required_strength: KycStrength;
  require_hardware_key?: boolean;
  require_medicare?: boolean;
  max_id_age_days?: number | null;
  dvs_consent_required?: boolean;
  min_age?: number | null;
  required_scopes?: string[];
  has_expected_identity_match?: boolean;
  expected_phone_masked?: string | null;
  expected_bank_masked?: string | null;
  expected_email_masked?: string | null;
  has_expected_subject_lock?: boolean;
  options?: {
    allow_returning_passkey?: boolean;
    allowed_document_types?: string[];
    require_live_selfie?: boolean;
    require_medicare?: boolean;
    max_id_age_days?: number | null;
    allowed_countries?: string[];
    allowed_physical_countries?: string[];
    allow_biometric?: boolean;
    biometric_only?: boolean;
    allow_id_only_hardened?: boolean;
    email_filter_public?: {
      mode?: string;
      max_age_days?: number | null;
      policy_hash?: string | null;
    } | null;
  } | null;
  last_verification_report?: Record<string, unknown> | null;
  redacted_at?: string | null;
  expires_at?: string;
  created_at?: string;
  updated_at?: string;
}

export type DemoVerifyRequestKind = 'caller_verify' | 'bsb_verify' | 'action_approval';

export interface DemoVerifyRequestDto {
  id: string;
  org_id: string;
  org_name?: string;
  kind: DemoVerifyRequestKind;
  short_code: string;
  action_summary: string;
  recipient_label: string | null;
  external_ref: string | null;
  required_strength: KycStrength;
  expected_phone_masked: string | null;
  expected_bsb_formatted: string | null;
  expected_bank_masked: string | null;
  expected_bank_institution: string | null;
  bsb_classification: 'apra_adi' | 'blocked_non_adi' | 'unknown' | null;
  bsb_warning: string | null;
  amount_aud: number | null;
  bank_deposit_sent: boolean;
  bank_deposit_confirmed: boolean;
  bank_mock_code?: string | null;
  status: 'pending' | 'verified' | 'failed' | 'expired' | 'cancelled';
  verified_user_id: string | null;
  verified_lane: string | null;
  verified_strength: KycStrength | null;
  verified_country: string | null;
  verified_is_au_vpn: boolean;
  verified_at: string | null;
  receipt_hash: string | null;
  confirm_url: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface DemoVerifyRequestReceiptDto {
  receipt_version: 1;
  receipt_hash: string;
  request_id: string;
  short_code: string;
  org_id: string;
  org_name: string;
  kind: DemoVerifyRequestKind;
  action_summary: string;
  external_ref: string | null;
  status: string;
  verified_at: string;
  verified_user_id: string;
  verified_strength: KycStrength;
  verified_lane: string;
  verified_country: string;
  verified_is_au_vpn: boolean;
  bank_institution: string | null;
  bank_masked: string | null;
  bsb_apra_adi_verified: boolean;
  bank_deposit_confirmed: boolean;
  amount_aud: number | null;
}

export type DemoVaultLinkMode = 'file_drop' | 'upload_request' | 'url_wrapper';

export interface DemoVaultAccessEventDto {
  id: string;
  vault_link_id: string;
  action: 'download' | 'upload' | 'redirect';
  user_id: string;
  kyc_strength: KycStrength;
  kyc_lane: string;
  country: string;
  is_au_vpn: boolean;
  watermark_ref: string | null;
  uploaded_file_name: string | null;
  uploaded_file_mime_type: string | null;
  uploaded_file_size_bytes: number | null;
  uploaded_file_sha256: string | null;
  created_at: string;
}

export interface DemoVaultLinkDto {
  id: string;
  slug: string;
  org_id: string;
  org_name?: string;
  mode: DemoVaultLinkMode;
  title: string;
  description: string | null;
  required_strength: KycStrength;
  has_recipient_lock: boolean;
  recipient_phone_masked: string | null;
  target_url_masked: string | null;
  file_name: string | null;
  file_mime_type: string | null;
  file_size_bytes: number | null;
  file_sha256: string | null;
  watermark_enabled: boolean;
  max_downloads: number | null;
  download_count: number;
  status: 'active' | 'expired' | 'exhausted' | 'revoked';
  vault_url: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
  events_count?: number;
}

export interface DemoPaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_prev: boolean;
  has_next: boolean;
}
