import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { Button, Card, Empty, ErrorText, FoodRow, Heading, SectionTitle, StatCard } from '../components/UI';
import { colors } from '../theme';

export function DashboardScreen({ navigation }) {
  const [stats, setStats] = useState(null);
  const [insights, setInsights] = useState(null);
  const [recipes, setRecipes] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const parent = navigation.getParent();
  const load = useCallback(async () => {
    setError('');
    try {
      const [nextStats, nextInsights, nextRecipes] = await Promise.all([api('/api/dashboard/stats'), api('/api/dashboard/insights'), api('/api/dashboard/recipes')]);
      setStats(nextStats); setInsights(nextInsights); setRecipes(nextRecipes);
    } catch (err) { setError(err.message || 'Dashboard data could not be loaded.'); }
    finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const items = insights?.consume_first || [];
  const week = stats?.weekly_expiry_stats || [];
  const maxWeek = Math.max(1, ...week.map(row => row.count || 0));
  const suggestions = typeof recipes?.suggestions === 'string' ? recipes.suggestions.split('\n').filter(Boolean) : (recipes?.suggestions || []).map(row => row.title || row.name || String(row));
  return <ScrollView style={styles.root} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.green} />}>
    <Heading eyebrow="YOUR PANTRY, AT A GLANCE" title="Good morning." subtitle="A little planning goes a long way toward a fresher week." action={<Pressable onPress={() => parent?.navigate('Settings')} style={styles.topIcon}><Ionicons name="settings-outline" size={19} color={colors.forest} /></Pressable>} />
    {error ? <ErrorText message={error} /> : null}
    {!stats && !error ? <Card><Text style={styles.loading}>Loading your pantry…</Text></Card> : null}
    {stats ? <>
      <View style={styles.metricGrid}>
        <StatCard label="Pantry items" value={stats.total_items} icon="basket-outline" caption="Active foods" />
        <StatCard label="Fresh" value={stats.fresh_items} icon="leaf-outline" caption="Beyond 7 days" />
        <StatCard label="Use soon" value={stats.expiring_soon} icon="time-outline" tone="orange" caption="Next 7 days" />
        <StatCard label="Past date" value={stats.expired_items} icon="alert-circle-outline" tone="red" caption="Check product label" />
      </View>
      <View style={styles.quickRow}>
        <Button title="Add food" icon="add" onPress={() => parent?.navigate('AddFood')} style={styles.quickButton} />
        <Button title="Scan photo" icon="camera-outline" variant="outline" onPress={() => parent?.navigate('Scanner')} style={styles.quickButton} />
        <Button title="Inventory" icon="list-outline" variant="outline" onPress={() => navigation.navigate('Inventory')} style={styles.quickButton} />
      </View>
      <Card style={styles.weekCard}>
        <SectionTitle title="Next 7 days" action="Refresh" onAction={load} />
        <Text style={styles.chartHint}>Foods reaching their recorded date</Text>
        <View style={styles.bars}>{week.map((row, index) => <View key={`${row.date}-${index}`} style={styles.barCol}><Text style={styles.barCount}>{row.count || ''}</Text><View style={styles.barTrack}><View style={[styles.barFill, { height: `${Math.max(row.count ? 10 : 0, (row.count || 0) / maxWeek * 100)}%`, backgroundColor: row.count ? colors.orange : '#e5eee7' }]} /></View><Text style={styles.barLabel}>{row.label}</Text></View>)}</View>
      </Card>
      <Card>
        <SectionTitle title="Use these first" action="View pantry" onAction={() => navigation.navigate('Inventory')} />
        <View style={{ height: 9 }} />
        {items.length ? items.slice(0, 3).map(item => <FoodRow key={item.id} item={item} onPress={() => parent?.navigate('FoodDetail', { food_item_id: item.id })} />) : <Empty title="Your pantry is clear" body="Add an item to see what to use first." action="Add food" onAction={() => parent?.navigate('AddFood')} />}
      </Card>
      {insights?.storage_tips?.length ? <Card><SectionTitle title="Small pantry nudges" /><View style={styles.tipList}>{insights.storage_tips.slice(0, 3).map(tip => <View style={styles.tip} key={tip.food_item_id}><Ionicons name="sparkles-outline" size={15} color={colors.forest} /><Text style={styles.tipText}>{tip.message}</Text></View>)}</View></Card> : null}
      <Card><SectionTitle title="Ideas from your inventory" action="Refresh" onAction={load} /><Text style={styles.chartHint}>{recipes?.method === 'managed_llm' ? 'Managed AI ideas based on foods you actually have.' : 'Simple prompts based on your current inventory.'}</Text><View style={styles.tipList}>{suggestions.length ? suggestions.slice(0, 3).map((idea, i) => <View style={styles.tip} key={`${i}-${idea}`}><Ionicons name="restaurant-outline" size={15} color={colors.forest} /><Text style={styles.tipText}>{idea.replace(/^\d+[.)]\s*/, '')}</Text></View>) : <Text style={styles.chartHint}>{recipes?.message || 'Add foods to see inventory-based ideas.'}</Text>}</View><Text style={styles.disclaimer}>Creative prompts only—not food-safety advice. {recipes?.disclaimer || ''}</Text></Card>
      <Card style={styles.impactCard}><View style={styles.impactHead}><Ionicons name="heart-outline" size={18} color={colors.forest} /><Text style={styles.impactTitle}>Recorded consumption</Text></View><Text style={styles.impactValue}>{stats.consumption_events}<Text style={styles.impactUnit}> consumption events</Text></Text><Text style={styles.chartHint}>Estimated value in logged waste: {stats.has_waste_value_data ? `$${Number(stats.estimated_food_waste_value).toFixed(2)}` : 'not recorded yet'}. These logs do not prove waste was prevented.</Text></Card>
      <View style={styles.safety}><Ionicons name="information-circle-outline" size={15} color="#986a1d" /><Text style={styles.safetyText}>Dates and visual cues help organize a pantry but cannot confirm food is safe. Follow package instructions and official handling guidance.</Text></View>
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas }, content: { padding: 16, paddingBottom: 28, gap: 13 }, topIcon: { width: 37, height: 37, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, quickRow: { flexDirection: 'row', gap: 7 }, quickButton: { flex: 1, paddingHorizontal: 6, minHeight: 41 }, weekCard: { paddingBottom: 10 }, chartHint: { marginTop: 4, color: colors.muted, fontSize: 8, lineHeight: 14 }, bars: { height: 115, flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 14 }, barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' }, barTrack: { width: '100%', height: 82, justifyContent: 'flex-end', borderRadius: 7, overflow: 'hidden', backgroundColor: '#f2f6f2' }, barFill: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6 }, barLabel: { marginTop: 5, color: colors.muted, fontSize: 7 }, barCount: { height: 13, color: colors.forest, fontSize: 7, fontWeight: '800' }, tipList: { gap: 10, marginTop: 12 }, tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, tipText: { flex: 1, color: colors.ink, fontSize: 9, lineHeight: 15 }, disclaimer: { marginTop: 10, color: colors.muted, fontSize: 7, lineHeight: 12 }, impactCard: { backgroundColor: '#F0F8F1' }, impactHead: { flexDirection: 'row', alignItems: 'center', gap: 8 }, impactTitle: { color: colors.forest, fontSize: 10, fontWeight: '800' }, impactValue: { marginTop: 9, color: colors.forest, fontSize: 22, fontWeight: '900', letterSpacing: -0.8 }, impactUnit: { fontSize: 9, fontWeight: '700' }, safety: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, padding: 11, borderRadius: 11, backgroundColor: '#FFF8E8' }, safetyText: { flex: 1, color: '#735c30', fontSize: 8, lineHeight: 13 }, loading: { padding: 12, textAlign: 'center', color: colors.muted, fontSize: 9 },
});
