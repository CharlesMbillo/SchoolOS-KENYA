/**
 * Authentication mode guard.
 *
 * The application currently has only a synthetic in-memory identity store.
 * No trusted OIDC verifier or persistent membership resolver is implemented.
 * Production must remain unavailable rather than accepting demo identities.
 */
export function isDemoAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production' && env.SCHOOL_OS_DEMO_AUTH === 'true';
}

export function assertProductionAuthenticationReady(
  env: NodeJS.ProcessEnv = process.env
): void {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Production startup blocked: trusted OIDC authentication adapter and persistent tenant-membership resolver are not implemented. Synthetic authentication is prohibited in production.'
    );
  }
}
