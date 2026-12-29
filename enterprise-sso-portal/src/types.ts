import type { KycStrength, Pass23LoginUserInfo } from '@23pass/node';
import type { DecodedJwtPreview, VerifiedSsoClaims } from './oidc-client.js';

export interface SsoAuditEvent {
  id: string;
  atIso: string;
  kind:
    | 'authorize_redirect'
    | 'oidc_verified'
    | 'eam_verified'
    | 'userinfo_fetched'
    | 'persona_bound'
    | 'workspace_action_allowed'
    | 'workspace_action_stepup'
    | 'token_verified'
    | 'logout'
    | 'error';
  summary: string;
  detail?: string;
}

export interface WorkspaceApprovalRecord {
  id: string;
  actionId: string;
  actionTitle: string;
  approvedAtIso: string;
  sub: string;
  personaEmail: string | null;
  strength: KycStrength | 'none';
  hardwareKeyVerified: boolean;
  acr: string;
}

export interface PendingOidcTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  minStrength: KycStrength;
  requireHardwareKey: boolean;
  flowKind: 'code' | 'eam_id_token';
  responseMode: 'query' | 'form_post';
  requestedMaxAge?: number;
  promptLogin?: boolean;
  presetId: string;
  scenarioLabel: string;
  personaId: string | null;
  returnTo: string;
  createdAtMs: number;
  sessionSid: string;
}

export interface AuthenticatedOidcSession {
  authenticatedAtIso: string;
  flowKind: 'code' | 'eam_id_token';
  presetId: string;
  scenarioLabel: string;
  claims: VerifiedSsoClaims;
  idToken: string;
  decodedIdToken: DecodedJwtPreview | null;
  /** Stored strictly server-side; never exposed to browser HTML/JS */
  accessToken: string | null;
  scope: string;
  lastUserInfo: Pass23LoginUserInfo | null;
  lastUserInfoAtIso: string | null;
  lastUserInfoLatencyMs: number | null;
}

export interface DemoSsoSessionState {
  auth: AuthenticatedOidcSession | null;
  boundPersonaId: string | null;
  pendingTransactions: Map<string, PendingOidcTransaction>;
  auditTrail: SsoAuditEvent[];
  approvals: WorkspaceApprovalRecord[];
  lastNotice: { tone: 'green' | 'amber' | 'red' | 'blue'; title: string; message: string } | null;
}
