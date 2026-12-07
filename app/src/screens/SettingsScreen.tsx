import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { request, Session, Settings } from '../api';
import { Button, C, Card, ErrorBox, Field, Row, Sub, Title } from '../ui';

type Meta = { settings: Settings; defaults: Settings; limits: Record<string, [number, number]>; allowedSymbols: string[] };

const toPH = (utc: number) => (utc + 8) % 24;
const toUTC = (ph: number) => (ph - 8 + 24) % 24;
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'AM' : 'PM'}`;

const NUM_FIELDS: { key: string; label: string; hint: string; group: string }[] = [
  { key: 'lotSize', label: 'Lot size', hint: '0.01 = pinakamaliit (1 pip ≈ $0.10 sa EURUSD)', group: 'Trade' },
  { key: 'takeProfitUSD', label: 'Isara pag kumita ng ($)', hint: 'Hal. 1 = sasara pag +$1', group: 'Trade' },
  { key: 'stopLossPips', label: 'Stop loss (pips)', hint: 'Proteksyon bawat trade. 10 pips ≈ $1 sa 0.01 lot', group: 'Trade' },
  { key: 'dailyProfitTargetUSD', label: 'Daily target ($)', hint: 'Titigil ang bot pag naabot ito', group: 'Araw-araw' },
  { key: 'dailyMaxLossUSD', label: 'Daily max loss ($)', hint: 'Titigil ang bot pag natalo ng ganito', group: 'Araw-araw' },
  { key: 'maxTradesPerDay', label: 'Max trades bawat araw', hint: '', group: 'Araw-araw' },
  { key: 'rangeBars', label: 'Range (ilang M5 candles)', hint: '12 = huling 1 oras', group: 'Entry' },
  { key: 'bufferPips', label: 'Layo ng order sa range (pips)', hint: '', group: 'Entry' },
  { key: 'minRangePips', label: 'Min range (pips)', hint: 'Hindi papasok pag masyadong tahimik', group: 'Entry' },
  { key: 'maxRangePips', label: 'Max range (pips)', hint: 'Hindi papasok pag masyadong magulo', group: 'Entry' },
  { key: 'maxSpreadPips', label: 'Max spread (pips)', hint: '', group: 'Entry' },
  { key: 'pendingExpiryMinutes', label: 'Burahin ang order pagkalipas ng (minuto)', hint: '', group: 'Entry' },
  { key: 'cooldownMinutes', label: 'Pahinga pagkatapos ng trade (minuto)', hint: '', group: 'Entry' },
];

export default function SettingsScreen({ session }: { session: Session }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    try {
      const m = await request<Meta>(session, '/settings');
      setMeta(m);
      const f: Record<string, any> = { ...m.settings };
      for (const k of Object.keys(f)) if (typeof f[k] === 'number') f[k] = String(f[k]);
      f.startPH = toPH(m.settings.startHourUTC);
      f.endPH = toPH(m.settings.endHourUTC % 24);
      setForm(f);
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const set = (k: string, v: any) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: v }));
  };

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, any> = { symbols: form.symbols, closeAtEndHour: form.closeAtEndHour, useNewsFilter: form.useNewsFilter };
      for (const f of NUM_FIELDS) body[f.key] = Number(String(form[f.key]).replace(',', '.'));
      body.startHourUTC = toUTC(form.startPH);
      const endUTC = toUTC(form.endPH);
      body.endHourUTC = endUTC === 0 ? 24 : endUTC;
      if (body.startHourUTC >= body.endHourUTC) throw new Error('Ang oras ay hindi puwedeng lumampas ng 8AM (oras sa Pilipinas). Pumili ng oras sa loob ng isang trading day.');
      await request(session, '/settings', { method: 'PUT', body });
      setSaved(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!meta) return <ScrollView contentContainerStyle={{ padding: 16 }}><ErrorBox message={error} /><Sub>Kinukuha ang settings...</Sub></ScrollView>;

  const groups = ['Trade', 'Araw-araw', 'Entry'];
  const hourPicker = (k: 'startPH' | 'endPH') => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
      {Array.from({ length: 24 }, (_, i) => (i + 8) % 24).map((h) => (
        <Pressable key={h} onPress={() => set(k, h)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, marginRight: 6, backgroundColor: form[k] === h ? C.blue : C.cardAlt }}>
          <Text style={{ color: C.text, fontWeight: '600' }}>{hourLabel(h)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <ErrorBox message={error} />

      <Card>
        <Title>Mga pair</Title>
        <Row style={{ flexWrap: 'wrap' }}>
          {meta.allowedSymbols.map((sym) => {
            const on = form.symbols?.includes(sym);
            return (
              <Pressable
                key={sym}
                onPress={() => set('symbols', on ? form.symbols.filter((x: string) => x !== sym) : [...form.symbols, sym])}
                style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? C.green : C.cardAlt, borderWidth: 1, borderColor: on ? C.green : C.border }}
              >
                <Text style={{ color: on ? '#04210F' : C.text, fontWeight: '700' }}>{sym}</Text>
              </Pressable>
            );
          })}
        </Row>
        <Sub>Inirerekomenda: EURUSD at GBPUSD lang muna.</Sub>
      </Card>

      {groups.map((g) => (
        <Card key={g}>
          <Title>{g}</Title>
          {NUM_FIELDS.filter((f) => f.group === g).map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint || undefined} value={String(form[f.key] ?? '')} onChangeText={(v) => set(f.key, v)} keyboardType="decimal-pad" />
          ))}
        </Card>
      ))}

      <Card>
        <Title>Oras ng trading (oras sa Pilipinas)</Title>
        <Sub style={{ marginBottom: 6 }}>Simula</Sub>
        {hourPicker('startPH')}
        <Sub style={{ marginBottom: 6 }}>Tapos</Sub>
        {hourPicker('endPH')}
        <Sub>Default: 3PM hanggang 1AM (London + New York session).</Sub>
        <Row style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <Text style={{ color: C.text, flex: 1 }}>Isara ang open trade pag tapos na ang oras</Text>
          <Switch value={!!form.closeAtEndHour} onValueChange={(v) => set('closeAtEndHour', v)} />
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <Text style={{ color: C.text, flex: 1 }}>Iwasan ang malalaking balita (NFP, CPI, atbp.)</Text>
          <Switch value={!!form.useNewsFilter} onValueChange={(v) => set('useNewsFilter', v)} />
        </Row>
      </Card>

      <Button title={saved ? '✓ Na-save' : 'I-save ang settings'} color={saved ? C.green : C.blue} onPress={save} loading={saving} />
      <View style={{ height: 10 }} />
      <Sub style={{ textAlign: 'center' }}>Tip: huwag tanggalin ang stop loss at huwag laking-lakihan ang lot size.</Sub>
    </ScrollView>
  );
}
