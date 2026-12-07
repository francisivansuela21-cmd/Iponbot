import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { normalizeServer, request, Session } from '../api';
import { Button, C, Card, ErrorBox, Field, Sub } from '../ui';

export default function LoginScreen({ initialServer, onLogin }: { initialServer: string; onLogin: (s: Session) => void }) {
  const [server, setServer] = useState(initialServer);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const url = normalizeServer(server);
    if (!url) return setError('Ilagay ang address ng IponBot server.');
    if (!password) return setError('Ilagay ang password.');
    setLoading(true);
    try {
      const r = await request<{ token: string }>({ server: url }, '/login', { method: 'POST', body: { password } });
      onLogin({ server: url, token: r.token });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <View style={{ width: 76, height: 76, borderRadius: 22, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Text style={{ fontSize: 38 }}>🤖</Text>
          </View>
          <Text style={{ color: C.text, fontSize: 28, fontWeight: '800' }}>IponBot</Text>
          <Sub style={{ marginTop: 4, textAlign: 'center' }}>Maliit pero tuloy-tuloy na ipon.</Sub>
        </View>
        <Card>
          <ErrorBox message={error} />
          <Field label="Server address" value={server} onChangeText={setServer} placeholder="hal. 123.45.67.89:8080" keyboardType="url" hint="Ang address ng IponBot server mo (kung saan tumatakbo ang bot)." />
          <Field label="Password" value={password} onChangeText={setPassword} placeholder="App password" secureTextEntry onSubmitEditing={submit} />
          <Button title="Mag-login" onPress={submit} loading={loading} color={C.green} />
        </Card>
        <Sub style={{ textAlign: 'center', marginTop: 8 }}>Paalala: walang bot na garantisadong kumikita. Mag-demo muna bago mag-real money.</Sub>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
