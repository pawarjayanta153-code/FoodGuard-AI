import * as SecureStore from 'expo-secure-store';

export const BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:5001').replace(/\/$/, '');
const TOKEN_KEY = 'foodguard_access_token';
let tokenCache = null;

export function imageUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function getToken() {
  if (tokenCache !== null) return tokenCache;
  tokenCache = await SecureStore.getItemAsync(TOKEN_KEY);
  return tokenCache;
}

export async function saveToken(token) {
  tokenCache = token || null;
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function api(path, options = {}) {
  if (!BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to a FoodGuard API address reachable by this device.');
  const headers = new Headers(options.headers || {});
  const token = await getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }
  const response = await fetch(`${BASE_URL}${path}`, { ...options, headers, body });
  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(typeof data === 'object' && data?.error ? data.error : `Request failed (${response.status}).`);
  return data;
}

export async function upload(path, formData, method = 'POST') {
  const headers = new Headers();
  const token = await getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${BASE_URL}${path}`, { method, headers, body: formData });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || `Upload failed (${response.status}).`);
  return data;
}
