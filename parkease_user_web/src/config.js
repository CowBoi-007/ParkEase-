const STORAGE_API_KEY = 'parkease_user_api_url';
const DEFAULT_API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export function getApiUrl() {
  const saved = localStorage.getItem(STORAGE_API_KEY);
  return (saved || DEFAULT_API_URL).replace(/\/+$/, '');
}

export function setApiUrl(url) {
  const clean = url.trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem(STORAGE_API_KEY, clean);
  else localStorage.removeItem(STORAGE_API_KEY);
}

export function resetApiUrl() {
  localStorage.removeItem(STORAGE_API_KEY);
}

export const DEFAULT_USER_CONFIG = {
  apiUrl: DEFAULT_API_URL,
};
