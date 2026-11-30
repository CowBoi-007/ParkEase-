import { getApiUrl, getStoredToken } from './config';

let onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiUrl()}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && onUnauthorized && !path.startsWith('/api/auth/login')) {
    onUnauthorized();
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  login: (username, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request('/api/auth/me'),
  getSpots: ({ zone = 'All', status = 'all', q = '' } = {}) => {
    const params = new URLSearchParams();
    if (zone && zone !== 'All') params.set('zone', zone);
    if (status && status !== 'all') params.set('status', status);
    if (q) params.set('q', q);
    const qs = params.toString();
    return request(`/api/spots${qs ? `?${qs}` : ''}`);
  },
  assignSpot: (spotId, payload = {}) =>
    request(`/api/spots/${encodeURIComponent(spotId)}/assign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  freeSpot: (spotId) =>
    request(`/api/spots/${encodeURIComponent(spotId)}/free`, {
      method: 'POST',
    }),
  assignNext: (payload = {}) =>
    request('/api/spots/assign-next', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createSpot: (payload) =>
    request('/api/spots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSpot: (spotId) =>
    request(`/api/spots/${encodeURIComponent(spotId)}`, {
      method: 'DELETE',
    }),
  getActivity: () => request('/api/activity'),
  resetDemo: () =>
    request('/api/demo/reset', {
      method: 'POST',
    }),
};
