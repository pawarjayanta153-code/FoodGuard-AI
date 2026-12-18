const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
const TOKEN_KEY = 'foodguard_session_token';

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

async function readResponse(response) {
  const type = response.headers.get('content-type') || '';
  const body = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof body === 'object' && body?.error ? body.error : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, body);
  }
  return body;
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (getToken()) headers.set('Authorization', `Bearer ${getToken()}`);
  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, body });
  return readResponse(response);
}

export async function apiUpload(path, formData, method = 'POST') {
  const headers = new Headers();
  if (getToken()) headers.set('Authorization', `Bearer ${getToken()}`);
  const response = await fetch(`${API_BASE}${path}`, { method, headers, body: formData });
  return readResponse(response);
}
