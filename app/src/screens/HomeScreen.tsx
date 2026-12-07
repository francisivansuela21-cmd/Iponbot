import React, { useState } from 'react';
import { Alert, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import { fmtPrice, money, request, Session, Status } from '../api';
import { Button, C, Card, ErrorBox, plColor, Row, Sub, Title } from '../ui';

function confirm(title: string, msg: string, ok: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${msg}`)) ok();
    return;
  }
  Alert.alert(title, msg, [{ text: 'Hindi', style: 'cancel' }, { text: 'Oo', style: 'destructive', onPress: ok }]);
}

export default function HomeScreen({ session, status, error, refresh, goConnect }: { session: Session; status: Status | null; error: string | null; refresh: () => Promise<void>; goConnect: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (path: string) => {
    setBusy(path);
    setActionError(null);
    try {
      await request(session, path, { method: 'POST' });
      await refresh();
    } catch (e: any) {
      setActionError(e.message);
    } finally {
      setBusy(null);
    }
  };

  if (!status) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <ErrorBox message={error} />
        <Sub>Kinukuha ang status ng bot...</Sub>
      </ScrollView>
    );
  }

  const b = status.broker;
  const connected = b.state === 'connected';
  const t = status.today;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={C.sub} />}>
      <ErrorBox message={error || actionError} />

      {/* Broker */}
      {!connected ? (
        <Card style={{ borderColor: b.state === 'error' ? C.red : C.gold }}>
          <Title>{b.state === 'connecting' ? '⏳ Kinokonekta ang account...' : '🔌 Walang naka-connect na account'}</Title>
          <Sub>{b.state === 'connecting' ? 'Puwedeng umabot ng 1–3 minuto sa unang pag-connect.' : b.error || 'I-connect ang Exness account mo, o subukan muna ang Simulation.'}</Sub>
          {b.state !== 'connecting' && <Button title="I-connect ang account" onPress={goConnect} style={{ marginTop: 12 }} />}
        </Card>
      ) : (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <Sub>{b.mode === 'sim' ? 'SIMULATION (pekeng pera)' : `Exness • ${b.login}`}</Sub>
              <Text style={{ color: C.text, fontSize: 26, fontWeight: '800', marginTop: 2 }}>${(status.account?.equity ?? 0).toFixed(2)}</Text>
              <Sub>Balance: ${(status.account?.balance ?? 0).toFixed(2)}</Sub>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Sub>Ngayong araw</Sub>
              <Text style={{ color: plColor(t.pl), fontSize: 24, fontWeight: '800', marginTop: 2 }}>{money(t.pl)}</Text>
              <Sub>{t.trades} trade{t.trades === 1 ? '' : 's'}</Sub>
            </View>
          </Row>
        </Card>
      )}

      {/* Start / Stop */}
      {connected && (
        <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: status.running ? C.green : C.sub, marginBottom: 8 }} />
          <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }}>{status.running ? (status.stoppedToday ? 'TAPOS NA NGAYONG ARAW' : 'NAKA-ON ANG BOT') : 'NAKA-OFF ANG BOT'}</Text>
          <Sub style={{ marginTop: 4, textAlign: 'center' }}>
            {status.running
              ? status.stoppedToday
                ? 'Naabot ang daily target o max loss. Babalik bukas.'
                : status.sessionOpen
                  ? 'Bukas ang trading hours. Naghahanap ng entry.'
                  : 'Sarado ang trading hours. Maghihintay ang bot.'
              : 'Pindutin ang START para magsimula.'}
          </Sub>
          <Button
            title={status.running ? '■  STOP' : '▶  START'}
            color={status.running ? C.red : C.green}
            onPress={() => act(status.running ? '/stop' : '/start')}
            loading={busy === '/start' || busy === '/stop'}
            style={{ marginTop: 16, alignSelf: 'stretch', paddingVertical: 18 }}
          />
        </Card>
      )}

      {/* Open trades */}
      {connected && (
        <Card>
          <Title>Open trades</Title>
          {status.positions.length === 0 ? <Sub>Walang open trade ngayon.</Sub> : null}
          {status.positions.map((p) => (
            <Row key={p.id} style={{ justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <View>
                <Text style={{ color: p.type === 'buy' ? C.green : C.red, fontWeight: '700' }}>
                  {p.type.toUpperCase()} {p.symbol}
                </Text>
                <Sub>
                  {p.volume} lot @ {fmtPrice(p.symbol, p.openPrice)}
                </Sub>
              </View>
              <Text style={{ color: plColor(p.profit), fontWeight: '800', fontSize: 17 }}>{money(p.profit)}</Text>
            </Row>
          ))}
          {status.orders.length > 0 && (
            <View style={{ marginTop: 10 }}>
              <Sub>Naka-abang na orders:</Sub>
              {status.orders.map((o) => (
                <Sub key={o.id}>
                  • {o.type === 'buystop' ? 'BUY STOP' : o.type === 'sellstop' ? 'SELL STOP' : o.type} {o.symbol} @ {fmtPrice(o.symbol, o.openPrice)}
                </Sub>
              ))}
            </View>
          )}
          {(status.positions.length > 0 || status.orders.length > 0) && (
            <Button title="Isara lahat ng trades" outline color={C.red} style={{ marginTop: 12 }} loading={busy === '/close-all'} onPress={() => confirm('Isara lahat?', 'Isasara ang lahat ng open trades at buburahin ang orders ng bot.', () => act('/close-all'))} />
          )}
        </Card>
      )}

      {/* Per symbol */}
      {connected && (
        <Card>
          <Title>Ginagawa ng bot</Title>
          {status.symbols.map((x) => (
            <View key={x.symbol} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{x.symbol}</Text>
                {x.bid ? (
                  <Sub>
                    {x.bid.toFixed(x.digits ?? 5)} • spread {x.spreadPips}
                  </Sub>
                ) : null}
              </Row>
              <Sub style={{ marginTop: 2 }}>{x.text}</Sub>
            </View>
          ))}
        </Card>
      )}

      {connected && (
        <Card>
          <Title>Ngayong araw</Title>
          <Row style={{ justifyContent: 'space-between' }}>
            <Sub>Sarado na trades</Sub>
            <Text style={{ color: plColor(t.closedPL), fontWeight: '700' }}>{money(t.closedPL)}</Text>
          </Row>
          <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
            <Sub>Bukas na trades</Sub>
            <Text style={{ color: plColor(t.floatingPL), fontWeight: '700' }}>{money(t.floatingPL)}</Text>
          </Row>
        </Card>
      )}
    </ScrollView>
  );
}
