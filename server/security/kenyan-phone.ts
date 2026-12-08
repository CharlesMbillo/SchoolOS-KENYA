/**
 * Normalize Kenyan mobile numbers to E.164 for provider hand-off.
 * This validates the common Kenyan mobile prefixes only; it does not prove
 * ownership, reachability, allocation, or current carrier assignment.
 */
export function normalizeKenyanMobileNumber(input: string): string {
  const raw = input.trim();
  if (!raw) throw new Error('A mobile number is required.');

  const compact = raw.replace(/[\s().-]/g, '');
  let national: string;

  if (/^\+254\d+$/.test(compact)) {
    national = compact.slice(4);
  } else if (/^254\d+$/.test(compact)) {
    national = compact.slice(3);
  } else if (/^0\d+$/.test(compact)) {
    national = compact.slice(1);
  } else {
    throw new Error('Use a Kenyan mobile number beginning 07, 01, 254 or +254.');
  }

  if (!/^(?:7\d{8}|1\d{8})$/.test(national)) {
    throw new Error('The Kenyan mobile number must contain 9 digits after country code 254.');
  }

  return `+254${national}`;
}
