import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, imageUrl, upload } from '../api';
import { Button, Card, Empty, ErrorText, FoodRow, Heading, SectionTitle, Tag } from '../components/UI';
import { colors } from '../theme';

export function PredictionScreen({ navigation, route }) {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(route.params?.food_item_id || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadItems = useCallback(async () => {
    try { const data = await api('/api/food'); setItems(data.items || []); }
    catch (err) { setError(err.message); }
  }, []);
  useFocusEffect(useCallback(() => { loadItems(); }, [loadItems]));
  useEffect(() => { if (selected) run(selected); }, [selected]);
  async function run(id) {
    if (!id) return;
    setBusy(true); setError(''); setResult(null);
    try { const data = await api('/api/ai/predict-expiry', { method: 'POST', body: { food_item_id: id } }); setResult(data.prediction); }
    catch (err) { setError(err.message || 'Estimate could not be created.'); }
    finally { setBusy(false); }
  }
  return <ScrollView style={styles.root} contentContainerStyle={styles.page}>
    <Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.forest} /><Text style={styles.backText}>Back</Text></Pressable>
    <Heading eyebrow="REFERENCE-BASED QUALITY ESTIMATE" title="Predict an expiry window" subtitle="Choose a pantry item to compare its dates and storage with the available USDA FoodKeeper reference." />
    {error ? <ErrorText message={error} /> : null}
    {selected ? <Card><SectionTitle title="Selected food" /><Text style={styles.selectedName}>{items.find(item => item.id === selected)?.name || 'Pantry item'}</Text><Text style={styles.small}>The estimate is based on saved purchase/opening dates and storage. Manufacturer dates are not extended.</Text><Button title="Run estimate again" icon="refresh" variant="outline" loading={busy} onPress={() => run(selected)} style={{ marginTop: 10 }} /></Card> : null}
    {!selected ? items.length ? <Card><SectionTitle title="Choose from your pantry" /><View style={styles.list}>{items.map(item => <FoodRow key={item.id} item={item} onPress={() => setSelected(item.id)} />)}</View></Card> : <Empty title="No pantry items yet" body="Add an item before requesting an estimate." action="Add food" onAction={() => navigation.getParent()?.navigate('AddFood')} /> : null}
    {busy ? <Card><Text style={styles.loading}>Checking the FoodKeeper reference…</Text></Card> : null}
    {result ? <Card><View style={styles.resultHeader}><Ionicons name="sparkles-outline" size={18} color={colors.forest} /><Text style={styles.resultTitle}>Transparent baseline estimate</Text><Tag tone="orange">{result.confidence?.level || 'low confidence'}</Tag></View>
      <View style={styles.metrics}><View style={styles.metric}><Text style={styles.metricLabel}>Remaining</Text><Text style={styles.metricValue}>{result.estimated_remaining_days == null ? '—' : `${result.estimated_remaining_days} days`}</Text></View><View style={styles.metric}><Text style={styles.metricLabel}>Date window</Text><Text style={styles.metricValue}>{result.estimated_expiry_date ? result.estimated_expiry_date : 'Not estimated'}</Text></View><View style={styles.metric}><Text style={styles.metricLabel}>Score</Text><Text style={styles.metricValue}>{result.freshness_score == null ? '—' : `${result.freshness_score}/100`}</Text></View><View style={styles.metric}><Text style={styles.metricLabel}>Quality indicator</Text><Text style={styles.metricValue}>{String(result.spoilage_risk || 'unknown').replaceAll('_', ' ')}</Text></View></View>
      <View style={styles.detailRow}><Text style={styles.metricLabel}>FoodKeeper product</Text><Text style={styles.value}>{result.reference_product || 'No numeric match'}</Text></View><View style={styles.detailRow}><Text style={styles.metricLabel}>Reference basis</Text><Text style={styles.value}>{result.reference_timing_basis || 'No supported range'}</Text></View>{result.manufacturer_expiry_date ? <View style={styles.detailRow}><Text style={styles.metricLabel}>Manufacturer date</Text><Text style={styles.value}>{result.manufacturer_expiry_date}</Text></View> : null}
      <Text style={styles.explanation}>{result.explanation}</Text>
      {result.requires_more_information?.length ? <View style={styles.warningBox}><Text style={styles.warningHeading}>More information needed</Text><Text style={styles.warningText}>{result.requires_more_information.join(', ').replaceAll('_', ' ')}</Text>{result.variant_options?.map(option => <Text key={option} style={styles.warningText}>• {option}</Text>)}</View> : null}
      {result.storage_recommendation ? <View style={styles.tip}><Ionicons name="snow-outline" size={15} color={colors.forest} /><Text style={styles.tipText}>{result.storage_recommendation}</Text></View> : null}
      {(result.warnings || []).map((warning, index) => <Text key={index} style={styles.warning}>• {warning}</Text>)}
      <Text style={styles.disclaimer}>{result.food_safety_warning}</Text>
    </Card> : null}
    <Card style={styles.safety}><Ionicons name="shield-checkmark-outline" size={16} color="#916315" /><Text style={styles.safetyText}>A reference date, score or photo cannot establish that food is safe. Follow package instructions and official safe-handling guidance. This app does not diagnose contamination.</Text></Card>
  </ScrollView>;
}

