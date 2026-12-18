import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { Card, Empty, ErrorText, Heading, StatCard } from '../components/UI';
import { colors } from '../theme';

export function AnalyticsScreen() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { setData(await api('/api/dashboard/analytics')); }
    catch (err) { setError(err.message || 'Analytics could not be loaded.'); }
    finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const monthly = data?.monthly || [];
  const maxValue = Math.max(1, ...monthly.map(row => Math.max(Number(row.estimated_waste_value || 0), Number(row.recorded_consumed_value || 0))));
  const maxWeekly = Math.max(1, ...(data?.weekly_waste || []).map(row => Number(row.estimated_loss || 0)));
  const categories = data?.most_wasted_categories || [];
  const maxCategory = Math.max(1, ...categories.map(row => Number(row.estimated_loss || 0)));

  return <ScrollView style={styles.root} contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.green} />}>
    <Heading eyebrow="YOUR FOOD-WASTE STORY" title="Impact & analytics" subtitle="Every chart is calculated from the items and activity you recorded." />
    {error ? <ErrorText message={error} /> : null}
    {data ? <>
      <View style={styles.metrics}>
        <StatCard label="Recorded waste value" value={data.has_cost_data ? `$${Number(data.estimated_financial_loss).toFixed(2)}` : '—'} icon="trending-down-outline" tone="orange" caption={data.has_cost_data ? 'From tracked waste' : 'No cost records yet'} />
        <StatCard label="Food used" value={data.has_cost_data ? `$${Number(data.estimated_value_consumed).toFixed(2)}` : '—'} icon="heart-outline" caption="Recorded as consumed" />
        <StatCard label="Expiry quantity" value={Number(data.expired_quantity).toFixed(1)} icon="alert-circle-outline" tone="red" caption="Active inventory" />
        <StatCard label="Share of logged value consumed" value={data.recorded_consumption_share_pct == null ? '—' : `${data.recorded_consumption_share_pct}%`} icon="leaf-outline" caption="Consumed value ÷ consumed + waste value" />
      </View>
      <Card>
        <Text style={styles.cardTitle}>Monthly food activity</Text><Text style={styles.caption}>Recorded value · recent months</Text>
        {monthly.some(row => row.estimated_waste_value || row.recorded_consumed_value) ? <View style={styles.months}>
          {monthly.map(row => {
            const waste = Number(row.estimated_waste_value || 0);
            const saved = Number(row.recorded_consumed_value || 0);
            const wasteHeight = Math.max(waste ? 7 : 0, waste / maxValue * 100);
            const savedHeight = Math.max(saved ? 7 : 0, saved / maxValue * 100);
            return <View key={row.month} style={styles.monthCol}><Text style={styles.money}>${waste.toFixed(0)}</Text><View style={styles.monthTrack}><View style={[styles.wasteBar, { height: `${wasteHeight}%` }]} /><View style={[styles.savedBar, { height: `${savedHeight}%` }]} /></View><Text style={styles.monthLabel}>{row.label}</Text></View>;
          })}
        </View> : <Empty title="No cost history yet" body="Record unit cost and log consumed or wasted quantities to populate these charts." />}
        {monthly.some(row => row.recorded_consumed_value || row.estimated_waste_value) ? <View style={styles.legend}><Legend color={colors.orange} label="Waste value" /><Legend color={colors.green} label="Food consumed" /></View> : null}
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Weekly waste, last 7 periods</Text><Text style={styles.caption}>Recorded estimated loss from waste logs only.</Text>
        <View style={styles.weekList}>{(data.weekly_waste || []).map(row => <View key={row.week_start} style={styles.weekRow}><Text style={styles.weekLabel}>{row.label}</Text><View style={styles.weekTrack}><View style={[styles.weekFill, { width: `${Math.min(100, Number(row.estimated_loss || 0) / maxWeekly * 100)}%` }]} /></View><Text style={styles.weekValue}>${Number(row.estimated_loss || 0).toFixed(2)}</Text></View>)}</View>
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Most-wasted categories</Text><Text style={styles.caption}>Only recorded cost values are included.</Text>
        {categories.length ? categories.map(row => <View key={row.category} style={styles.categoryRow}><Text style={styles.categoryName}>{row.category}</Text><View style={styles.weekTrack}><View style={[styles.categoryFill, { width: `${Math.min(100, Number(row.estimated_loss || 0) / maxCategory * 100)}%` }]} /></View><Text style={styles.weekValue}>${Number(row.estimated_loss).toFixed(2)}</Text></View>) : <Text style={styles.noData}>No waste has been recorded in this period.</Text>}
      </Card>
      <Card style={styles.note}><Ionicons name="information-circle-outline" size={15} color={colors.forest} /><Text style={styles.noteText}>“Estimated loss” uses the unit costs and quantities you logged. Missing costs are not guessed. Consumption shares are not counterfactual waste-reduction measurements or independent measurements of household food waste.</Text></Card>
    </> : !error ? <Text style={styles.loading}>Loading analytics…</Text> : null}
  </ScrollView>;
}
function Legend({ color, label }) { return <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: color }]} /><Text style={styles.legendText}>{label}</Text></View>; }

const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:colors.canvas}, page:{padding:16,paddingBottom:28,gap:12}, metrics:{flexDirection:'row',flexWrap:'wrap',gap:8}, cardTitle:{color:colors.ink,fontSize:11,fontWeight:'850'}, caption:{marginTop:4,color:colors.muted,fontSize:8,lineHeight:13}, months:{height:148,flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between',gap:7,marginTop:16}, monthCol:{flex:1,alignItems:'center',justifyContent:'flex-end'}, monthTrack:{width:'100%',height:105,flexDirection:'row',alignItems:'flex-end',gap:2,borderRadius:6,overflow:'hidden',backgroundColor:'#F3F7F3'}, wasteBar:{flex:1,backgroundColor:colors.orange,borderTopLeftRadius:4,borderTopRightRadius:4}, savedBar:{flex:1,backgroundColor:colors.green,borderTopLeftRadius:4,borderTopRightRadius:4}, money:{height:15,color:colors.muted,fontSize:7}, monthLabel:{marginTop:5,color:colors.muted,fontSize:7}, legend:{flexDirection:'row',gap:12,marginTop:12}, legendItem:{flexDirection:'row',alignItems:'center',gap:5}, legendText:{color:colors.muted,fontSize:7}, dot:{width:7,height:7,borderRadius:4}, weekList:{gap:11,marginTop:13}, weekRow:{flexDirection:'row',alignItems:'center',gap:8}, weekLabel:{width:42,color:colors.muted,fontSize:7}, weekTrack:{height:7,flex:1,overflow:'hidden',borderRadius:9,backgroundColor:'#F1F5F1'}, weekFill:{height:'100%',borderRadius:9,backgroundColor:colors.orange}, weekValue:{width:45,textAlign:'right',color:colors.ink,fontSize:7,fontWeight:'800'}, categoryRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:12}, categoryName:{width:80,color:colors.ink,fontSize:8,fontWeight:'750'}, categoryFill:{height:'100%',borderRadius:9,backgroundColor:'#DB8F29'}, noData:{marginTop:13,color:colors.muted,fontSize:8}, note:{flexDirection:'row',gap:8,alignItems:'flex-start',backgroundColor:'#F0F8F1'}, noteText:{flex:1,color:colors.forest,fontSize:8,lineHeight:14}, loading:{padding:25,textAlign:'center',color:colors.muted,fontSize:9},
});
