export interface RuntimeSecurityEnvironment {
  NODE_ENV?: string;
  SESSION_SECRET?: string;
  ENABLE_DEMO_AUTH?: string;
}

export function isProduction(env: RuntimeSecurityEnvironment): boolean {
  return env.NODE_ENV === 'production';
}

export function isPreview(env: RuntimeSecurityEnvironment): boolean {
  return env.NODE_ENV === 'preview';
}

/**
 * Synthetic personas are opt-in for local and preview demos only.
 * Production remains fail-closed and never permits demo authentication.
 */
export function isDemoAuthEnabled(
  env: RuntimeSecurityEnvironment = process.env,
): boolean {
  if (isProduction(env)) return false;
  return (isPreview(env) || env.NODE_ENV === 'development' || !env.NODE_ENV)
    && env.ENABLE_DEMO_AUTH === 'true';
}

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
  }
}

export function resolveSessionSecret(
  env: RuntimeSecurityEnvironment,
  ephemeralDevelopmentSecret: string,
): string {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) return env.SESSION_SECRET;
  if (isProduction(env)) {
    throw new Error('Production startup blocked: SESSION_SECRET must contain at least 32 characters.');
  }
  return ephemeralDevelopmentSecret;
}
