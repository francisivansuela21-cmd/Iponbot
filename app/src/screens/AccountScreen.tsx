import React, { useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { request, Session, Status } from '../api';
import { Button, C, Card, ErrorBox, Field, Sub, Title } from '../ui';

export default function AccountScreen({ session, status, refresh, onLogout }: { session: Session; status: Status | null; refresh: () => Promise<void>; onLogout: () => void }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const call = async (key: string, path: string, body?: any) => {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await request(session, path, { method: 'POST', body });
      await refresh();
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const connectExness = async () => {
    if (await call('exness', '/broker/exness', { login: login.trim(), password, server: server.trim() })) {
      setPassword('');
      setInfo('Kinokonekta na. Puwedeng umabot ng 1–3 minuto. Tingnan sa Home ang status.');
    }
  };

  const disconnect = () => {
    const go = () => call('disc', '/broker/disconnect');
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Tanggalin ang account sa app? Hihinto ang bot.')) go();
    } else {
      Alert.alert('Tanggalin ang account?', 'Hihinto ang bot at tatanggalin ang koneksyon sa account.', [
        { text: 'Hindi', style: 'cancel' },
        { text: 'Oo', style: 'destructive', onPress: go },
      ]);
    }
  };

  const b = status?.broker;
  const hasBroker = b && b.mode;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <ErrorBox message={error} />
      {info ? (
        <Card style={{ borderColor: C.green }}>
          <Sub style={{ color: C.text }}>{info}</Sub>
        </Card>
      ) : null}

      {hasBroker ? (
        <Card>
          <Title>Naka-connect na account</Title>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>{b!.mode === 'sim' ? 'SIMULATION ($50 na pekeng pera)' : `Exness MT5 • ${b!.login}`}</Text>
          <Sub>
            Server: {b!.server} • Status: {b!.state === 'connected' ? '✅ connected' : b!.state === 'connecting' ? '⏳ kinokonekta' : '❌ ' + (b!.error || b!.state)}
          </Sub>
          <Button title="Tanggalin ang account" outline color={C.red} onPress={disconnect} loading={busy === 'disc'} style={{ marginTop: 14 }} />
        </Card>
      ) : (
        <>
          <Card>
            <Title>🧪 Subukan muna: Simulation</Title>
            <Sub>Pekeng presyo at pekeng $50 para makita mo kung paano gumagana ang bot. Walang totoong pera.</Sub>
            <Button title="Gamitin ang Simulation" color={C.gold} onPress={() => call('sim', '/broker/sim')} loading={busy === 'sim'} style={{ marginTop: 12 }} />
          </Card>

          <Card>
            <Title>🏦 I-connect ang Exness (MT5)</Title>
            {!status?.metaapiReady ? (
              <Sub style={{ color: C.gold, marginBottom: 10 }}>Kailangan munang ilagay ang METAAPI_TOKEN sa server bago maka-connect sa Exness.</Sub>
            ) : null}
            <Sub style={{ marginBottom: 12 }}>Makikita ito sa Exness Personal Area → My Accounts → (account) → Account information. Gumamit muna ng DEMO account.</Sub>
            <Field label="MT5 Login (account number)" value={login} onChangeText={setLogin} keyboardType="number-pad" placeholder="hal. 12345678" />
            <Field label="Trading password" value={password} onChangeText={setPassword} secureTextEntry placeholder="MT5 trading password" hint="Hindi ito sine-save ng IponBot server. Ipinapasa lang sa MetaApi para makakonekta." />
            <Field label="Server" value={server} onChangeText={setServer} placeholder="hal. Exness-MT5Trial8" />
            <Button title="I-connect" onPress={connectExness} loading={busy === 'exness'} disabled={!status?.metaapiReady} />
          </Card>
        </>
      )}

      <Card>
        <Title>App</Title>
        <Sub>Server: {session.server}</Sub>
        <Button title="Mag-logout" outline color={C.sub} onPress={onLogout} style={{ marginTop: 12 }} />
      </Card>
      <View style={{ height: 8 }} />
      <Sub style={{ textAlign: 'center' }}>IponBot v1.0 • Walang bot na garantisadong kumikita. Pera lang na kaya mong mawala ang ilagay.</Sub>
    </ScrollView>
  );
}
