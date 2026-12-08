import crypto from 'node:crypto';

export interface OidcConfig {
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  /** Optional provider-specific authorize parameter; Auth0 SMS passwordless uses `sms`. */
  connection?: string;
}

export interface OidcDiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

export interface OidcJwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty: string;
}

export interface VerifiedOidcIdentity {
  issuer: string;
  subject: string;
  email?: string;
  name?: string;
}

export interface OidcTxState {
  state: string;
  nonce: string;
  codeVerifier: string;
  exp: number;
}

const ALLOWED_JWT_ALGS = new Set(['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256']);

function isValidHttpUrl(raw: string | undefined, requireHttps: boolean): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (requireHttps) return parsed.protocol === 'https:';
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadOidcConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): OidcConfig | null {
  const isProd = env.NODE_ENV === 'production';
  const issuerUrl = env.OIDC_ISSUER_URL?.trim();
  const clientId = env.OIDC_CLIENT_ID?.trim();
  const clientSecret = env.OIDC_CLIENT_SECRET?.trim();
  const redirectUri = env.OIDC_REDIRECT_URI?.trim();
  const databaseUrl = env.DATABASE_URL?.trim();
  const connection = env.OIDC_CONNECTION?.trim();

  if (!issuerUrl || !clientId || !clientSecret || !redirectUri || !databaseUrl) {
    return null;
  }
  if (connection && !/^[a-z0-9_-]{1,64}$/i.test(connection)) return null;
  if (!isValidHttpUrl(issuerUrl, isProd) || !isValidHttpUrl(redirectUri, isProd)) {
    return null;
  }

  return {
    issuerUrl: issuerUrl.replace(/\/+$/, ''),
    clientId,
    clientSecret,
    redirectUri,
    scopes: env.OIDC_SCOPES?.trim() || 'openid profile email',
    ...(connection ? { connection } : {}),
  };
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function parseJsonBase64Url<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

function getSignatureVerifierOptions(alg: string): {
  nodeAlg: string;
  padding?: number;
  dsaEncoding?: 'ieee-p1363';
} {
  switch (alg) {
    case 'RS256':
      return { nodeAlg: 'RSA-SHA256' };
    case 'RS384':
      return { nodeAlg: 'RSA-SHA384' };
    case 'RS512':
      return { nodeAlg: 'RSA-SHA512' };
    case 'PS256':
      return { nodeAlg: 'RSA-SHA256', padding: crypto.constants.RSA_PKCS1_PSS_PADDING };
    case 'ES256':
      return { nodeAlg: 'SHA256', dsaEncoding: 'ieee-p1363' };
    case 'ES384':
      return { nodeAlg: 'SHA384', dsaEncoding: 'ieee-p1363' };
    case 'ES512':
      return { nodeAlg: 'SHA512', dsaEncoding: 'ieee-p1363' };
    default:
      throw new Error(`Unsupported OIDC ID token algorithm: ${alg}`);
  }
}

export class OidcIdentityAdapter {
  private readonly config: OidcConfig;
  private readonly fetchImpl: typeof fetch;
  private discoveryCache: { doc: OidcDiscoveryDocument; expiresAt: number } | null = null;
  private jwksCache: { keys: OidcJwk[]; expiresAt: number } | null = null;

  constructor(config: OidcConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async getDiscovery(): Promise<OidcDiscoveryDocument> {
    if (this.discoveryCache && Date.now() < this.discoveryCache.expiresAt) {
      return this.discoveryCache.doc;
    }
    const url = `${this.config.issuerUrl}/.well-known/openid-configuration`;
    const res = await this.fetchImpl(url);
    if (!res.ok) {
      throw new Error(`OIDC discovery failed (${res.status}) at ${url}`);
    }
    const doc = (await res.json()) as Partial<OidcDiscoveryDocument>;
    if (!doc.issuer || !doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) {
      throw new Error('Invalid OIDC discovery document: missing required endpoints.');
    }
    if (doc.issuer.replace(/\/+$/, '') !== this.config.issuerUrl) {
      throw new Error(`OIDC discovery issuer mismatch: expected ${this.config.issuerUrl}, got ${doc.issuer}`);
    }
    const normalized: OidcDiscoveryDocument = {
      issuer: doc.issuer.replace(/\/+$/, ''),
      authorization_endpoint: doc.authorization_endpoint,
      token_endpoint: doc.token_endpoint,
      jwks_uri: doc.jwks_uri,
    };
    this.discoveryCache = { doc: normalized, expiresAt: Date.now() + 10 * 60 * 1000 };
    return normalized;
  }

  async getJwks(forceRefresh = false): Promise<OidcJwk[]> {
    if (!forceRefresh && this.jwksCache && Date.now() < this.jwksCache.expiresAt) {
      return this.jwksCache.keys;
    }
    const discovery = await this.getDiscovery();
    const res = await this.fetchImpl(discovery.jwks_uri);
    if (!res.ok) {
      throw new Error(`OIDC JWKS fetch failed (${res.status})`);
    }
    const body = (await res.json()) as { keys?: OidcJwk[] };
    if (!Array.isArray(body.keys) || body.keys.length === 0) {
      throw new Error('OIDC JWKS response contained no signing keys.');
    }
    this.jwksCache = { keys: body.keys, expiresAt: Date.now() + 10 * 60 * 1000 };
    return body.keys;
  }

  async createAuthorizationRequest(sessionSecret: string): Promise<{
    authorizationUrl: string;
    signedTxCookie: string;
  }> {
    const discovery = await this.getDiscovery();
    const state = crypto.randomBytes(24).toString('base64url');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const tx: OidcTxState = {
      state,
      nonce,
      codeVerifier,
      exp: Date.now() + 10 * 60 * 1000,
    };
    const body = toBase64Url(JSON.stringify(tx));
    const sig = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');

    const url = new URL(discovery.authorization_endpoint);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', this.config.redirectUri);
    url.searchParams.set('scope', this.config.scopes);
    if (this.config.connection) {
      url.searchParams.set('connection', this.config.connection);
    }
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', nonce);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');

    return {
      authorizationUrl: url.toString(),
      signedTxCookie: `${body}.${sig}`,
    };
  }

  verifySignedTxCookie(signedCookie: string, sessionSecret: string): OidcTxState {
    const parts = signedCookie.split('.');
    if (parts.length !== 2) {
      throw new Error('Malformed OIDC transaction state cookie.');
    }
    const [body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new Error('Invalid OIDC transaction cookie signature.');
    }
    const tx = parseJsonBase64Url<OidcTxState>(body);
    if (!tx.state || !tx.nonce || !tx.codeVerifier || Date.now() > tx.exp) {
      throw new Error('OIDC transaction state expired or incomplete.');
    }
    return tx;
  }

  async exchangeCodeAndVerify(
    code: string,
    tx: OidcTxState,
    nowMs = Date.now()
  ): Promise<VerifiedOidcIdentity> {
    const discovery = await this.getDiscovery();
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.config.redirectUri,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code_verifier: tx.codeVerifier,
    });
    const tokenRes = await this.fetchImpl(discovery.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!tokenRes.ok) {
      throw new Error(`OIDC token exchange failed (${tokenRes.status}).`);
    }
    const tokenBody = (await tokenRes.json()) as { id_token?: string };
    if (!tokenBody.id_token) {
      throw new Error('OIDC token response did not include an id_token.');
    }
    return this.verifyIdToken(tokenBody.id_token, tx.nonce, nowMs);
  }

  async verifyIdToken(
    idToken: string,
    expectedNonce: string,
    nowMs = Date.now()
  ): Promise<VerifiedOidcIdentity> {
    const segments = idToken.split('.');
    if (segments.length !== 3) {
      throw new Error('Malformed JWT id_token.');
    }
    const [headerB64, payloadB64, sigB64] = segments;
    const header = parseJsonBase64Url<{ alg?: string; kid?: string }>(headerB64);
    if (!header.alg || !ALLOWED_JWT_ALGS.has(header.alg)) {
      throw new Error(`Rejected disallowed JWT alg: ${header.alg ?? 'missing'}`);
    }

    let jwks = await this.getJwks(false);
    let jwk = jwks.find((k) => (!header.kid || k.kid === header.kid) && (!k.use || k.use === 'sig'));
    if (!jwk && header.kid) {
      jwks = await this.getJwks(true);
      jwk = jwks.find((k) => k.kid === header.kid && (!k.use || k.use === 'sig'));
    }
    if (!jwk) {
      throw new Error('No matching signing key found in OIDC JWKS.');
    }

    const keyObj = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const opts = getSignatureVerifierOptions(header.alg);
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = Buffer.from(sigB64, 'base64url');
    const validSig = crypto.verify(
      opts.nodeAlg,
      signingInput,
      {
        key: keyObj,
        ...(opts.padding ? { padding: opts.padding } : {}),
        ...(opts.dsaEncoding ? { dsaEncoding: opts.dsaEncoding } : {}),
      },
      signature
    );
    if (!validSig) {
      throw new Error('Invalid OIDC id_token cryptographic signature.');
    }

    const claims = parseJsonBase64Url<{
      iss?: string;
      aud?: string | string[];
      sub?: string;
      exp?: number;
      nbf?: number;
      nonce?: string;
      email?: string;
      name?: string;
    }>(payloadB64);

    if (!claims.iss || claims.iss.replace(/\/+$/, '') !== this.config.issuerUrl) {
      throw new Error(`OIDC id_token issuer mismatch: ${claims.iss ?? 'missing'}`);
    }
    const audList = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
    if (!audList.includes(this.config.clientId)) {
      throw new Error('OIDC id_token audience mismatch.');
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (typeof claims.exp !== 'number' || claims.exp <= nowSec - 30) {
      throw new Error('OIDC id_token is expired.');
    }
    if (typeof claims.nbf === 'number' && claims.nbf > nowSec + 60) {
      throw new Error('OIDC id_token is not yet valid (nbf).');
    }
    if (!claims.nonce || claims.nonce !== expectedNonce) {
      throw new Error('OIDC id_token nonce mismatch.');
    }
    if (!claims.sub || typeof claims.sub !== 'string') {
      throw new Error('OIDC id_token missing subject (sub).');
    }

    return {
      issuer: this.config.issuerUrl,
      subject: claims.sub,
      email: claims.email,
      name: claims.name,
    };
  }
}
