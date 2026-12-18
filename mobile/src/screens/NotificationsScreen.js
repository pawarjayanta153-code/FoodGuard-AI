import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { Button, Card, Empty, ErrorText, Heading } from '../components/UI';
import { colors } from '../theme';

export function NotificationsScreen({ navigation }) {
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { const result = await api('/api/notifications'); setNotifications(result.notifications || []); setUnread(result.unread_count || 0); }
    catch (err) { setError(err.message || 'Notifications could not be loaded.'); }
    finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  async function markRead(id) {
    try { await api(`/api/notifications/${id}/read`, { method: 'PUT', body: {} }); await load(); }
    catch (err) { setError(err.message || 'Notification could not be updated.'); }
  }
  const parent = navigation.getParent();
  return <ScrollView style={styles.root} contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.green} />}>
    <Heading eyebrow="PANTRY REMINDERS" title="Notifications" subtitle={`${unread} unread · expiry reminders use recorded dates.`} action={<Pressable style={styles.settings} onPress={() => parent?.navigate('Settings')}><Ionicons name="options-outline" size={18} color={colors.forest} /></Pressable>} />
    {error ? <ErrorText message={error} /> : null}
    {notifications.length ? notifications.map(row => <Card key={row.id} style={[styles.notification, !row.is_read && styles.unread]}>
      <View style={styles.noticeIcon}><Ionicons name={row.category === 'expired' ? 'alert-circle-outline' : 'time-outline'} size={17} color={row.category === 'expired' ? colors.danger : '#9A6800'} /></View>
      <View style={styles.copy}><View style={styles.titleRow}><Text style={styles.title}>{row.title}</Text><Text style={styles.date}>{new Date(row.created_at).toLocaleDateString()}</Text></View><Text style={styles.body}>{row.body}</Text>{row.due_date ? <Text style={styles.due}>Recorded date: {row.due_date}</Text> : null}<View style={styles.delivery}><Text style={styles.deliveryTag}>In-app</Text><Text style={styles.deliveryTag}>{row.delivery?.email_sent ? 'Email sent' : 'Email not sent'}</Text><Text style={styles.deliveryTag}>{row.delivery?.push_sent ? 'Push accepted' : 'Push not sent'}</Text></View><View style={styles.actions}>{row.food_item_id ? <Pressable onPress={() => parent?.navigate('FoodDetail', { food_item_id: row.food_item_id })}><Text style={styles.link}>View item</Text></Pressable> : <View />}{!row.is_read ? <Button title="Mark read" icon="checkmark" variant="outline" onPress={() => markRead(row.id)} style={styles.readButton} /> : <Text style={styles.readLabel}>Read</Text>}</View></View>
    </Card>) : !error ? <Empty title="No reminders right now" body="FoodGuard creates in-app reminders from package or estimated dates in your inventory." action="Open inventory" onAction={() => navigation.navigate('Inventory')} /> : null}
    <View style={styles.disclaimer}><Ionicons name="information-circle-outline" size={14} color="#916315" /><Text style={styles.disclaimerText}>A date reminder is not a safety determination. Check the manufacturer label and follow safe-handling guidance.</Text></View>
  </ScrollView>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:colors.canvas},page:{padding:16,paddingBottom:28,gap:10},settings:{width:36,height:36,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:colors.white,borderWidth:1,borderColor:colors.border},notification:{flexDirection:'row',gap:9,padding:11},unread:{borderLeftWidth:3,borderLeftColor:colors.green},noticeIcon:{width:32,height:32,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'#FFF4DC'},copy:{flex:1},titleRow:{flexDirection:'row',justifyContent:'space-between',gap:8},title:{flex:1,color:colors.ink,fontSize:10,fontWeight:'850'},date:{color:colors.muted,fontSize:7},body:{marginTop:5,color:colors.muted,fontSize:8,lineHeight:14},due:{marginTop:5,color:colors.forest,fontSize:8,fontWeight:'800'},delivery:{flexDirection:'row',flexWrap:'wrap',gap:5,marginTop:7},deliveryTag:{paddingHorizontal:6,paddingVertical:4,borderRadius:5,backgroundColor:'#f3f6f3',color:colors.muted,fontSize:7},actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8},link:{color:colors.forest,fontSize:8,fontWeight:'850'},readButton:{minHeight:31,paddingHorizontal:8},readLabel:{color:colors.muted,fontSize:8},disclaimer:{flexDirection:'row',gap:7,padding:11,borderRadius:10,backgroundColor:'#fff8e8'},disclaimerText:{flex:1,color:'#735c30',fontSize:8,lineHeight:13}});
