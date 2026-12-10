import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertRuntimeSecurityConfig,
  isDemoAuthEnabled,
  isProduction,
  resolveSessionSecret,
} from './auth-policy.ts';

test('synthetic authentication is opt-in outside production', () => {
  assert.equal(isDemoAuthEnabled({ NODE_ENV: 'development' }), false);
  assert.equal(isDemoAuthEnabled({ NODE_ENV: 'development', ENABLE_DEMO_AUTH: 'true' }), true);
});

test('Vercel Preview can opt into synthetic authentication without weakening production', () => {
  const previewEnv = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    ENABLE_DEMO_AUTH: 'true',
  };

  assert.equal(isProduction(previewEnv), false);
  assert.equal(isDemoAuthEnabled(previewEnv), true);
  assert.doesNotThrow(() => assertRuntimeSecurityConfig(previewEnv, false));

  const productionEnv = {
    NODE_ENV: 'development',
    VERCEL_ENV: 'production',
    SESSION_SECRET: 's'.repeat(40),
    ENABLE_DEMO_AUTH: 'true',
  };
  assert.equal(isProduction(productionEnv), true);
  assert.equal(isDemoAuthEnabled(productionEnv), false);
  assert.throws(
    () => assertRuntimeSecurityConfig(productionEnv, true),
    /synthetic demo authentication/,
  );
});

test('synthetic authentication cannot be enabled in production', () => {
  assert.equal(isDemoAuthEnabled({ NODE_ENV: 'production', ENABLE_DEMO_AUTH: 'true' }), false);
  assert.throws(
    () => assertRuntimeSecurityConfig(
      { NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(40), ENABLE_DEMO_AUTH: 'true' },
      true,
    ),
    /synthetic demo authentication/,
  );
});

test('production rejects missing or short session secrets', () => {
  assert.throws(() => resolveSessionSecret({ NODE_ENV: 'production' }, 'ephemeral'), /SESSION_SECRET/);
  assert.throws(
    () => assertRuntimeSecurityConfig({ NODE_ENV: 'production', SESSION_SECRET: 'short' }, true),
    /SESSION_SECRET/,
  );
});

test('production remains blocked until a trusted adapter is supplied', () => {
  assert.throws(
    () => assertRuntimeSecurityConfig({ NODE_ENV: 'production', SESSION_SECRET: 's'.repeat(40) }, false),
    /trusted identity adapter/,
  );
  assert.throws(
    () => assertRuntimeSecurityConfig({ NODE_ENV: 'production', SESSION_SECRET: 's'.repeat(40) }, true),
    /persistent domain repositories are not implemented/,
  );
});

test('development may use an ephemeral secret but configured strong secrets win', () => {
  assert.equal(resolveSessionSecret({ NODE_ENV: 'development' }, 'ephemeral'), 'ephemeral');
  assert.equal(resolveSessionSecret({ SESSION_SECRET: 's'.repeat(32) }, 'ephemeral'), 's'.repeat(32));
});
