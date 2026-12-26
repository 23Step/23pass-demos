import type { KycStrength } from '@23pass/node';

export interface EnterprisePersona {
  id: string;
  name: string;
  email: string;
  title: string;
  department: string;
  office: string;
  idpLabel: string;
  groups: readonly string[];
  recommendedStrength: KycStrength;
  recommendedHardwareKey: boolean;
}

export interface IdpPresetScenario {
  id: string;
  name: string;
  shortName: string;
  category: 'Enterprise IdP' | 'Zero Trust / Infra' | 'CIAM / App Auth';
  protocolFlow: string;
  responseMode: 'query' | 'form_post';
  supportsEamIdToken: boolean;
  defaultStrength: KycStrength;
  requireHardwareKey: boolean;
  summary: string;
  conditionalAccessRule: string;
  redirectUriTemplate: string;
  claimsMapped: readonly string[];
}

export interface WorkspaceActionSpec {
  id: string;
  title: string;
  category: string;
  description: string;
  requiredStrength: KycStrength;
  requireHardwareKey: boolean;
  requireFreshAuthSeconds: number | null;
  samplePayload: Record<string, string>;
  complianceTag: string;
}

export const ENTERPRISE_PERSONAS: readonly EnterprisePersona[] = [
  {
    id: 'finance-director',
    name: 'Alex Chen',
    email: 'alex.chen@meridian.com.au',
    title: 'VP of Treasury & Finance',
    department: 'Corporate Finance',
    office: 'Sydney CBD · Barangaroo Tower 2',
    idpLabel: 'Microsoft Entra ID (meridian.com.au)',
    groups: ['Meridian-Finance-Approvers', 'APRA-Regulated-Staff', 'AU-All-Staff'],
    recommendedStrength: 'standard',
    recommendedHardwareKey: false,
  },
  {
    id: 'cloud-sre',
    name: 'Sarah Patel',
    email: 'sarah.patel@meridian.com.au',
    title: 'Principal Sovereign Cloud SRE',
    department: 'Platform & Infrastructure',
    office: 'Melbourne · Collins St',
    idpLabel: 'Okta Workforce Identity (AU Pod)',
    groups: ['AWS-Prod-BreakGlass', 'GCP-Sydney-Admins', 'Tailscale-Prod-SSH'],
    recommendedStrength: 'strong',
    recommendedHardwareKey: true,
  },
  {
    id: 'board-secretary',
    name: 'Marcus Wong',
    email: 'marcus.wong@meridian.com.au',
    title: 'Company Secretary & General Counsel',
    department: 'Executive & Governance',
    office: 'Canberra · Barton',
    idpLabel: 'Microsoft Entra ID (EAM Conditional Access)',
    groups: ['Board-Portal-Members', 'ASX-Continuous-Disclosure', 'AU-All-Staff'],
    recommendedStrength: 'strong',
    recommendedHardwareKey: false,
  },
  {
    id: 'contractor',
    name: 'Liam O’Connor',
    email: 'liam.oconnor@partner-audit.com.au',
    title: 'External Assurance Auditor (B2B Guest)',
    department: 'Partner Ecosystem',
    office: 'Brisbane · Eagle St',
    idpLabel: 'Passwordless 23Pass Login (Zero-Directory Guest)',
    groups: ['External-Auditors-RO'],
    recommendedStrength: 'lite',
    recommendedHardwareKey: false,
  },
];

