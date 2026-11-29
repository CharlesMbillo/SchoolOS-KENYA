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

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path) || !API_BASE_URL) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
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

  const res = await fetch(resolveApiUrl(path), {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const errShape: ApiErrorShape = data?.error ?? {
      code: res.status === 404 ? 'API_BACKEND_NOT_FOUND' : `HTTP_${res.status}`,
      message:
        res.status === 404
          ? `Backend API endpoint ${path} was not found (HTTP 404). Ensure the Express server is running or set VITE_API_BASE_URL.`
          : res.statusText
            ? `HTTP ${res.status} (${res.statusText})`
            : `HTTP ${res.status} error while calling ${path}`,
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
