const STORAGE_API_KEY = 'parkease_admin_api_url';
const STORAGE_USER_APP_KEY = 'parkease_admin_user_app_url';
const STORAGE_TOKEN_KEY = 'parkease_admin_token';

const DEFAULT_API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const DEFAULT_USER_APP_URL = (import.meta.env.VITE_USER_APP_URL || 'http://localhost:5174').replace(/\/+$/, '');

export function getApiUrl() {
  const saved = localStorage.getItem(STORAGE_API_KEY);
  return (saved || DEFAULT_API_URL).replace(/\/+$/, '');
}

export function getUserAppUrl() {
  const saved = localStorage.getItem(STORAGE_USER_APP_KEY);
  return (saved || DEFAULT_USER_APP_URL).replace(/\/+$/, '');
}

export function setRuntimeConfig({ apiUrl, userAppUrl }) {
  if (apiUrl !== undefined) {
    const clean = apiUrl.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(STORAGE_API_KEY, clean);
    else localStorage.removeItem(STORAGE_API_KEY);
  }
  if (userAppUrl !== undefined) {
    const clean = userAppUrl.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(STORAGE_USER_APP_KEY, clean);
    else localStorage.removeItem(STORAGE_USER_APP_KEY);
  }
}

export function resetRuntimeConfig() {
  localStorage.removeItem(STORAGE_API_KEY);
  localStorage.removeItem(STORAGE_USER_APP_KEY);
}

export function getStoredToken() {
  return localStorage.getItem(STORAGE_TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(STORAGE_TOKEN_KEY, token);
  else localStorage.removeItem(STORAGE_TOKEN_KEY);
}

export const DEFAULT_CONFIG = {
  apiUrl: DEFAULT_API_URL,
  userAppUrl: DEFAULT_USER_APP_URL,
};
