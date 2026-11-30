import { getApiUrl } from './config';

async function request(path, options = {}) {
  const res = await fetch(`${getApiUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const userApi = {
  getSpots: () => request('/api/spots'),
  getSpot: (spotId) => request(`/api/spots/${encodeURIComponent(spotId)}`),
  assignSpot: (spotId, payload = {}) =>
    request(`/api/spots/${encodeURIComponent(spotId)}/assign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
