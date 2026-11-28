import type { ApiErrorShape } from '../types';

// Keep auth token strictly in memory — never localStorage or sessionStorage
let memoryAuthToken: string | null = null;

export function setMemoryAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getMemoryAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiClientError extends Error {
  status: number;
  apiError: ApiErrorShape;

  constructor(status: number, apiError: ApiErrorShape) {
    super(apiError.message);
    this.status = status;
    this.apiError = apiError;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const errShape: ApiErrorShape = data?.error ?? {
      code: `HTTP_${res.status}`,
      message: res.statusText || 'Request failed',
      correlationId: res.headers.get('x-correlation-id') || 'unknown',
    };
    throw new ApiClientError(res.status, errShape);
  }

  return data as T;
}

export function formatKes(amount: string | number): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (Number.isNaN(num)) return `KES ${amount}`;
  return `KES ${num.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUtcTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}
