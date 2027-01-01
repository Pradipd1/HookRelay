const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { params, headers, ...fetchOptions } = options;

  const url = new URL(`${API_URL}${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.append(key, String(value));
      }
    });
  }

  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const response = await fetch(url.toString(), {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export const api = {
  get: <T>(endpoint: string, params?: Record<string, string | number | boolean | undefined>) =>
    request<T>(endpoint, { method: 'GET', params }),

  post: <T>(endpoint: string, data?: unknown) =>
    request<T>(endpoint, { method: 'POST', body: JSON.stringify(data) }),

  patch: <T>(endpoint: string, data?: unknown) =>
    request<T>(endpoint, { method: 'PATCH', body: JSON.stringify(data) }),

  delete: <T>(endpoint: string) =>
    request<T>(endpoint, { method: 'DELETE' }),
};

export const authApi = {
  register: (email: string, password: string) =>
    api.post<{ user: any; accessToken: string; csrfToken: string }>('/api/auth/register', { email, password }),

  login: (email: string, password: string) =>
    api.post<{ user: any; accessToken: string; csrfToken: string }>('/api/auth/login', { email, password }),

  refresh: () =>
    api.post<{ accessToken: string; csrfToken: string }>('/api/auth/refresh'),

  logout: () =>
    api.post<{ message: string }>('/api/auth/logout'),

  me: () =>
    api.get<{ user: any }>('/api/auth/me'),

  csrf: () =>
    api.get<{ csrfToken: string }>('/api/auth/csrf'),
};

export const endpointsApi = {
  list: () =>
    api.get<{ data: any[] }>('/api/endpoints'),

  create: (data: { name: string; destinationUrl: string; verifySignature?: boolean; rateLimit?: number; rateLimitWindowMs?: number }) =>
    api.post<{ endpoint: any; secret: string }>('/api/endpoints', data),

  get: (id: string) =>
    api.get<{ endpoint: any }>(`/api/endpoints/${id}`),

  update: (id: string, data: Partial<{ name: string; destinationUrl: string; verifySignature: boolean; rateLimit: number; rateLimitWindowMs: number; paused: boolean }>) =>
    api.patch<{ endpoint: any }>(`/api/endpoints/${id}`, data),

  delete: (id: string) =>
    api.delete<{ message: string }>(`/api/endpoints/${id}`),

  getSecret: (id: string) =>
    api.get<{ secret: string }>(`/api/endpoints/${id}/secret`),

  rotateSecret: (id: string) =>
    api.post<{ secret: string }>(`/api/endpoints/${id}/rotate-secret`),
};

export const eventsApi = {
  list: (params?: { endpointId?: string; status?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/api/events', params),

  get: (id: string) =>
    api.get<{ event: any }>(`/api/events/${id}`),

  replay: (id: string) =>
    api.post<{ event: any }>(`/api/events/${id}/replay`),
};

export const statsApi = {
  get: () =>
    api.get<{ stats: any }>('/api/stats'),

  charts: (days?: number) =>
    api.get<{ charts: any }>('/api/stats/charts', { days: String(days || 7) }),
};