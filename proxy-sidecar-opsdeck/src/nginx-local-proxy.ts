import { PROXY_IDENTITY_HEADER_NAMES } from './config.js';

export interface LocalNginxProxyOptions {
  /** URL or fetch handler for `23pass-authd` (e.g. `http://127.0.0.1:2323`). */
  sidecarFetch: (req: Request) => Promise<Response>;
  /** URL or fetch handler for the zero-SDK upstream app (e.g. `http://127.0.0.1:8081`). */
  upstreamFetch: (req: Request) => Promise<Response>;
  /** Label injected into `X-23Pass-Proxy-Engine` (default `'local-nginx-sim+23pass-authd'`). */
  proxyEngineLabel?: string;
}

const FORWARDED_AUTH_RESPONSE_HEADERS = PROXY_IDENTITY_HEADER_NAMES.filter(
  (name) => name !== 'X-23Pass-Proxy-Engine',
);

/**
 * Faithful Node/Fetch implementation of the NGINX `auth_request` protocol used by
 * `nginx/nginx.conf.template` — for local development and automated tests
 * and Vitest end-to-end tests without requiring a native `nginx` binary on developer machines.
 */
export function createNginxAuthRequestProxy(options: LocalNginxProxyOptions) {
  const proxyEngine = options.proxyEngineLabel ?? 'local-nginx-sim+23pass-authd';

  return async function handleProxiedRequest(request: Request): Promise<Response> {
    const incomingUrl = new URL(request.url);
    const forwardedHost =
      (request.headers.get('X-Forwarded-Host') ?? '').split(',')[0]?.trim() || incomingUrl.host;
    const forwardedProto =
      (request.headers.get('X-Forwarded-Proto') ?? '').split(',')[0]?.trim() ||
      incomingUrl.protocol.replace(/:$/, '');
    const realIp = (request.headers.get('X-Real-IP') ?? '').trim() || '127.0.0.1';

    // 0. Health endpoints bypass auth_request (strip spoofed X-23Pass-* headers)
    if (incomingUrl.pathname === '/health' || incomingUrl.pathname === '/api/health') {
      const headers = new Headers(request.headers);
      for (const name of FORWARDED_AUTH_RESPONSE_HEADERS) {
        headers.set(name, '');
      }
      headers.set('X-23Pass-Decision', 'bypass_path');
      headers.set('X-23Pass-Route', incomingUrl.pathname);
      headers.set('X-23Pass-Proxy-Engine', proxyEngine);
      headers.set('X-Forwarded-Host', forwardedHost);
      headers.set('X-Forwarded-Proto', forwardedProto);
      const upstreamRes = await options.upstreamFetch(
        new Request(request.url, { method: request.method, headers }),
      );
      const outHeaders = new Headers(upstreamRes.headers);
      outHeaders.set('X-23Pass-Proxy-Engine', proxyEngine);
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: outHeaders,
      });
    }

    // 1. Direct route `/__23pass/callback` -> `23pass-authd`
    if (incomingUrl.pathname === '/__23pass/callback') {
      const cbHeaders = new Headers(request.headers);
      cbHeaders.set('Host', forwardedHost);
      cbHeaders.set('X-Forwarded-Host', forwardedHost);
      cbHeaders.set('X-Forwarded-Proto', forwardedProto);
      cbHeaders.set('X-Real-IP', realIp);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const bodyBytes = hasBody ? await request.arrayBuffer() : undefined;
      const cbReq = new Request(
        `http://127.0.0.1:2323${incomingUrl.pathname}${incomingUrl.search}`,
        {
          method: request.method,
          headers: cbHeaders,
          ...(bodyBytes !== undefined ? { body: bodyBytes } : {}),
        },
      );
      const cbRes = await options.sidecarFetch(cbReq);
      const outHeaders = new Headers(cbRes.headers);
      outHeaders.set('X-23Pass-Proxy-Engine', proxyEngine);
      return new Response(cbRes.body, {
        status: cbRes.status,
        statusText: cbRes.statusText,
        headers: outHeaders,
      });
    }

    // 2. Internal `auth_request` subrequest -> `http://127.0.0.1:2323/_23pass_auth_nginx`
    const subHeaders = new Headers(request.headers);
    subHeaders.delete('Content-Length');
    subHeaders.set('X-Original-URI', `${incomingUrl.pathname}${incomingUrl.search}`);
    subHeaders.set('X-Original-Method', request.method);
    subHeaders.set('Host', forwardedHost);
    subHeaders.set('X-Forwarded-Host', forwardedHost);
    subHeaders.set('X-Forwarded-Proto', forwardedProto);
    subHeaders.set('X-Real-IP', realIp);

    const authSubReq = new Request('http://127.0.0.1:2323/_23pass_auth_nginx', {
      method: 'GET',
      headers: subHeaders,
    });
    const authRes = await options.sidecarFetch(authSubReq);
    const setCookies =
      typeof authRes.headers.getSetCookie === 'function' ? authRes.headers.getSetCookie() : [];

    // Handle 401 (@pass23_challenge) and 403 (@pass23_forbidden) identically to nginx.conf.template
    if (authRes.status === 401) {
      const redirectUrl = (authRes.headers.get('X-23Pass-Redirect') ?? '').trim();
      const outHeaders = new Headers({
        'Cache-Control': 'no-store',
        'X-23Pass-Proxy-Engine': proxyEngine,
      });
      for (const sc of setCookies) outHeaders.append('Set-Cookie', sc);
      if (redirectUrl) {
        outHeaders.set('Location', redirectUrl);
        return new Response(null, { status: 302, headers: outHeaders });
      }
      outHeaders.set('Content-Type', 'application/json');
      return new Response(
        JSON.stringify({
          error: '23pass_verification_required',
          proxy: proxyEngine,
          message:
            'Blocked at NGINX auth_request by 23pass-authd. Verify once or pass X-23Pass-Token / Authorization: Bearer v2pqc.<token>.',
        }),
        { status: 401, headers: outHeaders },
      );
    }

    if (authRes.status === 403) {
      const outHeaders = new Headers({
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
        'X-23Pass-Proxy-Engine': proxyEngine,
      });
      for (const sc of setCookies) outHeaders.append('Set-Cookie', sc);
      return new Response(
        JSON.stringify({
          error: '23pass_access_denied',
          proxy: proxyEngine,
          message:
            'Blocked at NGINX auth_request (403 Forbidden) by 23pass-authd policy. Upstream never received this request.',
        }),
        { status: 403, headers: outHeaders },
      );
    }

    if (authRes.status < 200 || authRes.status >= 300) {
      return new Response(
        JSON.stringify({ error: 'auth_subrequest_error', status: authRes.status }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'X-23Pass-Proxy-Engine': proxyEngine,
          },
        },
      );
    }

    // 3. Allowed -> overwrite EVERY X-23Pass-* header with authoritative sidecar response headers
    const upstreamHeaders = new Headers(request.headers);
    upstreamHeaders.set('Host', forwardedHost);
    upstreamHeaders.set('X-Forwarded-Host', forwardedHost);
    upstreamHeaders.set('X-Forwarded-Proto', forwardedProto);
    upstreamHeaders.set('X-Real-IP', realIp);
    for (const name of FORWARDED_AUTH_RESPONSE_HEADERS) {
      upstreamHeaders.set(name, authRes.headers.get(name) ?? '');
    }
    upstreamHeaders.set('X-23Pass-Proxy-Engine', proxyEngine);

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const bodyBytes = hasBody ? await request.arrayBuffer() : undefined;
    const upstreamReq = new Request(request.url, {
      method: request.method,
      headers: upstreamHeaders,
      ...(bodyBytes !== undefined ? { body: bodyBytes } : {}),
    });
    const upstreamRes = await options.upstreamFetch(upstreamReq);
    const outHeaders = new Headers(upstreamRes.headers);
    for (const sc of setCookies) outHeaders.append('Set-Cookie', sc);
    outHeaders.set('X-23Pass-Proxy-Engine', proxyEngine);
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: outHeaders,
    });
  };
}
