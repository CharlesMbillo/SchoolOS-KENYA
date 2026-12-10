export interface RuntimeSecurityEnvironment {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  SESSION_SECRET?: string;
  ENABLE_DEMO_AUTH?: string;
}

export function isProduction(env: RuntimeSecurityEnvironment): boolean {
  if (env.VERCEL_ENV) {
    return env.VERCEL_ENV === 'production';
  }
  return env.NODE_ENV === 'production';
}

/**
 * Synthetic personas are only for explicit non-production demos.
 * Default to the process environment so callers cannot accidentally skip the
 * configured policy by omitting the argument.
 */
export function isDemoAuthEnabled(
  env: RuntimeSecurityEnvironment = process.env,
): boolean {
  return !isProduction(env) && env.ENABLE_DEMO_AUTH === 'true';
}

/**
 * Production remains deliberately blocked until a trusted identity adapter is
 * supplied and wired into the request pipeline. An environment flag alone is
 * not proof that an identity provider has authenticated a subject.
 */
export function assertRuntimeSecurityConfig(
  env: RuntimeSecurityEnvironment,
  trustedIdentityAdapterConfigured: boolean,
): void {
  if (isProduction(env)) {
    if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
      throw new Error('Production startup blocked: SESSION_SECRET must contain at least 32 characters.');
    }
    if (env.ENABLE_DEMO_AUTH === 'true') {
      throw new Error('Production startup blocked: synthetic demo authentication must never be enabled.');
    }
    if (!trustedIdentityAdapterConfigured) {
      throw new Error('Production startup blocked: a trusted identity adapter is not configured.');
    }
    throw new Error('Production startup blocked: persistent domain repositories are not implemented; the application still uses synthetic in-memory data.');
  }
}

export function resolveSessionSecret(
  env: RuntimeSecurityEnvironment,
  ephemeralDevelopmentSecret: string,
): string {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) {
    return env.SESSION_SECRET;
  }
  if (isProduction(env)) {
    throw new Error('Production startup blocked: SESSION_SECRET must contain at least 32 characters.');
  }
  return ephemeralDevelopmentSecret;
}
