import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, imageUrl, upload } from '../api';
import { Button, Card, Empty, ErrorText, Field, FoodRow, Heading, SectionTitle, Tag } from '../components/UI';
import { colors } from '../theme';

const STORAGE_TYPES = ['Refrigerator', 'Freezer', 'Room Temperature', 'Pantry'];
const TODAY = () => { const value = new Date(); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; };

function createFoodForm(item) {
  if (!item) return { name: '', category: '', storage_type: 'Refrigerator', purchase_date: TODAY(), opening_date: '', manufacture_date: '', manufacturer_expiry_date: '', quantity: '1', unit: 'item', storage_temperature_c: '', packaging_type: '', initial_condition: '', notes: '', unit_cost: '' };
  return { name: item.name || '', category: item.category || 'Other', storage_type: item.storage_type || 'Refrigerator', purchase_date: item.purchase_date || TODAY(), opening_date: item.opening_date || '', manufacture_date: item.manufacture_date || '', manufacturer_expiry_date: item.manufacturer_expiry_date || '', quantity: String(item.quantity ?? '1'), unit: item.unit || 'item', storage_temperature_c: item.storage_temperature_c == null ? '' : String(item.storage_temperature_c), packaging_type: item.packaging_type || '', initial_condition: item.initial_condition || '', notes: item.notes || '', unit_cost: item.unit_cost == null ? '' : String(item.unit_cost) };
}

export function InventoryScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [storage, setStorage] = useState('');
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      const [food, categoryRows] = await Promise.all([api('/api/food'), api('/api/food/categories')]);
      setItems(food.items || []); setCategories(categoryRows.categories || []);
    } catch (err) { setError(err.message || 'Inventory could not be loaded.'); }
    finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const filtered = useMemo(() => items.filter(item => (!query || `${item.name} ${item.category}`.toLowerCase().includes(query.toLowerCase())) && (!category || item.category === category) && (!storage || item.storage_type === storage)), [items, query, category, storage]);
  const parent = navigation.getParent();
  return <ScrollView style={styles.root} contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.green} />}>
    <Heading eyebrow="YOUR STOCK, IN ONE PLACE" title="My pantry" subtitle={`${filtered.length} ${filtered.length === 1 ? 'food' : 'foods'} in view`} action={<Pressable style={styles.headerIcon} onPress={() => parent?.navigate('AddFood')}><Ionicons name="add" size={21} color={colors.forest} /></Pressable>} />
    {error ? <ErrorText message={error} /> : null}
    <View style={styles.search}><Ionicons name="search-outline" color={colors.muted} size={16} /><TextInput value={query} onChangeText={setQuery} placeholder="Search your food" placeholderTextColor="#98A69B" style={styles.searchInput} returnKeyType="search" /></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}><Chip label="All categories" active={!category} onPress={() => setCategory('')} />{categories.map(row => <Chip key={row.id} label={row.name} active={category === row.name} onPress={() => setCategory(category === row.name ? '' : row.name)} />)}</ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}><Chip label="Any storage" active={!storage} onPress={() => setStorage('')} />{STORAGE_TYPES.map(row => <Chip key={row} label={row} active={storage === row} onPress={() => setStorage(storage === row ? '' : row)} />)}</ScrollView>
    <SectionTitle title="Food items" action="Add food" onAction={() => parent?.navigate('AddFood')} />
    {filtered.length ? <View style={styles.list}>{filtered.map(item => <FoodRow key={item.id} item={item} onPress={() => parent?.navigate('FoodDetail', { food_item_id: item.id })} />)}</View> : <Empty title={items.length ? 'No foods match those filters' : 'Start with one food item'} body={items.length ? 'Try another category or search term.' : 'Add an actual food photo and a few label/storage details to keep your pantry up to date.'} action={items.length ? 'Clear filters' : 'Add food'} onAction={() => items.length ? (setCategory(''), setStorage(''), setQuery('')) : parent?.navigate('AddFood')} />}
  </ScrollView>;
}

function Chip({ label, active, onPress }) { return <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>; }

