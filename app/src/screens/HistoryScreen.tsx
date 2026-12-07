import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { BotEvent, History, money, phDate, phTime, request, Session } from '../api';
import { C, Card, ErrorBox, plColor, Row, Sub, Title } from '../ui';

const ICON: Record<string, string> = { open: '🟢', close: '🔵', daily: '🏁', error: '⚠️', broker: '🔌', bot: '🤖', orders: '📌', settings: '⚙️' };

export default function HistoryScreen({ session }: { session: Session }) {
  const [tab, setTab] = useState<'trades' | 'log'>('trades');
  const [hist, setHist] = useState<History | null>(null);
  const [events, setEvents] = useState<BotEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const [h, e] = await Promise.all([request<History>(session, '/history?days=30'), request<{ events: BotEvent[] }>(session, '/events')]);
      setHist(h);
      setEvents(e.events);
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const total = hist?.daily.reduce((a, d) => a + d.pl, 0) ?? 0;
  const trades = hist?.daily.reduce((a, d) => a + d.trades, 0) ?? 0;
  const wins = hist?.daily.reduce((a, d) => a + d.wins, 0) ?? 0;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.sub} />}>
      <ErrorBox message={error} />
      <Card>
        <Title>Huling 30 araw</Title>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Sub>Kabuuang kita</Sub>
            <Text style={{ color: plColor(total), fontSize: 22, fontWeight: '800' }}>{money(total)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Sub>Trades / Win rate</Sub>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>
              {trades} • {trades ? Math.round((wins / trades) * 100) : 0}%
            </Text>
          </View>
        </Row>
      </Card>

      <Row style={{ marginBottom: 12 }}>
        {(['trades', 'log'] as const).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 10, borderRadius: 10, marginRight: k === 'trades' ? 8 : 0, alignItems: 'center', backgroundColor: tab === k ? C.blue : C.card }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{k === 'trades' ? 'Trades' : 'Activity log'}</Text>
          </Pressable>
        ))}
      </Row>

      {tab === 'trades' ? (
        <>
          <Card>
            <Title>Kada araw</Title>
            <Sub style={{ marginBottom: 6 }}>Ang isang araw ng trading ay mula 8AM hanggang 8AM (oras sa Pilipinas).</Sub>
            {hist?.daily.length ? null : <Sub>Wala pang trades.</Sub>}
            {hist?.daily.map((d) => (
              <Row key={d.day} style={{ justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.border }}>
                <Text style={{ color: C.text }}>{phDate(d.day + 'T12:00:00Z')}</Text>
                <Sub>{d.trades} trades • {d.wins} panalo</Sub>
                <Text style={{ color: plColor(d.pl), fontWeight: '700', minWidth: 70, textAlign: 'right' }}>{money(d.pl)}</Text>
              </Row>
            ))}
          </Card>
          <Card>
            <Title>Mga saradong trade</Title>
            {hist?.trades.length ? null : <Sub>Wala pa.</Sub>}
            {hist?.trades.slice(0, 100).map((t) => (
              <Row key={t.id} style={{ justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.border }}>
                <View>
                  <Text style={{ color: t.side === 'buy' ? C.green : C.red, fontWeight: '700' }}>
                    {t.side.toUpperCase()} {t.symbol}
                  </Text>
                  <Sub>
                    {phDate(t.time)} {phTime(t.time)} • {t.volume} lot
                  </Sub>
                </View>
                <Text style={{ color: plColor(t.profit), fontWeight: '800' }}>{money(t.profit)}</Text>
              </Row>
            ))}
          </Card>
        </>
      ) : (
        <Card>
          {events.length ? null : <Sub>Wala pang activity.</Sub>}
          {events.map((e) => (
            <View key={e.id} style={{ paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <Text style={{ color: C.text }}>
                {ICON[e.kind] || '•'} {e.message}
              </Text>
              <Sub>
                {phDate(e.time)} {phTime(e.time)}
              </Sub>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
