import * as SecureStore from 'expo-secure-store';

export const API_URL = 'https://mystoreasap.com/api/mobile';
const TOKEN_KEY = 'auth_token';

const STORE_KEY = 'store_id';

let token: string | null = null;
let storeId: string | null = null;
let onUnauthorized: () => void = () => {};

export const loadStoreId = async () => (storeId = await SecureStore.getItemAsync(STORE_KEY));
export const getStoreId = () => storeId;
export const saveStoreId = async (id: number | string) => { storeId = String(id); await SecureStore.setItemAsync(STORE_KEY, storeId); };
export const clearStoreId = async () => { storeId = null; await SecureStore.deleteItemAsync(STORE_KEY); };

export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
export const loadToken = async () => (token = await SecureStore.getItemAsync(TOKEN_KEY));
export const saveToken = async (t: string) => { token = t; await SecureStore.setItemAsync(TOKEN_KEY, t); };
export const clearToken = async () => { token = null; await clearStoreId(); await SecureStore.deleteItemAsync(TOKEN_KEY); };
export const hasToken = () => !!token;

export const SITE_URL = 'https://mystoreasap.com';
export const imageUrl = (p?: string | null) => (!p ? null : p.startsWith('http') ? p : `${SITE_URL}${p}`);

export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(storeId ? { 'X-Store-Id': storeId } : {}),
    },
    body: isForm ? (options.body as FormData) : options.body ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && token) onUnauthorized();
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Une erreur est survenue.');
  return json as T;
}

export interface Order {
  id: number; number: string; status: string; payment_status: string; customer: string;
  phone: string | null; total: number; items_count: number; created_at: string;
  whatsapp?: string | null; address?: string; subtotal?: number; shipping?: number; discount?: number;
  payment_method?: string; notes?: string | null;
  items?: { name: string; image?: string | null; quantity: number; price: number; variants: Record<string, string> | null }[];
}

export const STATUSES: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: '#f59e0b' },
  processing: { label: 'En préparation', color: '#3b82f6' },
  shipped: { label: 'Expédiée', color: '#8b5cf6' },
  completed: { label: 'Livrée', color: '#10b981' },
  cancelled: { label: 'Annulée', color: '#ef4444' },
};

export const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
