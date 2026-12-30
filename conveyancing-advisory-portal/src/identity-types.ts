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

export interface DemoPaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_prev: boolean;
  has_next: boolean;
}