export function AddFoodScreen({ navigation, route }) {
  const editingItem = route.params?.item || null;
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(() => createFoodForm(editingItem));
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  React.useEffect(() => { api('/api/food/categories').then(result => { const rows = result.categories || []; setCategories(rows); if (rows.length) setForm(prev => ({ ...prev, category: prev.category || rows[0].name })); }).catch(err => setError(err.message)); }, []);
  const change = key => value => setForm(prev => ({ ...prev, [key]: value }));

  async function pickPhoto(camera) {
    setError('');
    try {
      let result;
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setError('Allow camera access to photograph this food item.'); return; }
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { setError('Allow photo-library access to add this food item.'); return; }
        result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      }
      if (!result.canceled && result.assets?.[0]) setPhoto(result.assets[0]);
    } catch (err) { setError(err.message || 'The photo could not be opened.'); }
  }

  async function submit() {
    if (!form.name.trim() || !form.category || (!photo && !editingItem)) { setError('Enter the food name and category, and add a photo of the actual item.'); return; }
    setError(''); setSaving(true);
    try {
      const body = new FormData();
      for (const [key, value] of Object.entries(form)) body.append(key, value == null ? '' : String(value));
      if (photo) body.append('image', { uri: photo.uri, name: photo.fileName || `food-${Date.now()}.jpg`, type: photo.mimeType || 'image/jpeg' });
      const result = await upload(editingItem ? `/api/food/${editingItem.id}` : '/api/food', body, editingItem ? 'PUT' : 'POST');
      navigation.replace('FoodDetail', { food_item_id: result.item.id });
    } catch (err) { setError(err.message || 'Food could not be saved.'); }
    finally { setSaving(false); }
  }

  return <ScrollView style={styles.root} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.forest} /><Text style={styles.backText}>Back to pantry</Text></Pressable>
    <Heading eyebrow={editingItem ? 'UPDATE YOUR INVENTORY' : 'ADD TO YOUR INVENTORY'} title={editingItem ? 'Edit food' : 'Add food'} subtitle="Use the package label and actual storage conditions wherever possible." />
    <Card style={styles.photoCard}><SectionTitle title="Photo of this item" /><Text style={styles.help}>A photo can help review visible cues; it cannot establish food safety.</Text>{photo ? <Image source={{ uri: photo.uri }} style={styles.preview} /> : null}<View style={styles.photoActions}><Button title={photo ? 'Retake photo' : 'Take photo'} icon="camera-outline" onPress={() => pickPhoto(true)} style={styles.flexButton} /><Button title="Choose photo" icon="images-outline" variant="outline" onPress={() => pickPhoto(false)} style={styles.flexButton} /></View></Card>
    <Card style={styles.formCard}><SectionTitle title="Food details" /><Field label="Food name" value={form.name} onChangeText={change('name')} placeholder="e.g. Strawberries" />
      <Text style={styles.label}>Category</Text><View style={styles.choiceGrid}>{categories.map(row => <Chip key={row.id} label={row.name} active={form.category === row.name} onPress={() => change('category')(row.name)} />)}</View>
      <Text style={styles.label}>Storage location</Text><View style={styles.choiceGrid}>{STORAGE_TYPES.map(row => <Chip key={row} label={row} active={form.storage_type === row} onPress={() => change('storage_type')(row)} />)}</View>
      <Text style={styles.formSection}>DATES <Text style={styles.optional}>Use YYYY-MM-DD; only purchase date is required.</Text></Text>
      <View style={styles.twoColumns}><Field label="Purchase date" value={form.purchase_date} onChangeText={change('purchase_date')} placeholder="YYYY-MM-DD" /><Field label="Opened on" value={form.opening_date} onChangeText={change('opening_date')} placeholder="Optional" /></View>
      <View style={styles.twoColumns}><Field label="Manufactured on" value={form.manufacture_date} onChangeText={change('manufacture_date')} placeholder="Optional" /><Field label="Manufacturer date" value={form.manufacturer_expiry_date} onChangeText={change('manufacturer_expiry_date')} placeholder="Package date" /></View>
      <Text style={styles.formSection}>QUANTITY & CONDITIONS <Text style={styles.optional}>Optional details improve tracking.</Text></Text>
      <View style={styles.twoColumns}><Field label="Quantity" value={form.quantity} onChangeText={change('quantity')} keyboardType="decimal-pad" /><Field label="Unit" value={form.unit} onChangeText={change('unit')} placeholder="item, g, ml" /></View>
      <View style={styles.twoColumns}><Field label="Storage temperature °C" value={form.storage_temperature_c} onChangeText={change('storage_temperature_c')} keyboardType="decimal-pad" placeholder="Optional" /><Field label="Packaging" value={form.packaging_type} onChangeText={change('packaging_type')} placeholder="e.g. sealed" /></View>
      <Field label="Initial condition" value={form.initial_condition} onChangeText={change('initial_condition')} placeholder="e.g. firm, undamaged" />
      <View style={styles.twoColumns}><Field label="Unit cost" value={form.unit_cost} onChangeText={change('unit_cost')} keyboardType="decimal-pad" placeholder="Optional" /><Field label="Notes" value={form.notes} onChangeText={change('notes')} placeholder="Optional" /></View>
      <ErrorText message={error} /><Button title={editingItem ? 'Save changes' : 'Save to inventory'} icon="checkmark" loading={saving} onPress={submit} /></Card>
  </ScrollView>;
}

