import test from 'node:test';
import assert from 'node:assert/strict';
import { assertProductionAuthenticationReady, isDemoAuthEnabled } from './policy.ts';

test('demo authentication requires an explicit non-production opt-in', () => {
  assert.equal(isDemoAuthEnabled({ NODE_ENV: 'development' } as NodeJS.ProcessEnv), false);
  assert.equal(isDemoAuthEnabled({
    NODE_ENV: 'development',
    SCHOOL_OS_DEMO_AUTH: 'true',
  } as NodeJS.ProcessEnv), true);
});

test('demo authentication cannot be enabled in production', () => {
  assert.equal(isDemoAuthEnabled({
    NODE_ENV: 'production',
    SCHOOL_OS_DEMO_AUTH: 'true',
  } as NodeJS.ProcessEnv), false);
});

test('production startup fails closed until a trusted identity adapter exists', () => {
  assert.throws(
    () => assertProductionAuthenticationReady({ NODE_ENV: 'production' } as NodeJS.ProcessEnv),
    /Production startup blocked/
  );
  assert.doesNotThrow(() =>
    assertProductionAuthenticationReady({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)
  );
});