export const IDP_PRESET_SCENARIOS: readonly IdpPresetScenario[] = [
  {
    id: 'entra_eam',
    name: 'Microsoft Entra ID — External Authentication Method (EAM)',
    shortName: 'Entra ID EAM',
    category: 'Enterprise IdP',
    protocolFlow: 'OIDC Discovery + form_post (id_token or PKCE code)',
    responseMode: 'form_post',
    supportsEamIdToken: true,
    defaultStrength: 'standard',
    requireHardwareKey: false,
    summary:
      'Satisfies Microsoft Entra ID Conditional Access MFA / External Authentication Method requirements with verified Australian human assurance (`acr` + `amr: ["23pass","mfa",...]`).',
    conditionalAccessRule:
      'Require 23Pass EAM when signing into Azure Portal, M365 Admin, or Finance ERP from outside corporate Sydney egress.',
    redirectUriTemplate: 'https://login.microsoftonline.com/common/federation/externalauthprovider',
    claimsMapped: ['sub (pairwise)', 'acr', 'amr', 'kyc_strength', 'country=AU', 'auth_time'],
  },
  {
    id: 'okta',
    name: 'Okta Workforce Identity — OIDC IdP / Assurance Factor',
    shortName: 'Okta OIDC',
    category: 'Enterprise IdP',
    protocolFlow: 'Authorization Code + PKCE S256 (RS256 JWKS)',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'standard',
    requireHardwareKey: false,
    summary:
      'Brokers 23Pass as an OpenID Connect Identity Provider in Okta Identity Engine for phishing-resistant 1-Tap Passkey login and Australian identity-tier routing.',
    conditionalAccessRule:
      'Okta App Sign-On Policy: require `kyc_strength >= standard` for Workday Payroll and NetSuite Finance.',
    redirectUriTemplate: 'https://meridian.okta.com/oauth2/v1/authorize/callback',
    claimsMapped: ['sub (pairwise)', 'kyc_verified', 'kyc_strength', 'kyc_lane', 'verified_factors'],
  },
  {
    id: 'cloudflare_access',
    name: 'Cloudflare Zero Trust Access — OIDC Gateway',
    shortName: 'Cloudflare Access',
    category: 'Zero Trust / Infra',
    protocolFlow: 'Authorization Code + PKCE S256',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'strong',
    requireHardwareKey: false,
    summary:
      'Gates internal SCADA consoles, Grafana dashboards, and staging tunnels behind Cloudflare Access using 23Pass Strong (3-Factor) Australian verification.',
    conditionalAccessRule:
      'Cloudflare Access Policy: Allow verified Australian operators (`country == "AU"` and `kyc_strength == "strong"`).',
    redirectUriTemplate: 'https://meridian.cloudflareaccess.com/cdn-cgi/access/callback',
    claimsMapped: ['sub (pairwise)', 'acr', 'kyc_strength', 'country', 'records_match_status'],
  },
  {
    id: 'tailscale',
    name: 'Tailscale / Headscale — Sovereign Tailnet OIDC',
    shortName: 'Tailscale OIDC',
    category: 'Zero Trust / Infra',
    protocolFlow: 'Authorization Code + PKCE S256 + Hardware Key AAL3',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'strong',
    requireHardwareKey: true,
    summary:
      'Requires Strong 3-Factor + FIDO2/YubiKey hardware key (`urn:23pass:strength:strong:hwk`) before issuing Tailscale SSH / WireGuard node certificates.',
    conditionalAccessRule:
      'Tailscale ACL Check Mode: re-verify with `prompt=login` + hardware key before SSH to `tag:prod-sydney`.',
    redirectUriTemplate: 'https://login.tailscale.com/a/oauth_response',
    claimsMapped: ['sub (pairwise)', 'acr (…:hwk)', 'amr (hwk)', 'hardware_key_verified'],
  },
  {
    id: 'cognito',
    name: 'AWS Cognito / IAM Identity Federation (ap-southeast-2)',
    shortName: 'AWS Cognito',
    category: 'CIAM / App Auth',
    protocolFlow: 'Authorization Code + PKCE S256',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'standard',
    requireHardwareKey: false,
    summary:
      'Federates B2B customer & contractor portals hosted on AWS Sydney into 23Pass without storing Australian driver licence images or passports.',
    conditionalAccessRule:
      'Cognito Pre-Token Generation Lambda: attach `custom:au_assurance` from verified `kyc_strength` claim.',
    redirectUriTemplate: 'https://meridian.auth.ap-southeast-2.amazoncognito.com/oauth2/idpresponse',
    claimsMapped: ['sub (pairwise)', 'kyc_verified', 'kyc_strength', 'country'],
  },
  {
    id: 'auth0',
    name: 'Auth0 Enterprise OIDC + Post-Login Action',
    shortName: 'Auth0 OIDC',
    category: 'CIAM / App Auth',
    protocolFlow: 'Authorization Code + PKCE S256',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'lite',
    requireHardwareKey: false,
    summary:
      'Drops verified Australian sign-in and progressive step-up into Auth0 tenants via standard OpenID Connect Discovery 1.0.',
    conditionalAccessRule:
      'Auth0 Post-Login Action: permit Lite for portal browsing, trigger `acr_values=urn:23pass:strength:standard` on billing changes.',
    redirectUriTemplate: 'https://meridian.au.auth0.com/login/callback',
    claimsMapped: ['sub (pairwise)', 'kyc_strength', 'verified_factors', 'amr'],
  },
  {
    id: 'keycloak',
    name: 'Keycloak / Kubernetes kube-apiserver OIDC',
    shortName: 'Keycloak / K8s',
    category: 'Zero Trust / Infra',
    protocolFlow: 'Authorization Code + PKCE S256 (RS256 ID Token)',
    responseMode: 'query',
    supportsEamIdToken: false,
    defaultStrength: 'strong',
    requireHardwareKey: false,
    summary:
      'Brokers 23Pass into self-hosted Keycloak realms or validates RS256 ID tokens directly in Kubernetes `kube-apiserver` via `/.well-known/oidc-jwks.json`.',
    conditionalAccessRule:
      'K8s RBAC: bind pairwise `sub` + `acr == urn:23pass:strength:strong` to `sydney-cluster-ops`.',
    redirectUriTemplate: 'https://sso.meridian.com.au/realms/prod/broker/23pass/endpoint',
    claimsMapped: ['iss', 'sub', 'aud', 'acr', 'kyc_strength', 'kyc_lane'],
  },
];

