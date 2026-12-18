import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useAuth } from '../AuthContext';
import { api } from '../api';
import { Button, Card, ErrorText, Field, Heading } from '../components/UI';
import { colors } from '../theme';

export function ProfileScreen({ navigation }) {
  const { user, signOut, reloadProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  async function save() {
    setError(''); setSuccess(''); setBusy(true);
    try { await api('/api/auth/profile', { method: 'PUT', body: { name } }); await reloadProfile(); setSuccess('Your profile was updated.'); }
    catch (err) { setError(err.message || 'Profile could not be updated.'); }
    finally { setBusy(false); }
  }
  return <ScrollView style={styles.root} contentContainerStyle={styles.page}>
    <Heading eyebrow="YOUR FOODGUARD ACCOUNT" title="Profile" subtitle="Your pantry and preferences stay linked to this account." />
    <Card style={styles.profileCard}><View style={styles.avatar}><Ionicons name="person-outline" size={26} color={colors.forest} /></View><Text style={styles.role}>{user?.role || 'USER'}</Text><Field label="Name" value={name} onChangeText={setName} placeholder="Your name" /><Field label="Email" value={user?.email || ''} editable={false} placeholder="Account email" /><ErrorText message={error || success} success={Boolean(success)} /><Button title="Save profile" icon="checkmark" loading={busy} onPress={save} /></Card>
    <Card><Text style={styles.cardTitle}>Your settings</Text><Text style={styles.body}>Choose expiry reminder days, email delivery preferences and mobile push notifications.</Text><Button title="Open settings" icon="options-outline" variant="outline" onPress={() => navigation.getParent()?.navigate('Settings')} /></Card>
    <Card style={styles.signedCard}><Ionicons name="lock-closed-outline" size={17} color={colors.forest} /><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Secure session</Text><Text style={styles.body}>Your access token is held in the device's secure storage.</Text></View><Button title="Sign out" icon="log-out-outline" variant="outline" onPress={signOut} style={styles.signOut} /></Card>
  </ScrollView>;
}

export function SettingsScreen({ navigation }) {
  const [prefs, setPrefs] = useState({ reminder_days: [7,3,1,0], email_notifications: false, push_notifications: false, theme: 'light', timezone: 'UTC' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { const data = await api('/api/notifications/preferences'); setPrefs(data.preferences); } catch (err) { setError(err.message || 'Settings could not be loaded.'); } }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  function update(key, value) { setPrefs(prev => ({ ...prev, [key]: value })); }
  function toggleDay(day) { update('reminder_days', prefs.reminder_days.includes(day) ? prefs.reminder_days.filter(v => v !== day) : [...prefs.reminder_days, day].sort((a,b) => b-a)); }
  async function enablePush() {
    setError(''); setMessage('');
    if (!Device.isDevice) { setError('Push notifications require a physical device or compatible Expo development build.'); return; }
    try {
      await Notifications.setNotificationChannelAsync('foodguard-expiry-reminders', { name: 'Expiry reminders', importance: Notifications.AndroidImportance.DEFAULT });
      let permission = await Notifications.getPermissionsAsync();
      if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
      if (permission.status !== 'granted') { setError('Allow notification permission in Android settings to register this device.'); return; }
      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      if (!projectId) { setError('Set a real EXPO_PUBLIC_PROJECT_ID in the Expo project before registering remote push.'); return; }
      const result = await Notifications.getExpoPushTokenAsync({ projectId });
      await api('/api/notifications/devices', { method: 'POST', body: { expo_push_token: result.data, platform: 'android' } });
      update('push_notifications', true);
      setMessage('This device is registered. Remote delivery still depends on the Expo push service and network.');
    } catch (err) { setError(err.message || 'The device could not be registered for push notifications.'); }
  }
  async function save() {
    setError(''); setMessage(''); setBusy(true);
    try { const result = await api('/api/notifications/preferences', { method: 'PUT', body: prefs }); setPrefs(result.preferences); setMessage('Reminder preferences saved.'); }
    catch (err) { setError(err.message || 'Preferences could not be saved.'); }
    finally { setBusy(false); }
  }
  const dayLabels = [[7, '7 days before'], [3, '3 days before'], [1, '1 day before'], [0, 'On the date']];
  return <ScrollView style={styles.root} contentContainerStyle={styles.page}>
    <Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.forest} /><Text style={styles.link}>Back to profile</Text></Pressable>
    <Heading eyebrow="NOTIFICATION PREFERENCES" title="Settings" subtitle="In-app reminders remain available. External delivery needs its provider configuration." />
    {error ? <ErrorText message={error} /> : null}{message ? <ErrorText message={message} success /> : null}
    <Card><Text style={styles.cardTitle}>Expiry reminder schedule</Text><Text style={styles.body}>Choose which dates create in-app reminders from saved manufacturer or estimated dates.</Text><View style={styles.dayGrid}>{dayLabels.map(([day, label]) => <Pressable key={day} onPress={() => toggleDay(day)} style={styles.dayOption}><View style={[styles.checkbox, prefs.reminder_days?.includes(day) && styles.checked]}>{prefs.reminder_days?.includes(day) ? <Ionicons name="checkmark" size={12} color="#fff" /> : null}</View><Text style={styles.optionText}>{label}</Text></Pressable>)}</View></Card>
    <Card><View style={styles.settingRow}><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Email reminders</Text><Text style={styles.body}>Requires valid SMTP settings in the backend environment. The app reports delivery status.</Text></View><Pressable onPress={() => update('email_notifications', !prefs.email_notifications)} style={[styles.switch, prefs.email_notifications && styles.switchOn]}><View style={[styles.switchDot, prefs.email_notifications && styles.switchDotOn]} /></Pressable></View></Card>
    <Card><View style={styles.settingRow}><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Push notifications</Text><Text style={styles.body}>Register this Android device with Expo after configuring a real EAS project ID.</Text></View><Pressable onPress={() => update('push_notifications', !prefs.push_notifications)} style={[styles.switch, prefs.push_notifications && styles.switchOn]}><View style={[styles.switchDot, prefs.push_notifications && styles.switchDotOn]} /></Pressable></View><Button title="Register this device" icon="notifications-outline" variant="outline" onPress={enablePush} style={{ marginTop: 12 }} /></Card>
    <Card style={styles.note}><Ionicons name="information-circle-outline" size={15} color={colors.forest} /><Text style={styles.body}>This mobile build follows FoodGuard's light green visual palette. Use the web app's theme control to switch web light/dark mode.</Text></Card>
    <Button title="Save preferences" icon="checkmark" loading={busy} onPress={save} />
  </ScrollView>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:colors.canvas},page:{padding:16,paddingBottom:28,gap:12},profileCard:{gap:12},avatar:{width:54,height:54,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:colors.paleGreen},role:{alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:4,borderRadius:99,backgroundColor:colors.paleGreen,color:colors.forest,fontSize:7,fontWeight:'900'},cardTitle:{color:colors.ink,fontSize:10,fontWeight:'850'},body:{marginTop:5,marginBottom:11,color:colors.muted,fontSize:8,lineHeight:14},signedCard:{flexDirection:'row',alignItems:'center',gap:10},signOut:{minHeight:37,paddingHorizontal:9},back:{flexDirection:'row',alignItems:'center',gap:7,alignSelf:'flex-start'},link:{color:colors.forest,fontSize:9,fontWeight:'800'},dayGrid:{flexDirection:'row',flexWrap:'wrap',gap:9,marginTop:11},dayOption:{width:'47%',flexDirection:'row',alignItems:'center',gap:7,padding:9,borderRadius:9,backgroundColor:'#F5F8F5'},checkbox:{width:17,height:17,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#CAD8CC',borderRadius:5,backgroundColor:colors.white},checked:{borderColor:colors.green,backgroundColor:colors.green},optionText:{color:colors.ink,fontSize:8,fontWeight:'700'},settingRow:{flexDirection:'row',alignItems:'center',gap:10},switch:{width:40,height:24,padding:3,borderRadius:99,backgroundColor:'#dce5dd',justifyContent:'center'},switchOn:{backgroundColor:colors.green},switchDot:{width:18,height:18,borderRadius:9,backgroundColor:'#fff'},switchDotOn:{alignSelf:'flex-end'},note:{flexDirection:'row',alignItems:'flex-start',gap:8,backgroundColor:'#F0F8F1'},noteText:{flex:1,color:colors.forest,fontSize:8,lineHeight:14}});
