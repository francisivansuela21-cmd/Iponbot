import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, request, Session, Status, storage } from './src/api';
import { C } from './src/ui';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import AccountScreen from './src/screens/AccountScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import HistoryScreen from './src/screens/HistoryScreen';

type Tab = 'home' | 'history' | 'settings' | 'account';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'home', label: 'Home', icon: '🏠' },
  { key: 'history', label: 'History', icon: '📊' },
  { key: 'settings', label: 'Settings', icon: '⚙️' },
  { key: 'account', label: 'Account', icon: '👤' },
];

function Main() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [lastServer, setLastServer] = useState('');
  const [tab, setTab] = useState<Tab>('home');
  const [status, setStatus] = useState<Status | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  useEffect(() => {
    (async () => {
      const raw = await storage.get('session');
      const srv = await storage.get('lastServer');
      if (srv) setLastServer(srv);
      if (raw) {
        try {
          setSession(JSON.parse(raw));
        } catch {}
      }
      setReady(true);
    })();
  }, []);

  const logout = useCallback(async () => {
    const s = sessionRef.current;
    if (s) request(s, '/logout', { method: 'POST' }).catch(() => {});
    await storage.remove('session');
    setSession(null);
    setStatus(null);
    setTab('home');
  }, []);

  const refresh = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      setStatus(await request<Status>(s, '/status'));
      setStatusError(null);
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 401) return logout();
      setStatusError(e.message);
    }
  }, [logout]);

  // auto-refresh habang bukas ang app
  useEffect(() => {
    if (!session) return;
    refresh();
    let active = AppState.currentState === 'active';
    const id = setInterval(() => active && refresh(), 3000);
    const sub = AppState.addEventListener('change', (st) => {
      active = st === 'active';
      if (active) refresh();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [session, refresh]);

  const onLogin = async (s: Session) => {
    await storage.set('session', JSON.stringify(s));
    await storage.set('lastServer', s.server);
    setLastServer(s.server);
    setSession(s);
  };

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
        <StatusBar style="light" />
        <LoginScreen initialServer={lastServer} onLogin={onLogin} />
      </View>
    );
  }

  const title = TABS.find((t) => t.key === tab)!.label;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{tab === 'home' ? '🤖 IponBot' : title}</Text>
        {status?.broker.mode === 'sim' ? (
          <View style={{ backgroundColor: C.gold, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: '#2A1B00', fontWeight: '800', fontSize: 11 }}>SIMULATION</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'home' && <HomeScreen session={session} status={status} error={statusError} refresh={refresh} goConnect={() => setTab('account')} />}
        {tab === 'history' && <HistoryScreen session={session} />}
        {tab === 'settings' && <SettingsScreen session={session} />}
        {tab === 'account' && <AccountScreen session={session} status={status} refresh={refresh} onLogout={logout} />}
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, paddingBottom: insets.bottom }}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}>
            <Text style={{ fontSize: 20, opacity: tab === t.key ? 1 : 0.5 }}>{t.icon}</Text>
            <Text style={{ color: tab === t.key ? C.text : C.sub, fontSize: 11.5, fontWeight: '600', marginTop: 2 }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}