export function FoodDetailScreen({ route, navigation }) {
  const itemId = route.params?.food_item_id;
  const [item, setItem] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordOutcome, setRecordOutcome] = useState('consumed');
  const [recordQuantity, setRecordQuantity] = useState('1');
  const parent = navigation.getParent();

  const load = useCallback(async () => {
    setError('');
    try {
      const [food, history] = await Promise.all([api(`/api/food/${itemId}`), api('/api/ai/history')]);
      setItem(food.item);
      const last = (history.history || []).find(row => row.food_item_id === itemId);
      if (last) setPrediction(last.result);
    } catch (err) { setError(err.message || 'This food item could not be loaded.'); }
  }, [itemId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function runPrediction() {
    setBusy(true); setError('');
    try { const result = await api('/api/ai/predict-expiry', { method: 'POST', body: { food_item_id: itemId } }); setPrediction(result.prediction); const detail = await api(`/api/food/${itemId}`); setItem(detail.item); }
    catch (err) { setError(err.message || 'Estimate could not be created.'); }
    finally { setBusy(false); }
  }
  async function openScanner() { parent?.navigate('Scanner', { food_item_id: itemId, category: item?.category }); }
  async function removeItem() {
    Alert.alert('Remove from active pantry?', 'This item will disappear from the active inventory. Consumption and waste history is preserved.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { try { await api(`/api/food/${itemId}`, { method: 'DELETE' }); navigation.navigate('Main', { screen: 'Inventory' }); } catch (err) { setError(err.message); } } }]);
  }
  async function record() {
    const amount = Number(recordQuantity);
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(item.quantity)) { setError('Enter a quantity greater than zero and no more than the current amount.'); return; }
    setBusy(true); setError('');
    try { await api(`/api/food/${itemId}/${recordOutcome === 'wasted' ? 'waste' : 'consume'}`, { method: 'POST', body: { quantity: amount, reason: recordOutcome === 'wasted' ? 'user_recorded' : undefined } }); setRecordOpen(false); await load(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (!item && !error) return <View style={styles.center}><Text style={styles.help}>Loading food item…</Text></View>;
  if (!item) return <View style={styles.page}><ErrorText message={error} /><Button title="Back to pantry" icon="arrow-back" variant="outline" onPress={() => navigation.goBack()} /></View>;
  const expiry = item.manufacturer_expiry_date || item.estimated_expiry_date;
  return <ScrollView style={styles.root} contentContainerStyle={styles.page}>
    <Pressable onPress={() => navigation.goBack()} style={styles.back}><Ionicons name="arrow-back" size={17} color={colors.forest} /><Text style={styles.backText}>Back</Text></Pressable>
    <Heading eyebrow={item.category.toUpperCase()} title={item.name} subtitle={`${item.quantity} ${item.unit} · ${item.storage_type}`} action={<Pressable onPress={removeItem} style={styles.headerIcon}><Ionicons name="trash-outline" size={17} color={colors.danger} /></Pressable>} />
    {error ? <ErrorText message={error} /> : null}
    {item.image_url ? <Image source={{ uri: imageUrl(item.image_url) }} style={styles.detailImage} /> : null}
    <Card><SectionTitle title="Food details" action="Edit" onAction={() => navigation.navigate('AddFood', { food_item_id: item.id, item })} /><View style={styles.detailGrid}>{[['Purchase date', item.purchase_date], ['Opened', item.opening_date || 'Not recorded'], ['Manufactured', item.manufacture_date || 'Not recorded'], ['Package date', item.manufacturer_expiry_date || 'Not recorded'], ['Storage', item.storage_type], ['Temperature', item.storage_temperature_c == null ? 'Not recorded' : `${item.storage_temperature_c} °C`], ['Packaging', item.packaging_type || 'Not recorded'], ['Initial condition', item.initial_condition || 'Not recorded'], ['Unit cost', item.unit_cost == null ? 'Not recorded' : `$${Number(item.unit_cost).toFixed(2)}`]].map(([label, value]) => <View key={label} style={styles.detailCell}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>)}</View>{expiry ? <View style={styles.dateBanner}><Ionicons name="calendar-outline" size={15} color={colors.forest} /><Text style={styles.dateText}>{item.manufacturer_expiry_date ? 'Manufacturer date' : 'Estimated date'}: {expiry}</Text></View> : null}{item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}</Card>
    <Card><SectionTitle title="Expiry estimate" /><Text style={styles.help}>A FoodKeeper reference estimate, not a safety result. The manufacturer date is never extended.</Text>{prediction ? <><View style={styles.predictionStats}><View><Text style={styles.detailLabel}>Estimated remaining</Text><Text style={styles.predictionValue}>{prediction.estimated_remaining_days == null ? '—' : `${prediction.estimated_remaining_days}d`}</Text></View><View><Text style={styles.detailLabel}>Reference window</Text><Text style={styles.predictionValue}>{prediction.estimated_remaining_days_range ? `${prediction.estimated_remaining_days_range[0]}–${prediction.estimated_remaining_days_range[1]}d` : 'Not numeric'}</Text></View><View><Text style={styles.detailLabel}>Confidence</Text><Text style={styles.confidence}>{prediction.confidence?.level || 'low'}</Text></View></View><Text style={styles.predictionExplanation}>{prediction.explanation}</Text>{(prediction.warnings || []).slice(0, 4).map((warning, i) => <Text key={i} style={styles.warning}>• {warning}</Text>)}</> : <Text style={styles.help}>Run a reference-backed estimate using this item’s saved dates and storage conditions.</Text>}<Button title={prediction ? 'Refresh estimate' : 'Predict estimated expiry'} icon="sparkles-outline" loading={busy} onPress={runPrediction} style={{ marginTop: 11 }} /></Card>
    <Card><SectionTitle title="Photo cues" /><Text style={styles.help}>OpenCV may note visible discoloration or contrast. A photo cannot reveal microorganisms or determine whether food is safe.</Text>{analysis ? <View style={styles.analysisBox}><Tag tone="orange">Visual review only</Tag><Text style={styles.analysisTitle}>{analysis.condition_category || 'Visual cues'}</Text>{(analysis.observations || []).map((cue, i) => <Text key={i} style={styles.warning}>• {cue}</Text>)}</View> : null}<Button title="Analyze another photo" icon="camera-outline" variant="outline" onPress={openScanner} style={{ marginTop: 10 }} /></Card>
    <Card><SectionTitle title="Inventory activity" /><View style={styles.recordRow}><Text style={styles.help}>Record what happened to this quantity.</Text><Text style={styles.detailValue}>{item.quantity} {item.unit} left</Text></View><View style={styles.actionRow}><Button title="Consumed" icon="restaurant-outline" onPress={() => { setRecordOutcome('consumed'); setRecordQuantity(String(item.quantity)); setRecordOpen(true); }} style={styles.flexButton} /><Button title="Wasted" icon="trash-outline" variant="outline" onPress={() => { setRecordOutcome('wasted'); setRecordQuantity(String(item.quantity)); setRecordOpen(true); }} style={styles.flexButton} /></View></Card>
    <View style={styles.safety}><Ionicons name="shield-checkmark-outline" size={17} color="#986a1d" /><Text style={styles.safetyText}>A date, numeric score or photograph cannot establish that a food is safe. Follow the package directions and official safe-handling advice.</Text></View>
    <Modal visible={recordOpen} transparent animationType="slide" onRequestClose={() => setRecordOpen(false)}><View style={styles.modalBackdrop}><View style={styles.modal}><Text style={styles.modalTitle}>{recordOutcome === 'wasted' ? 'Record food waste' : 'Record food consumed'}</Text><Text style={styles.help}>Available: {item.quantity} {item.unit}</Text><TextInput value={recordQuantity} onChangeText={setRecordQuantity} keyboardType="decimal-pad" style={styles.modalInput} placeholder="Quantity" /><ErrorText message={error} /><Button title="Save activity" loading={busy} onPress={record} /><Pressable onPress={() => setRecordOpen(false)} style={styles.cancel}><Text style={styles.backText}>Cancel</Text></Pressable></View></View></Modal>
  </ScrollView>;
}

const styles = StyleSheet.create({root:{flex:1,backgroundColor:colors.canvas},page:{padding:16,paddingBottom:28,gap:13},back:{flexDirection:'row',alignItems:'center',gap:7,alignSelf:'flex-start',paddingVertical:2},backText:{color:colors.forest,fontSize:9,fontWeight:'800'},headerIcon:{width:36,height:36,borderRadius:10,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:colors.border,backgroundColor:colors.white},search:{height:42,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:11,borderWidth:1,borderColor:colors.border,borderRadius:11,backgroundColor:colors.white},searchInput:{flex:1,color:colors.ink,fontSize:10},chipRow:{gap:7,paddingRight:12},chip:{paddingHorizontal:10,paddingVertical:7,borderWidth:1,borderColor:colors.border,borderRadius:99,backgroundColor:colors.white},chipActive:{borderColor:'#B7D7BE',backgroundColor:colors.paleGreen},chipText:{color:colors.muted,fontSize:8,fontWeight:'700'},chipTextActive:{color:colors.forest},list:{gap:8},photoCard:{gap:10},help:{marginTop:3,color:colors.muted,fontSize:8,lineHeight:14},photoActions:{flexDirection:'row',gap:8},flexButton:{flex:1,paddingHorizontal:5,minHeight:41},preview:{width:'100%',height:185,borderRadius:12,backgroundColor:'#edf3ed'},formCard:{gap:12},label:{color:colors.ink,fontSize:9,fontWeight:'800'},choiceGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},formSection:{paddingTop:8,borderTopWidth:1,borderTopColor:colors.border,color:colors.forest,fontSize:8,fontWeight:'900',letterSpacing:1},optional:{color:colors.muted,fontSize:7,fontWeight:'500',letterSpacing:0},twoColumns:{flexDirection:'row',gap:9},detailImage:{width:'100%',height:210,borderRadius:17,backgroundColor:'#edf3ed'},detailGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginTop:14},detailCell:{width:'30%',minHeight:38},detailLabel:{color:colors.muted,fontSize:7},detailValue:{marginTop:3,color:colors.ink,fontSize:8,fontWeight:'750'},dateBanner:{flexDirection:'row',alignItems:'center',gap:7,marginTop:12,padding:9,borderRadius:9,backgroundColor:colors.paleGreen},dateText:{color:colors.forest,fontSize:8,fontWeight:'800'},notes:{marginTop:10,color:colors.muted,fontSize:9,lineHeight:15},predictionStats:{flexDirection:'row',justifyContent:'space-between',gap:8,marginTop:14,padding:11,borderRadius:11,backgroundColor:'#f4f8f4'},predictionValue:{marginTop:4,color:colors.ink,fontSize:11,fontWeight:'900'},confidence:{marginTop:4,color:'#91600d',fontSize:8,fontWeight:'800'},predictionExplanation:{marginTop:11,color:colors.ink,fontSize:9,lineHeight:15},warning:{marginTop:8,color:'#8b641d',fontSize:8,lineHeight:14},analysisBox:{marginTop:12,padding:12,borderRadius:11,backgroundColor:'#fff7e4'},analysisTitle:{marginTop:7,color:colors.ink,fontSize:10,fontWeight:'850'},recordRow:{flexDirection:'row',justifyContent:'space-between',gap:10,alignItems:'center',marginTop:9},actionRow:{flexDirection:'row',gap:8,marginTop:12},safety:{flexDirection:'row',alignItems:'flex-start',gap:8,padding:12,borderRadius:12,backgroundColor:'#fff8e8'},safetyText:{flex:1,color:'#735c30',fontSize:8,lineHeight:14},center:{flex:1,alignItems:'center',justifyContent:'center'},modalBackdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(14,31,19,.42)'},modal:{padding:20,paddingBottom:28,borderTopLeftRadius:20,borderTopRightRadius:20,backgroundColor:colors.white,gap:12},modalTitle:{color:colors.ink,fontSize:17,fontWeight:'850'},modalInput:{height:46,paddingHorizontal:12,borderWidth:1,borderColor:colors.border,borderRadius:10,color:colors.ink},cancel:{alignItems:'center',paddingVertical:7}});
