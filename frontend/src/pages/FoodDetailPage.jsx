import React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Camera, Check, Clock3, Edit3, Leaf, Package, ShieldAlert, Sparkles, Trash2, Utensils, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, apiUpload } from '../api.js';
import FoodForm from '../components/FoodForm.jsx';
import { CameraNotice, FreshnessBadge, ImageWithFallback, LoadingBlock, Panel } from '../components/UI.jsx';

const formatRisk = value => String(value || 'unknown').replaceAll('_', ' ');

export default function FoodDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [imageHistory, setImageHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const uploadInput = useRef(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [food, records] = await Promise.all([api(`/api/food/${id}`), api('/api/ai/history')]);
      setItem(food.item);
      const predictions = (records.history || []).filter(row => row.food_item_id === id);
      const analyses = (records.image_analysis_history || []).filter(row => row.food_item_id === id);
      setHistory(predictions);
      setImageHistory(analyses);
      setPrediction(predictions.find(row => row.prediction_id === food.item.last_prediction_id)?.result || null);
      if (analyses.length) setAnalysis(analyses[0].result);
    } catch (err) { setError(err.message || 'Food item could not be loaded.'); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  if (loading) return <LoadingBlock label="Opening this food item…" />;
  if (error && !item) return <div className="page-error"><AlertTriangle size={20} /><div><strong>Item unavailable</strong><p>{error}</p><Link className="button button-secondary" to="/app/inventory">Back to inventory</Link></div></div>;
  if (!item) return null;

  const due = item.manufacturer_expiry_date || item.estimated_expiry_date;
  const saveEdited = updated => { setItem(updated); setPrediction(null); setShowEdit(false); setError(''); };

  async function predict() {
    setBusy('predict'); setError('');
    try { const result = await api('/api/ai/predict-expiry', { method: 'POST', body: { food_item_id: id } }); setPrediction(result.prediction); await load(); }
    catch (err) { setError(err.message || 'Could not create an estimate.'); }
    finally { setBusy(''); }
  }

  async function analyze(file) {
    if (!file) return;
    setBusy('image'); setError('');
    try {
      const form = new FormData(); form.append('image', file); form.append('food_item_id', id);
      const result = await apiUpload('/api/ai/analyze-freshness', form);
      setAnalysis(result.analysis); setImageHistory(prev => [{ id: result.analysis.image_id, image_url: result.analysis.image_url, result: result.analysis, created_at: new Date().toISOString() }, ...prev]);
      setItem(prev => ({ ...prev, image_url: result.analysis.image_url }));
    } catch (err) { setError(err.message || 'Photo analysis failed.'); }
    finally { setBusy(''); if (uploadInput.current) uploadInput.current.value = ''; }
  }

  async function record(outcome) {
    const value = window.prompt(`How much of ${item.name} should be recorded as ${outcome}? Current amount: ${item.quantity} ${item.unit}`, String(item.quantity));
    if (value === null) return;
    const quantity = Number(value);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > Number(item.quantity)) { setError('Enter a quantity greater than zero and no more than the current amount.'); return; }
    const reason = outcome === 'waste' ? window.prompt('Optional reason for recording this food as waste (e.g. expired, damaged):', 'expired') : undefined;
    if (outcome === 'waste' && reason === null) return;
    setBusy('record'); setError('');
    try { const result = await api(`/api/food/${id}/${outcome === 'waste' ? 'waste' : 'consume'}`, { method: 'POST', body: { quantity, ...(outcome === 'waste' ? { reason: reason || 'user_recorded' } : {}) } }); setItem(result.item); }
    catch (err) { setError(err.message || 'Could not record that activity.'); }
    finally { setBusy(''); }
  }

  async function archive() {
    if (!window.confirm(`Remove ${item.name} from your active inventory? Its consumption and waste history will be preserved.`)) return;
    setBusy('archive'); setError('');
    try { await api(`/api/food/${id}`, { method: 'DELETE' }); navigate('/app/inventory', { replace: true }); }
    catch (err) { setError(err.message || 'Could not remove this item.'); }
    finally { setBusy(''); }
  }

  return <>
    <Link to="/app/inventory" className="back-link"><ArrowLeft size={14} /> Back to inventory</Link>
    <header className="page-header"><div><span className="eyebrow">{item.category} · {item.storage_type}</span><h1>{item.name}</h1><p>{item.quantity} {item.unit}{item.opening_date ? ` · opened ${item.opening_date}` : ''}</p></div><div className="page-header-actions"><button className="button button-secondary button-small" onClick={() => setShowEdit(true)}><Edit3 size={14} /> Edit details</button><button className="icon-button" onClick={archive} disabled={busy === 'archive'} aria-label="Remove from active inventory"><Trash2 size={17} /></button></div></header>
    {error && <div className="inline-error" role="alert"><AlertTriangle size={16} />{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    <div className="detail-layout"><div className="detail-main">
      <div className="detail-photo-card"><ImageWithFallback src={item.image_url} name={item.name} category={item.category} alt={`${item.name} food photograph`} className="detail-photo" /><span className="photo-caption">Actual item photograph</span></div>
      <Panel title="Item details" subtitle="Dates on the package stay separate from estimates." action={<FreshnessBadge dueDate={due} estimated={!item.manufacturer_expiry_date && !!item.estimated_expiry_date} />}>
        <div className="detail-fields"><div><small>Purchase date</small><strong>{item.purchase_date}</strong></div><div><small>Opened</small><strong>{item.opening_date || 'Not recorded'}</strong></div><div><small>Manufactured</small><strong>{item.manufacture_date || 'Not recorded'}</strong></div><div><small>Manufacturer date</small><strong>{item.manufacturer_expiry_date || 'Not recorded'}</strong></div><div><small>Storage temperature</small><strong>{item.storage_temperature_c == null ? 'Not recorded' : `${item.storage_temperature_c} °C`}</strong></div><div><small>Packaging</small><strong>{item.packaging_type || 'Not recorded'}</strong></div><div><small>Initial condition</small><strong>{item.initial_condition || 'Not recorded'}</strong></div><div><small>Unit cost</small><strong>{item.unit_cost == null ? 'Not recorded' : `$${Number(item.unit_cost).toFixed(2)}`}</strong></div><div><small>Quantity remaining</small><strong>{item.quantity} {item.unit}</strong></div></div>
        <div className="date-status"><Clock3 size={14} />{item.manufacturer_expiry_date ? `Label date: ${item.manufacturer_expiry_date} · not an AI prediction` : item.estimated_expiry_date ? `Estimated date: ${item.estimated_expiry_date} · reference window only` : 'No recorded manufacturer date or supported estimate.'}</div>
        {item.notes && <div className="notes-panel"><h2>Notes</h2><p>{item.notes}</p></div>}
      </Panel>
      <Panel title="Expiry estimate" subtitle="For NHB harvest inputs, open Expiry estimate. Dates are quality guidance only." className="prediction-panel" action={<button className="button button-secondary button-small" onClick={predict} disabled={busy === 'predict'}><Sparkles size={14} />{busy === 'predict' ? 'Estimating…' : prediction ? 'Refresh estimate' : 'Predict expiry'}</button>}>
        {prediction ? <div className="prediction-result"><div className="prediction-result-head"><span className="metric-icon"><Leaf size={16} /></span><div><strong>{prediction.reference_product || 'No numeric reference match'}</strong><small>Method: {prediction.model_type?.replaceAll('_', ' ') || 'rules-based estimate'} · confidence {prediction.confidence?.level || 'low'}</small></div><span className="badge-muted">{formatRisk(prediction.spoilage_risk)}</span></div><div className="prediction-metrics"><div><small>Estimated remaining</small><strong>{prediction.estimated_remaining_days == null ? '—' : `${prediction.estimated_remaining_days} days`}</strong></div><div><small>Date window</small><strong>{prediction.estimated_expiry_date || 'Not estimated'}{prediction.estimated_expiry_date_upper && prediction.estimated_expiry_date_upper !== prediction.estimated_expiry_date ? ` – ${prediction.estimated_expiry_date_upper}` : ''}</strong></div><div><small>Reference score</small><strong>{prediction.freshness_score == null ? '—' : prediction.freshness_score}<span className="score-out-of"> / 100</span></strong></div></div><div className="prediction-explanation"><strong>{String(prediction.freshness_category || 'Not assessed').replaceAll('_', ' ')}</strong><p>{prediction.explanation}</p><small>Reference: <a href={prediction.reference_url} target="_blank" rel="noreferrer">{prediction.reference_name} v{prediction.reference_version}</a>. {prediction.confidence?.meaning}</small></div>{prediction.storage_recommendation && <div className="notice notice-neutral"><Package size={15} /><span>{prediction.storage_recommendation}</span></div>}{prediction.warnings?.length > 0 && <ul className="warning-list">{prediction.warnings.map((warning, i) => <li key={i}><AlertTriangle size={13} />{warning}</li>)}</ul>}<div className="notice notice-warning"><ShieldAlert size={16} /><span>{prediction.food_safety_warning}</span></div></div> : <div className="prediction-placeholder"><span className="prediction-placeholder-icon"><Sparkles size={19} /></span><div><strong>Estimate only when the reference supports it</strong><p>The tool asks for missing details and withholds a numeric window when no item-specific reference matches.</p></div></div>}
        {history.length > 0 && <div className="history-list">{history.slice(0, 4).map(row => <div key={row.id} className="history-row"><span className="history-dot" /><div><strong>{String(row.result?.freshness_category || 'estimate').replaceAll('_', ' ')}</strong><small>{new Date(row.created_at).toLocaleString()}</small></div></div>)}</div>}
      </Panel>
      <Panel title="Visible photo cues" subtitle="Low-confidence OpenCV color observations. Not a spoilage classifier." action={<label className="button button-secondary button-small"><Camera size={14} />{busy === 'image' ? 'Reviewing…' : 'Analyze photo'}<input ref={uploadInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden disabled={busy === 'image'} onChange={event => analyze(event.target.files?.[0])} /></label>}>
        <CameraNotice />{analysis ? <div className="vision-result"><span className="status-badge status-soon">{analysis.confidence || 'low'} confidence</span><strong>{analysis.visible_cue || 'Not assessed'}</strong><ul>{(analysis.visible_cue_details || []).map((line, i) => <li key={i}>{line}</li>)}</ul><p className="muted-copy">{analysis.disclaimer}</p></div> : <div className="prediction-placeholder"><span className="prediction-placeholder-icon"><Camera size={18} /></span><div><strong>Use a clear photo of this actual item</strong><p>Discoloration/contrast heuristics are available for selected produce categories only.</p></div></div>}{imageHistory.length > 0 && <p className="muted-copy">{imageHistory.length} saved photo review{imageHistory.length === 1 ? '' : 's'} · most recent {new Date(imageHistory[0].created_at).toLocaleString()}</p>}
      </Panel>
      <div className="safety-inline"><ShieldAlert size={16} /><span>A photo, date or numeric quality score cannot show microbial contamination or determine whether this item is safe to eat.</span><a href="https://www.fsis.usda.gov/food-safety" target="_blank" rel="noreferrer">USDA FSIS</a></div>
    </div><aside className="detail-side"><Panel title="Pantry actions" subtitle="Record quantities against the saved item."><div className="action-stack"><button className="button button-primary" onClick={() => record('consume')} disabled={!!busy}><Utensils size={15} /> Record consumed</button><button className="button button-secondary" onClick={() => record('waste')} disabled={!!busy}><Trash2 size={15} /> Record food waste</button><button className="button button-secondary" onClick={() => uploadInput.current?.click()} disabled={!!busy}><Camera size={15} /> Scan / review photo</button></div></Panel>
      <Panel title="Record summary" subtitle="Dates used in this inventory item"><div className="detail-fields"><div><small>Food category</small><strong>{item.category}</strong></div><div><small>Storage location</small><strong>{item.storage_type}</strong></div><div><small>Created</small><strong>{new Date(item.created_at).toLocaleDateString()}</strong></div><div><small>Last updated</small><strong>{new Date(item.updated_at).toLocaleDateString()}</strong></div></div></Panel>
      <div className="safety-card"><AlertTriangle size={17} /><strong>Check the label and handling history.</strong><span>FoodGuard estimates are for organizing a pantry and do not certify safety.</span><a className="safety-link" href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/danger-zone-40f-140f" target="_blank" rel="noreferrer">USDA temperature guidance ↗</a></div></aside></div>
    {showEdit && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowEdit(false); }}><section className="modal-card modal-large" role="dialog" aria-modal="true" aria-labelledby="edit-food-title"><header className="modal-header"><div><span className="eyebrow">UPDATE PANTRY RECORD</span><h2 id="edit-food-title">Edit {item.name}</h2></div><button className="icon-button" onClick={() => setShowEdit(false)} aria-label="Close edit form"><X size={17} /></button></header><FoodForm item={item} onSaved={saveEdited} onCancel={() => setShowEdit(false)} /></section></div>}
  </>;
}