export const WORKSPACE_ACTIONS: readonly WorkspaceActionSpec[] = [
  {
    id: 'directory_export',
    title: 'View Staff Directory & Sydney Incident Feed',
    category: 'Intranet · Tier 1',
    description:
      'Baseline workforce access for employees and B2B guests. Unlocks immediately with any verified 23Pass Login session (Lite AU SMS / Bank or higher).',
    requiredStrength: 'lite',
    requireHardwareKey: false,
    requireFreshAuthSeconds: null,
    samplePayload: {
      resource: 'meridian://intranet/sydney-ops-status',
      classification: 'INTERNAL',
      region: 'australia-southeast1',
    },
    complianceTag: 'Essential Eight · Baseline MFA',
  },
  {
    id: 'vendor_bsb_approval',
    title: 'Approve Supplier BSB Change (A$148,500 Invoice)',
    category: 'Finance ERP · Tier 2',
    description:
      'Anti-BEC high-value finance approval. Requires Standard assurance (ephemeral AU Photo ID + 3D Selfie). Lite sessions are automatically prompted to step up via `acr_values=urn:23pass:strength:standard`.',
    requiredStrength: 'standard',
    requireHardwareKey: false,
    requireFreshAuthSeconds: null,
    samplePayload: {
      vendor: 'Pacific Grid Turbines Pty Ltd (ABN 42 618 902 114)',
      bsb_account: '062-000 · ****4821',
      amount_aud: 'A$148,500.00',
    },
    complianceTag: 'APRA CPS 234 · Finance Control',
  },
  {
    id: 'prod_iam_elevation',
    title: 'Break-Glass Production IAM Elevation (Sydney Cluster)',
    category: 'Sovereign Cloud · Tier 3',
    description:
      'Grants 30-minute break-glass admin access to production GCP/AWS Sydney infrastructure. Enforces Strong 3-Factor (SMS + APRA Bank + AU Photo ID) AND fresh re-authentication (`prompt=login` within 5 minutes).',
    requiredStrength: 'strong',
    requireHardwareKey: false,
    requireFreshAuthSeconds: 300,
    samplePayload: {
      role: 'roles/owner (time-bound 30m)',
      cluster: 'gke-meridian-prod-sydney-01',
      ticket: 'CHG-2026-88412',
    },
    complianceTag: 'Essential Eight ML3 · Privileged Access',
  },
  {
    id: 'hsm_root_signing',
    title: 'Approve Sovereign HSM Root Release Signature',
    category: 'Hardware Security · Tier 4 (AAL3)',
    description:
      'Highest assurance cryptographic governance. Requires Strong 3-Factor PLUS phishing-resistant FIDO2/YubiKey hardware security key (`urn:23pass:strength:strong:hwk` · `amr` contains `hwk`).',
    requiredStrength: 'strong',
    requireHardwareKey: true,
    requireFreshAuthSeconds: 300,
    samplePayload: {
      hsm_key: 'kms/sydney/meridian-firmware-root-v4',
      digest_sha256: '9f86d081884c7d659a2feaa0c55ad015',
      quorum: '2-of-3 Hardware Key Officers',
    },
    complianceTag: 'NIST AAL3 / ASD ISM Phishing-Resistant',
  },
];

export const DIRECTORY_SNAPSHOT = [
  {
    name: 'Alex Chen',
    role: 'VP of Treasury & Finance',
    office: 'Sydney CBD',
    assurance: 'Standard (+ID)',
    status: 'Active · Passkey Enrolled',
  },
  {
    name: 'Sarah Patel',
    role: 'Principal Sovereign Cloud SRE',
    office: 'Melbourne',
    assurance: 'Strong + Hardware Key',
    status: 'Active · YubiKey 5C',
  },
  {
    name: 'Marcus Wong',
    role: 'Company Secretary',
    office: 'Canberra',
    assurance: 'Strong (3-Factor)',
    status: 'Active · Entra EAM Bound',
  },
  {
    name: 'Liam O’Connor',
    role: 'External Assurance Auditor',
    office: 'Brisbane',
    assurance: 'Lite (AU SMS)',
    status: 'Guest · Zero-Directory',
  },
] as const;

export function findPersonaById(id: string | undefined | null): EnterprisePersona | undefined {
  if (!id) return undefined;
  return ENTERPRISE_PERSONAS.find((p) => p.id === id);
}

export function findIdpPresetById(id: string | undefined | null): IdpPresetScenario | undefined {
  if (!id) return undefined;
  return IDP_PRESET_SCENARIOS.find((p) => p.id === id);
}

export function findWorkspaceActionById(
  id: string | undefined | null,
): WorkspaceActionSpec | undefined {
  if (!id) return undefined;
  return WORKSPACE_ACTIONS.find((a) => a.id === id);
}
