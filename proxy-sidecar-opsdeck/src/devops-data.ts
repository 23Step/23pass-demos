export interface GrafanaClusterNode {
  id: string;
  region: string;
  role: string;
  status: 'healthy' | 'degraded';
  cpuPct: number;
  memPct: number;
  rps: number;
  p99Ms: number;
  authdLoopbackMs: number;
}

export interface GrafanaAlert {
  id: string;
  severity: 'info' | 'warning';
  rule: string;
  target: string;
  state: 'firing' | 'resolved';
  summary: string;
}

export interface JenkinsJob {
  id: string;
  name: string;
  branch: string;
  environment: 'staging' | 'production';
  lastBuildNumber: number;
  status: 'SUCCESS' | 'RUNNING' | 'UNSTABLE';
  durationSec: number;
  triggeredBy: string;
  updatedAt: string;
}

export interface PgAdminPresetQuery {
  id: string;
  title: string;
  database: string;
  sql: string;
  columns: string[];
  rows: string[][];
}

export interface BastionTarget {
  id: string;
  hostname: string;
  region: string;
  role: string;
  protocol: string;
  ttlMinutes: number;
  clearance: string;
}

export interface SecretRotationItem {
  path: string;
  owner: string;
  rotatedAt: string;
  nextRotation: string;
  status: 'active' | 'due_soon';
}

export const GRAFANA_NODES: readonly GrafanaClusterNode[] = [
  {
    id: 'syd-k8s-edge-01',
    region: 'australia-southeast1 (Sydney)',
    role: 'NGINX Ingress + 23pass-authd',
    status: 'healthy',
    cpuPct: 24,
    memPct: 41,
    rps: 1840,
    p99Ms: 11.4,
    authdLoopbackMs: 0.28,
  },
  {
    id: 'syd-k8s-edge-02',
    region: 'australia-southeast1 (Sydney)',
    role: 'NGINX Ingress + 23pass-authd',
    status: 'healthy',
    cpuPct: 27,
    memPct: 43,
    rps: 1915,
    p99Ms: 12.1,
    authdLoopbackMs: 0.31,
  },
  {
    id: 'mel-worker-01',
    region: 'australia-southeast2 (Melbourne)',
    role: 'Legacy ERP & Billing Upstream',
    status: 'healthy',
    cpuPct: 38,
    memPct: 56,
    rps: 760,
    p99Ms: 28.6,
    authdLoopbackMs: 0.25,
  },
  {
    id: 'syd-pg-replica-02',
    region: 'australia-southeast1 (Sydney)',
    role: 'PostgreSQL 16 Read Replica',
    status: 'healthy',
    cpuPct: 31,
    memPct: 62,
    rps: 420,
    p99Ms: 8.9,
    authdLoopbackMs: 0.24,
  },
];

export const GRAFANA_ALERTS: readonly GrafanaAlert[] = [
  {
    id: 'ALT-9041',
    severity: 'info',
    rule: 'SidecarPolicyETagSync',
    target: '23pass-authd@127.0.0.1:2323',
    state: 'resolved',
    summary: 'All ingress pods synchronized policy snapshot in 14 ms (304 Not Modified).',
  },
  {
    id: 'ALT-9038',
    severity: 'warning',
    rule: 'OffshoreCredentialStuffingSpike',
    target: 'nginx-ingress:/jenkins/*',
    state: 'firing',
    summary: '412 offshore probes challenged at NGINX auth_request before touching Jenkins JVM.',
  },
];

export const INITIAL_JENKINS_JOBS: readonly JenkinsJob[] = [
  {
    id: 'au-ingress-edge',
    name: 'au-ingress-edge-nginx',
    branch: 'main',
    environment: 'production',
    lastBuildNumber: 418,
    status: 'SUCCESS',
    durationSec: 46,
    triggeredBy: 'ci-bot (signed commit)',
    updatedAt: '14 mins ago',
  },
  {
    id: 'billing-monolith-java',
    name: 'legacy-billing-monolith (Java 17)',
    branch: 'release/2026.12',
    environment: 'staging',
    lastBuildNumber: 1204,
    status: 'SUCCESS',
    durationSec: 132,
    triggeredBy: 'usr_au_sre…4c1e',
    updatedAt: '1 hour ago',
  },
  {
    id: 'terraform-syd-vpc',
    name: 'terraform-syd-vpc-drift-check',
    branch: 'main',
    environment: 'production',
    lastBuildNumber: 892,
    status: 'SUCCESS',
    durationSec: 64,
    triggeredBy: 'scheduled-cron',
    updatedAt: '3 hours ago',
  },
  {
    id: 'pg-backup-verify',
    name: 'postgres-syd-pitr-restore-test',
    branch: 'main',
    environment: 'staging',
    lastBuildNumber: 311,
    status: 'UNSTABLE',
    durationSec: 198,
    triggeredBy: 'usr_au_dba…9a02',
    updatedAt: '6 hours ago',
  },
];

