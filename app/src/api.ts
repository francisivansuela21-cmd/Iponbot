import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// --- secure storage (SecureStore sa phone, localStorage sa web preview) ---
export const storage = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (Platform.OS === 'web') return globalThis.localStorage?.setItem(key, value);
    return SecureStore.setItemAsync(key, value);
  },
  async remove(key: string) {
    if (Platform.OS === 'web') return globalThis.localStorage?.removeItem(key);
    return SecureStore.deleteItemAsync(key);
  },
};

export type Session = { server: string; token: string };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function normalizeServer(url: string) {
  let u = url.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
  return u;
}

export async function request<T = any>(session: Session | { server: string; token?: string }, path: string, opts: { method?: string; body?: any } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(session.server + '/api' + path, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(session.token ? { Authorization: 'Bearer ' + session.token } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status);
    return data as T;
  } catch (e: any) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(e?.name === 'AbortError' ? 'Walang sagot ang server (timeout).' : 'Hindi maabot ang server. I-check ang internet o ang server address.', 0);
  } finally {
    clearTimeout(timer);
  }
}

// --- types galing sa server ---
export type SymbolStatus = { symbol: string; text: string; bid?: number; ask?: number; spreadPips?: number; digits?: number };
export type Position = { id: string; symbol: string; type: string; volume: number; openPrice: number; currentPrice?: number; sl?: number; tp?: number; profit: number; time: string };
export type Order = { id: string; symbol: string; type: string; volume: number; openPrice: number; sl?: number; tp?: number; time: string };
export type Status = {
  running: boolean;
  broker: { mode: 'sim' | 'metaapi' | null; login: string | null; server: string | null; state: 'none' | 'connecting' | 'connected' | 'error'; error: string | null };
  account: { balance: number; equity: number; currency: string; login: string; server: string; broker: string } | null;
  today: { pl: number; closedPL: number; floatingPL: number; trades: number };
  stoppedToday: boolean;
  sessionOpen: boolean;
  symbols: SymbolStatus[];
  positions: Position[];
  orders: Order[];
  lastCycleAt: string | null;
  serverTime: string;
  metaapiReady: boolean;
};
export type Settings = Record<string, any> & { symbols: string[] };
export type BotEvent = { id: string; time: string; kind: string; message: string };
export type History = {
  trades: { id: string; symbol: string; side: string; volume: number; price: number; profit: number; time: string }[];
  daily: { day: string; pl: number; trades: number; wins: number }[];
};

export const money = (v: number | undefined | null) => {
  const n = Number(v || 0);
  return `${n >= 0 ? '+' : '-'}$${Math.abs(n).toFixed(2)}`;
};

export const phTime = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 8 * 3600000);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${m} ${h < 12 ? 'AM' : 'PM'}`;
};

export const phDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 8 * 3600000);
  const months = ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

export const fmtPrice = (symbol: string, v: number | undefined) =>
  v === undefined || v === null ? '-' : Number(v).toFixed(symbol.includes('JPY') ? 3 : symbol.startsWith('XAU') ? 2 : 5);
