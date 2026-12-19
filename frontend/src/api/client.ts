// ============================================================================
// StayNests HTTP API Client with JWT Interceptors
// ============================================================================

const configuredUrl = import.meta.env.VITE_API_URL;

export const API_BASE = (typeof window !== 'undefined' && (window.location.origin.includes(':8080') || window.location.origin.includes(':3000') || window.location.origin.includes(':5173')))
  ? '/api/v1'
  : (configuredUrl && !configuredUrl.includes('staynests.com')
      ? configuredUrl
      : 'https://staynest-6ylx.onrender.com/api/v1');

if (typeof window !== 'undefined') {
  console.log('[StayNests] Connected to Backend API:', API_BASE);
}

export interface ApiRequestOptions extends RequestInit {
  params?: Record<string, any>;
  timeoutMs?: number;
}

export async function apiClient<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
  const { params, headers, timeoutMs = 30000, ...customConfig } = options;

  let url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  if (params) {
    const query = Object.entries(params)
      .filter(([_, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    if (query) url += `${url.includes('?') ? '&' : '?'}${query}`;
  }

  const token = typeof window !== 'undefined' ? localStorage.getItem('staynest_token') : null;

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const controller = !customConfig.signal ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  const config: RequestInit = {
    ...customConfig,
    signal: customConfig.signal || controller?.signal,
    headers: {
      ...defaultHeaders,
      ...headers,
    },
  };

  let response: Response;
  try {
    response = await fetch(url, config);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (response.status === 401) {
    // Unauthorized: token might be expired
    if (typeof window !== 'undefined') {
      localStorage.removeItem('staynest_token');
      localStorage.removeItem('staynest_user');
    }
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data?.message || data?.error || `HTTP error ${response.status}`;
    throw new Error(errorMsg);
  }

  return data as T;
}