export const PGADMIN_PRESET_QUERIES: readonly PgAdminPresetQuery[] = [
  {
    id: 'pg_stat_activity',
    title: 'Active Replica Connections (pg_stat_activity)',
    database: 'syd_prod_replica',
    sql: 'SELECT pid, usename, application_name, client_addr, state FROM pg_stat_activity WHERE state = \'active\' LIMIT 5;',
    columns: ['pid', 'usename', 'application_name', 'client_addr', 'state'],
    rows: [
      ['18421', 'billing_ro', 'legacy-billing-monolith', '10.42.1.18', 'active'],
      ['18499', 'metrics_exporter', 'postgres_exporter', '10.42.1.24', 'active'],
      ['18512', 'pgadmin_ro', 'pgAdmin 4 (behind 23pass-authd)', '127.0.0.1', 'active'],
    ],
  },
  {
    id: 'deploy_audit_log',
    title: 'Recent Production Deploys (deploy_audit_log)',
    database: 'syd_ops_ledger',
    sql: 'SELECT release_tag, service, region, auth_strength, deployed_at FROM deploy_audit_log ORDER BY deployed_at DESC LIMIT 4;',
    columns: ['release_tag', 'service', 'region', 'auth_strength', 'deployed_at'],
    rows: [
      ['v2026.12.20-r4', 'au-ingress-edge', 'australia-southeast1', 'standard', '2026-12-20 09:42 AEST'],
      ['v2026.12.19-r9', 'ledger-reconciler', 'australia-southeast1', 'strong', '2026-12-19 18:15 AEST'],
      ['v2026.12.18-r2', 'customer-portal-wp', 'australia-southeast2', 'standard', '2026-12-18 14:07 AEST'],
      ['v2026.12.17-r1', 'grafana-syd-cluster', 'australia-southeast1', 'lite', '2026-12-17 11:30 AEST'],
    ],
  },
  {
    id: 'replication_lag',
    title: 'Sydney-Melbourne Replication Lag',
    database: 'syd_prod_replica',
    sql: 'SELECT replica_name, state, sync_state, replay_lag_ms FROM pg_stat_replication;',
    columns: ['replica_name', 'state', 'sync_state', 'replay_lag_ms'],
    rows: [
      ['syd-pg-replica-02', 'streaming', 'sync', '1.4 ms'],
      ['mel-dr-replica-01', 'streaming', 'async', '14.2 ms'],
    ],
  },
];

export const BASTION_TARGETS: readonly BastionTarget[] = [
  {
    id: 'bastion-syd-01',
    hostname: 'bastion-syd-01.ops.internal',
    region: 'Sydney (AZ-a)',
    role: 'Production Kubernetes Admin Jump Host',
    protocol: 'SSH Certificate (ED25519)',
    ttlMinutes: 30,
    clearance: 'Strong 3FA (Photo ID + AU Bank + Passkey)',
  },
  {
    id: 'db-primary-syd',
    hostname: 'db-primary-syd.ops.internal',
    region: 'Sydney (AZ-b)',
    role: 'PostgreSQL 16 Primary Maintenance Console',
    protocol: 'mTLS + Short-Lived Role Token',
    ttlMinutes: 15,
    clearance: 'Strong 3FA (Photo ID + AU Bank + Passkey)',
  },
  {
    id: 'hsm-bridge-02',
    hostname: 'hsm-bridge-02.ops.internal',
    region: 'Melbourne (AZ-a)',
    role: 'Signing Key Custody & Audit Bridge',
    protocol: 'SSH Certificate + Break-Glass Audited',
    ttlMinutes: 15,
    clearance: 'Strong 3FA or Admin Break-Glass Pass',
  },
];

export const SECRET_ROTATION_ITEMS: readonly SecretRotationItem[] = [
  {
    path: 'secret/prod/syd/postgres-primary',
    owner: 'Data Platform SRE',
    rotatedAt: '12 days ago',
    nextRotation: 'in 18 days',
    status: 'active',
  },
  {
    path: 'secret/prod/edge/nginx-mtls-bundle',
    owner: 'Edge Infrastructure',
    rotatedAt: '4 days ago',
    nextRotation: 'in 86 days',
    status: 'active',
  },
  {
    path: 'secret/prod/jenkins/artifact-signer',
    owner: 'Release Engineering',
    rotatedAt: '27 days ago',
    nextRotation: 'in 3 days',
    status: 'due_soon',
  },
];
