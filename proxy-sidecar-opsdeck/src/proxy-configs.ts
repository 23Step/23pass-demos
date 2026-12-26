import type { DemoAuthdConfig } from './config.js';

export interface ProxyConfigSnippet {
  id: 'nginx' | 'traefik' | 'caddy' | 'envoy' | 'compose';
  label: string;
  badge: string;
  filename: string;
  summary: string;
  code: string;
}

export function buildProxyConfigSnippets(config: DemoAuthdConfig): readonly ProxyConfigSnippet[] {
  const host = config.hostname;
  const authOrigin = config.authOrigin;

  return [
    {
      id: 'nginx',
      label: 'NGINX (auth_request)',
      badge: 'Live on this Demo',
      filename: 'nginx.conf',
      summary:
        'Exact NGINX auth_request configuration running inside this Cloud Run container. Calls 23pass-authd on 127.0.0.1:2323/_23pass_auth_nginx (~0.3 ms loopback), strips spoofed client X-23Pass-* headers, forwards verified headers upstream, and handles 302 browser redirects, 401 JSON, and 403 blocks.',
      code: `# Pin Host / X-Forwarded-Host to NGINX's validated $host (never trust raw client X-Forwarded-Host)
map $http_x_forwarded_proto $p23_forwarded_proto {
  default $http_x_forwarded_proto;
  ""      $scheme;
}

server {
  listen 8080;

  # 1. Direct route to 23pass-authd for cookie sealing, JSON token exchange & Dashboard probes
  location = /__23pass/callback {
    proxy_pass http://127.0.0.1:2323;
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-Host  $host;
    proxy_set_header X-Forwarded-Proto $p23_forwarded_proto;
    proxy_set_header X-Real-IP         $remote_addr;
  }

  # 2. Internal subrequest to 23pass-authd (NGINX mode converts 302 -> 401 + X-23Pass-Redirect)
  location = /_23pass_auth {
    internal;
    proxy_pass http://127.0.0.1:2323/_23pass_auth_nginx;
    proxy_http_version 1.1;
    proxy_pass_request_body off;
    proxy_set_header Content-Length     "";
    proxy_set_header X-Original-URI     $request_uri;
    proxy_set_header X-Original-Method  $request_method;
    proxy_set_header X-Forwarded-Uri    "";
    proxy_set_header X-Forwarded-Method "";
    proxy_set_header Host               $host;
    proxy_set_header X-Forwarded-Host   $host;
    proxy_set_header X-Forwarded-Proto  $p23_forwarded_proto;
    proxy_set_header X-Real-IP          $remote_addr;
  }

  # 3. Protected self-hosted tools (Grafana, Jenkins, pgAdmin, Bastion) — ZERO app code changes
  location / {
    auth_request /_23pass_auth;

    auth_request_set $p23_verified      $upstream_http_x_23pass_verified;
    auth_request_set $p23_decision      $upstream_http_x_23pass_decision;
    auth_request_set $p23_user_id       $upstream_http_x_23pass_user_id;
    auth_request_set $p23_lane          $upstream_http_x_23pass_lane;
    auth_request_set $p23_strength      $upstream_http_x_23pass_strength;
    auth_request_set $p23_hw_key        $upstream_http_x_23pass_hardware_key;
    auth_request_set $p23_country       $upstream_http_x_23pass_country;
    auth_request_set $p23_route          $upstream_http_x_23pass_route;
    auth_request_set $p23_break_glass    $upstream_http_x_23pass_break_glass;
    auth_request_set $p23_monitor_gate   $upstream_http_x_23pass_monitor_would_gate;
    auth_request_set $p23_fail_open      $upstream_http_x_23pass_fail_open;
    auth_request_set $p23_fail_open_rsn  $upstream_http_x_23pass_fail_open_reason;
    auth_request_set $p23_redirect       $upstream_http_x_23pass_redirect;
    auth_request_set $p23_cookie_state   $upstream_http_x_23pass_set_cookie_state;
    auth_request_set $p23_clear_prod     $upstream_http_x_23pass_clear_cookie_prod;
    auth_request_set $p23_clear_dev      $upstream_http_x_23pass_clear_cookie_dev;
    auth_request_set $p23_cookie_session $upstream_http_x_23pass_set_cookie_session;

    # Overwrite every X-23Pass-* header so spoofed client values NEVER reach upstream
    proxy_set_header X-23Pass-Verified           $p23_verified;
    proxy_set_header X-23Pass-Decision           $p23_decision;
    proxy_set_header X-23Pass-User-Id            $p23_user_id;
    proxy_set_header X-23Pass-Lane               $p23_lane;
    proxy_set_header X-23Pass-Strength           $p23_strength;
    proxy_set_header X-23Pass-Hardware-Key       $p23_hw_key;
    proxy_set_header X-23Pass-Country            $p23_country;
    proxy_set_header X-23Pass-Route              $p23_route;
    proxy_set_header X-23Pass-Break-Glass        $p23_break_glass;
    proxy_set_header X-23Pass-Break-Glass-Code   "";
    proxy_set_header X-23Pass-Monitor-Would-Gate $p23_monitor_gate;
    proxy_set_header X-23Pass-Fail-Open          $p23_fail_open;
    proxy_set_header X-23Pass-Fail-Open-Reason   $p23_fail_open_rsn;
    proxy_set_header X-23Pass-Proxy-Engine       "nginx+23pass-authd";

    add_header Set-Cookie $p23_cookie_state always;
    add_header Set-Cookie $p23_clear_prod always;
    add_header Set-Cookie $p23_clear_dev always;
    add_header Set-Cookie $p23_cookie_session always;
    error_page 401 = @pass23_challenge;
    error_page 403 = @pass23_forbidden;

    proxy_pass http://127.0.0.1:8081;
  }

  location @pass23_challenge {
    add_header Set-Cookie $p23_cookie_state always;
    add_header Set-Cookie $p23_clear_prod always;
    add_header Set-Cookie $p23_clear_dev always;
    add_header Set-Cookie $p23_cookie_session always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Cache-Control "no-store" always;
    if ($p23_redirect != "") {
      return 302 $p23_redirect;
    }
    default_type application/json;
    return 401 '{"error":"23pass_verification_required","proxy":"nginx+23pass-authd"}';
  }

  location @pass23_forbidden {
    add_header Set-Cookie $p23_cookie_state always;
    add_header Set-Cookie $p23_clear_prod always;
    add_header Set-Cookie $p23_clear_dev always;
    add_header Set-Cookie $p23_cookie_session always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Cache-Control "no-store" always;
    default_type application/json;
    return 403 '{"error":"23pass_access_denied","proxy":"nginx+23pass-authd"}';
  }
}`,
    },
    {
      id: 'traefik',
      label: 'Traefik (forwardAuth)',
      badge: 'Docker / K8s Ingress',
      filename: 'traefik-dynamic.yml',
      summary:
        'Traefik natively forwards 302 redirects and 401/403 JSON directly from 23pass-authd in standard mode — no error_page conversion required.',
      code: `http:
  middlewares:
    pass23-authd:
      forwardAuth:
        address: "http://23pass-authd:2323/check"
        trustForwardHeader: true
        authResponseHeaders:
          - "X-23Pass-Verified"
          - "X-23Pass-Decision"
          - "X-23Pass-User-Id"
          - "X-23Pass-Lane"
          - "X-23Pass-Strength"
          - "X-23Pass-Hardware-Key"
          - "X-23Pass-Country"
          - "X-23Pass-Route"
          - "X-23Pass-Break-Glass"
          - "X-23Pass-Monitor-Would-Gate"
          - "X-23Pass-Fail-Open"
          - "X-23Pass-Fail-Open-Reason"

  routers:
    pass23-callback:
      rule: "Host(\`${host}\`) && Path(\`/__23pass/callback\`)"
      priority: 100
      service: pass23-authd-svc

    devops-suite:
      rule: "Host(\`${host}\`)"
      middlewares:
        - pass23-authd
      service: upstream-devops-svc

  services:
    pass23-authd-svc:
      loadBalancer:
        servers:
          - url: "http://23pass-authd:2323"
    upstream-devops-svc:
      loadBalancer:
        servers:
          - url: "http://ops-upstream:8081"`,
    },
    {
      id: 'caddy',
      label: 'Caddy (forward_auth)',
      badge: '6-Line Config',
      filename: 'Caddyfile',
      summary:
        'Caddy provides built-in automatic TLS plus a 6-line forward_auth block paired with 23pass-authd on loopback.',
      code: `${host} {
  # Route callback & Dashboard health probes directly to 23pass-authd
  handle /__23pass/callback {
    reverse_proxy 127.0.0.1:2323
  }

  # Protect all routes with zero changes to Grafana / Jenkins / pgAdmin
  handle {
    forward_auth 127.0.0.1:2323 {
      uri /check
      copy_headers X-23Pass-Verified X-23Pass-Decision X-23Pass-User-Id X-23Pass-Lane X-23Pass-Strength X-23Pass-Hardware-Key X-23Pass-Country X-23Pass-Route X-23Pass-Break-Glass X-23Pass-Monitor-Would-Gate X-23Pass-Fail-Open X-23Pass-Fail-Open-Reason
    }
    reverse_proxy 127.0.0.1:8081
  }
}`,
    },
    {
      id: 'envoy',
      label: 'Envoy / Istio (ext_authz)',
      badge: 'HTTP/2 & gRPC Mesh',
      filename: 'envoy-ext-authz.yaml',
      summary:
        'Protects Kubernetes service meshes, HTTP/2, and gRPC APIs with X-23Pass-Token / Bearer verification at line rate.',
      code: `http_filters:
  - name: envoy.filters.http.ext_authz
    typed_config:
      "@type": type.googleapis.com/envoy.extensions.filters.http.ext_authz.v3.ExtAuthz
      http_service:
        server_uri:
          uri: http://23pass-authd:2323
          cluster: pass23_authd
          timeout: 0.5s
        path_prefix: /check
        authorization_request:
          allowed_headers:
            patterns:
              - exact: cookie
              - exact: authorization
              - exact: x-23pass-token
              - exact: accept
              - exact: sec-fetch-mode
              - exact: cf-ipcountry
              - exact: cf-connecting-ip
              - exact: x-forwarded-host
              - exact: x-forwarded-proto
        authorization_response:
          allowed_upstream_headers:
            patterns:
              - prefix: x-23pass-
  - name: envoy.filters.http.router`,
    },
    {
      id: 'compose',
      label: 'Docker Compose',
      badge: 'Local / Self-Hosted',
      filename: 'docker-compose.yml',
      summary:
        'Drop 23pass-authd beside any self-hosted Grafana, Jenkins, or pgAdmin stack with zero modifications to upstream images.',
      code: `services:
  23pass-authd:
    image: ghcr.io/23step/23pass-authd:latest
    restart: unless-stopped
    environment:
      PASS23_SITE_KEY: "\${PASS23_SITE_KEY}"
      PASS23_SECRET_KEY: "\${PASS23_SECRET_KEY}"
      PASS23_AUTH_ORIGIN: "${authOrigin}"
      PASS23_DEFAULT_HOSTNAME: "${host}"
      PASS23_TRUSTED_GEO_PROVIDER: "edge"   # or "cloudflare" behind Cloudflare
      PASS23_PROXY_MODE: "nginx"            # or "standard" for Traefik/Caddy/Envoy
      PASS23_PROXY_TYPE: "nginx"
    # Never expose port 2323 publicly — internal network only
    expose:
      - "2323"

  nginx:
    image: nginx:1.27-alpine
    ports:
      - "8080:8080"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - 23pass-authd
      - grafana

  grafana:
    image: grafana/grafana:latest
    environment:
      # Grafana natively trusts reverse-proxy auth headers — zero 23Pass SDK needed!
      GF_AUTH_PROXY_ENABLED: "true"
      GF_AUTH_PROXY_HEADER_NAME: "X-23Pass-User-Id"
      GF_AUTH_PROXY_HEADER_PROPERTY: "username"
      GF_AUTH_PROXY_AUTO_SIGN_UP: "true"
    expose:
      - "3000"`,
    },
  ];
}
