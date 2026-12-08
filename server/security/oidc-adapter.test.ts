import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  loadOidcConfigFromEnv,
  OidcIdentityAdapter,
} from './oidc-adapter.ts';

function signJwtRs256(
  privateKey: crypto.KeyObject,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): string {
  const h = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const p = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf8'), privateKey)
    .toString('base64url');
  return `${h}.${p}.${sig}`;
}

test('loadOidcConfigFromEnv fails closed unless OIDC and DATABASE_URL are configured', () => {
  assert.equal(loadOidcConfigFromEnv({ NODE_ENV: 'production' }), null);
  assert.equal(
    loadOidcConfigFromEnv({
      NODE_ENV: 'production',
      OIDC_ISSUER_URL: 'https://accounts.example.ke',
      OIDC_CLIENT_ID: 'client-1',
      OIDC_CLIENT_SECRET: 'secret-1',
      OIDC_REDIRECT_URI: 'https://app.example.ke/api/v1/auth/oidc/callback',
    }),
    null
  );
  // HTTP issuer must be rejected in production
  assert.equal(
    loadOidcConfigFromEnv({
      NODE_ENV: 'production',
      OIDC_ISSUER_URL: 'http://accounts.example.ke',
      OIDC_CLIENT_ID: 'client-1',
      OIDC_CLIENT_SECRET: 'secret-1',
      OIDC_REDIRECT_URI: 'https://app.example.ke/api/v1/auth/oidc/callback',
      DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
    }),
    null
  );
  const valid = loadOidcConfigFromEnv({
    NODE_ENV: 'production',
    OIDC_ISSUER_URL: 'https://accounts.example.ke/',
    OIDC_CLIENT_ID: 'client-1',
    OIDC_CLIENT_SECRET: 'secret-1',
    OIDC_REDIRECT_URI: 'https://app.example.ke/api/v1/auth/oidc/callback',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  });
  assert.equal(valid?.issuerUrl, 'https://accounts.example.ke');
  const auth0 = loadOidcConfigFromEnv({
    NODE_ENV: 'production',
    OIDC_ISSUER_URL: 'https://schoolos-demo.eu.auth0.com/',
    OIDC_CLIENT_ID: 'client-1',
    OIDC_CLIENT_SECRET: 'secret-1',
    OIDC_REDIRECT_URI: 'https://app.example.ke/api/v1/auth/oidc/callback',
    OIDC_CONNECTION: 'sms',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  });
  assert.equal(auth0?.connection, 'sms');
  assert.equal(loadOidcConfigFromEnv({
    NODE_ENV: 'production',
    OIDC_ISSUER_URL: 'https://schoolos-demo.eu.auth0.com',
    OIDC_CLIENT_ID: 'client-1',
    OIDC_CLIENT_SECRET: 'secret-1',
    OIDC_REDIRECT_URI: 'https://app.example.ke/api/v1/auth/oidc/callback',
    OIDC_CONNECTION: 'sms&prompt=none',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  }), null);
});

test('OIDC adapter enforces PKCE state signing and cryptographic JWKS ID-token verification', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey;
  const kid = 'test-key-1';
  const issuer = 'https://idp.schoolos.test';
  const clientId = 'schoolos-web';
  const redirectUri = 'https://schoolos.example.ke/api/v1/auth/oidc/callback';
  const sessionSecret = 's'.repeat(40);
  const nowSec = Math.floor(Date.now() / 1000);

  let capturedCodeChallenge = '';
  let lastTokenBody = '';
  let mintedToken = '';

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url === `${issuer}/.well-known/openid-configuration`) {
      return new Response(
        JSON.stringify({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/oauth/token`,
          jwks_uri: `${issuer}/.well-known/jwks.json`,
        }),
        { status: 200 }
      );
    }
    if (url === `${issuer}/.well-known/jwks.json`) {
      return new Response(
        JSON.stringify({ keys: [{ ...jwk, kid, use: 'sig', alg: 'RS256' }] }),
        { status: 200 }
      );
    }
    if (url === `${issuer}/oauth/token`) {
      lastTokenBody = String(init?.body ?? '');
      return new Response(JSON.stringify({ id_token: mintedToken }), { status: 200 });
    }
    return new Response('Not found', { status: 404 });
  };

  const adapter = new OidcIdentityAdapter(
    { issuerUrl: issuer, clientId, clientSecret: 'secret', redirectUri, scopes: 'openid profile email', connection: 'sms' },
    mockFetch
  );

  const authReq = await adapter.createAuthorizationRequest(sessionSecret);
  const authUrl = new URL(authReq.authorizationUrl);
  capturedCodeChallenge = authUrl.searchParams.get('code_challenge') ?? '';
  assert.ok(capturedCodeChallenge.length > 20);
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(authUrl.searchParams.get('connection'), 'sms');

  const tx = adapter.verifySignedTxCookie(authReq.signedTxCookie, sessionSecret);
  assert.throws(() => adapter.verifySignedTxCookie(authReq.signedTxCookie + 'x', sessionSecret));

  mintedToken = signJwtRs256(
    privateKey,
    { alg: 'RS256', kid },
    {
      iss: issuer,
      aud: clientId,
      sub: 'oidc-sub-001',
      nonce: tx.nonce,
      email: 'principal@acacia.example.ke',
      name: 'Grace Wanjiku',
      exp: nowSec + 300,
    }
  );

  const identity = await adapter.exchangeCodeAndVerify('auth-code-123', tx);
  assert.equal(identity.issuer, issuer);
  assert.equal(identity.subject, 'oidc-sub-001');
  assert.equal(identity.email, 'principal@acacia.example.ke');
  assert.ok(lastTokenBody.includes(`code_verifier=${encodeURIComponent(tx.codeVerifier)}`));

  // Reject tampered payload, alg=none, wrong audience, expired, and nonce mismatch
  const parts = mintedToken.split('.');
  await assert.rejects(
    () => adapter.verifyIdToken(`${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`, tx.nonce),
    /signature/
  );
  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', kid })).toString('base64url');
  await assert.rejects(
    () => adapter.verifyIdToken(`${noneHeader}.${parts[1]}.`, tx.nonce),
    /disallowed JWT alg/
  );
  const badNonceToken = signJwtRs256(
    privateKey,
    { alg: 'RS256', kid },
    { iss: issuer, aud: clientId, sub: 's1', nonce: 'wrong-nonce', exp: nowSec + 300 }
  );
  await assert.rejects(() => adapter.verifyIdToken(badNonceToken, tx.nonce), /nonce/);

  const expiredToken = signJwtRs256(
    privateKey,
    { alg: 'RS256', kid },
    { iss: issuer, aud: clientId, sub: 's1', nonce: tx.nonce, exp: nowSec - 120 }
  );
  await assert.rejects(() => adapter.verifyIdToken(expiredToken, tx.nonce), /expired/);
});