export function ScannerScreen({ navigation, route }) {
  const itemId = route.params?.food_item_id;
  const category = route.params?.category || 'Other';
  const [photo, setPhoto] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function choose(camera) {
    setError('');
    try {
      let result;
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setError('Camera permission is required to capture an item photo.'); return; }
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { setError('Photo-library permission is required to select an item photo.'); return; }
        result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      }
      if (!result.canceled) { setPhoto(result.assets[0]); setAnalysis(null); }
    } catch (err) { setError(err.message || 'Photo could not be opened.'); }
  }
  async function analyze() {
    if (!photo) { setError('Capture or choose a photo of the actual food item first.'); return; }
    setBusy(true); setError('');
    try {
      const body = new FormData();
      body.append('image', { uri: photo.uri, name: photo.fileName || 'food-photo.jpg', type: photo.mimeType || 'image/jpeg' });
      body.append('category', category);
      if (itemId) body.append('food_item_id', itemId);
      const result = await upload('/api/ai/analyze-freshness', body);
      setAnalysis(result.analysis);
    } catch (err) { setError(err.message || 'Image analysis could not be completed.'); }
    finally { setBusy(false); }
  }
  return <ScrollView style={styles.root} contentContainerStyle={styles.page}>
    <Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.forest} /><Text style={styles.backText}>Back</Text></Pressable>
    <Heading eyebrow="CAMERA & PHOTO REVIEW" title="Look for visible cues" subtitle={`Selected category: ${category}. Only supported fruit/vegetable color cues are reported; category detection is not claimed.`} />
    {error ? <ErrorText message={error} /> : null}
    <Card><SectionTitle title="Actual food photo" /><Text style={styles.small}>A clear, well-lit picture can help note visible color patterns. Lighting and variety affect pixel color.</Text>{photo ? <Image source={{ uri: photo.uri }} style={styles.scannerImage} /> : null}<View style={styles.photoActions}><Button title="Take photo" icon="camera-outline" onPress={() => choose(true)} style={styles.flex} /><Button title="Choose photo" icon="images-outline" variant="outline" onPress={() => choose(false)} style={styles.flex} /></View><Button title="Review visible cues" icon="scan-outline" loading={busy} onPress={analyze} /></Card>
    {analysis ? <Card><View style={styles.resultHeader}><Ionicons name="eye-outline" size={18} color={colors.forest} /><Text style={styles.resultTitle}>Visual cue review</Text><Tag tone="orange">Low confidence</Tag></View><Text style={styles.selectedName}>{analysis.visible_cue || 'No cue assessed'}</Text><Text style={styles.small}>Category selected: {analysis.category}. Fruit matches are experimental.</Text>{(analysis.visible_cue_details || []).map((detail, index) => <Text key={index} style={styles.warning}>• {detail}</Text>)}<Text style={styles.disclaimer}>{analysis.disclaimer}</Text>{itemId ? <Button title="Return to item" icon="arrow-back" variant="outline" onPress={() => navigation.goBack()} style={{ marginTop: 12 }} /> : null}</Card> : null}
    <Card style={styles.safety}><Ionicons name="warning-outline" size={16} color="#916315" /><Text style={styles.safetyText}>Photos cannot determine microbial contamination, internal condition, handling history or whether food is safe to eat. Do not use this result to decide safety.</Text></Card>
  </ScrollView>;
}

const styles = StyleSheet.create({root:{flex:1,backgroundColor:colors.canvas},page:{padding:16,paddingBottom:28,gap:13},back:{flexDirection:'row',alignItems:'center',gap:7,alignSelf:'flex-start',paddingVertical:2},backText:{color:colors.forest,fontSize:9,fontWeight:'800'},small:{marginTop:5,color:colors.muted,fontSize:8,lineHeight:14},list:{gap:8,marginTop:12},loading:{padding:14,textAlign:'center',color:colors.muted,fontSize:9},resultHeader:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},resultTitle:{flex:1,color:colors.ink,fontSize:11,fontWeight:'850'},metrics:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:14},metric:{width:'47%',padding:10,borderRadius:11,backgroundColor:'#F4F8F4'},metricLabel:{color:colors.muted,fontSize:7},metricValue:{marginTop:4,color:colors.ink,fontSize:10,fontWeight:'850'},detailRow:{flexDirection:'row',justifyContent:'space-between',gap:12,marginTop:10,paddingTop:8,borderTopWidth:1,borderTopColor:colors.border},value:{color:colors.ink,fontSize:8,fontWeight:'750',textAlign:'right',flex:1},explanation:{marginTop:12,color:colors.ink,fontSize:9,lineHeight:16},warning:{marginTop:9,color:'#8a6119',fontSize:8,lineHeight:14},warningBox:{marginTop:13,padding:11,borderRadius:10,backgroundColor:'#fff6dd'},warningHeading:{color:'#8a6119',fontSize:8,fontWeight:'850'},warningText:{marginTop:5,color:'#8a6119',fontSize:8,lineHeight:13},tip:{flexDirection:'row',alignItems:'flex-start',gap:8,marginTop:12,padding:10,borderRadius:10,backgroundColor:colors.paleGreen},tipText:{flex:1,color:colors.forest,fontSize:8,lineHeight:14},disclaimer:{marginTop:12,color:colors.muted,fontSize:8,lineHeight:14},safety:{flexDirection:'row',alignItems:'flex-start',gap:8,backgroundColor:'#fff8e8'},safetyText:{flex:1,color:'#735c30',fontSize:8,lineHeight:14},scannerImage:{width:'100%',height:215,marginTop:11,borderRadius:12,backgroundColor:'#edf3ed'},photoActions:{flexDirection:'row',gap:8,marginTop:14,marginBottom:10},flex:{flex:1}});
