import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, ErrorText, Field } from '../components/UI';
import { useAuth } from '../AuthContext';
import { colors } from '../theme';
import { api } from '../api';

function AuthFrame({ title, subtitle, children }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.frame}><View style={styles.authTop}><View style={styles.logo}><Ionicons name="leaf" size={22} color="#E9F7EC" /></View><Text style={styles.brand}>FoodGuard <Text style={styles.brandAI}>AI</Text></Text></View><View style={styles.formCard}><Text style={styles.eyebrow}>FRESHER LIVING, LESS WASTE</Text><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text>{children}</View><Text style={styles.footer}>Your pantry, thoughtfully cared for.</Text></KeyboardAvoidingView>;
}

export function LoginScreen({ navigation }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit() {
    setError(''); setLoading(true);
    try { await signIn(email.trim(), password); }
    catch (err) { setError(err.message || 'Sign in failed. Check your connection and try again.'); }
    finally { setLoading(false); }
  }
  return <AuthFrame title="Good food starts here." subtitle="Sign in to see what's fresh, plan what comes next, and waste a little less.">
    <View style={styles.fields}><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" /><Field label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secureTextEntry autoCapitalize="none" autoComplete="password" /></View>
    <Pressable style={styles.forgot} onPress={() => navigation.navigate('ForgotPassword')}><Text style={styles.link}>Forgot password?</Text></Pressable>
    <ErrorText message={error} /><Button title="Sign in" icon="arrow-forward" onPress={submit} loading={loading} />
    <View style={styles.switchRow}><Text style={styles.switchCopy}>New to FoodGuard?</Text><Pressable onPress={() => navigation.navigate('Register')}><Text style={styles.link}> Create an account</Text></Pressable></View>
    <View style={styles.safety}><Ionicons name="shield-checkmark-outline" size={14} color={colors.forest} /><Text style={styles.safetyText}>Your account and pantry data are protected by secure sign-in.</Text></View>
  </AuthFrame>;
}

export function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit() {
    setError('');
    if (password.length < 10) { setError('Use at least 10 characters for your password.'); return; }
    setLoading(true);
    try { await register({ name: name.trim(), email: email.trim(), password }); }
    catch (err) { setError(err.message || 'We could not create your account.'); }
    finally { setLoading(false); }
  }
  return <AuthFrame title="A calmer, fresher pantry." subtitle="Create an account to start tracking real food dates, quantities, and reminders.">
    <View style={styles.fields}><Field label="Your name" value={name} onChangeText={setName} placeholder="Name" autoComplete="name" /><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" /><Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 10 characters" secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="10+ characters" /></View>
    <ErrorText message={error} /><Button title="Create account" icon="arrow-forward" onPress={submit} loading={loading} />
    <View style={styles.switchRow}><Text style={styles.switchCopy}>Already have an account?</Text><Pressable onPress={() => navigation.navigate('Login')}><Text style={styles.link}> Sign in</Text></Pressable></View>
  </AuthFrame>;
}

export function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit() {
    setError(''); setMessage(''); setLoading(true);
    try { const result = await api('/api/auth/forgot-password', { method: 'POST', body: { email: email.trim() } }); setMessage(result.message); }
    catch (err) { setError(err.message || 'Could not submit the request.'); }
    finally { setLoading(false); }
  }
  return <AuthFrame title="Reset your password." subtitle="Enter your account email. If it matches an active account, we will send a reset link when email delivery is configured.">
    <View style={styles.fields}><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" /></View>
    <ErrorText message={error || message} success={Boolean(message && !error)} /><Button title="Send reset instructions" onPress={submit} loading={loading} />
    <View style={styles.switchRow}><Pressable onPress={() => navigation.navigate('Login')}><Text style={styles.link}>Back to sign in</Text></Pressable></View>
  </AuthFrame>;
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'center', paddingHorizontal: 19, paddingTop: 20, backgroundColor: colors.canvas },
  authTop: { alignItems: 'center', gap: 8, marginBottom: 20 }, logo: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest }, brand: { color: colors.forest, fontSize: 14, fontWeight: '900', letterSpacing: -0.5 }, brandAI: { color: colors.green, fontSize: 10 },
  formCard: { padding: 19, borderWidth: 1, borderColor: colors.border, borderRadius: 19, backgroundColor: colors.white, gap: 14 }, eyebrow: { color: colors.forest, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 }, title: { color: colors.ink, fontSize: 23, fontWeight: '850', letterSpacing: -0.8, marginBottom: -7 }, subtitle: { color: colors.muted, fontSize: 10, lineHeight: 16 }, fields: { gap: 12 }, forgot: { alignSelf: 'flex-end', paddingVertical: 1 }, link: { color: colors.forest, fontSize: 9, fontWeight: '800' }, switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 1 }, switchCopy: { color: colors.muted, fontSize: 9 }, safety: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }, safetyText: { maxWidth: 235, color: colors.muted, fontSize: 8 }, footer: { marginTop: 20, textAlign: 'center', color: colors.muted, fontSize: 8 },
});
