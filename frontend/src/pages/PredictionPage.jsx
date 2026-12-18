import WeatherCard from '../components/WeatherCard.jsx';
import '../components/india.css';
import React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarDays, CircleHelp, ShieldAlert, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { EmptyState, ImageWithFallback, LoadingBlock, PageHeader, Panel } from '../components/UI.jsx';

function readable(value) { return String(value || '').replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase()); }

export default function PredictionPage() {
  const [items, setItems] = useState([]);
  const [results, setResults] = useState({});
  const [conditions, setConditions] = useState({});
  function update(id, field, value) {
    setConditions(prev => ({...prev,[id]:{...prev[id],[field]:value}}));
    setResults(prev => ({...prev,[id]:null}));
  }
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { const data = await api('/api/food'); setItems(data.items || []); }
    catch (err) { setError(err.message || 'Inventory could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function predict(item) {
    setBusy(item.id); setError('');
    try {
      const data = await api('/api/ai/predict-expiry', { method: 'POST', body: { food_item_id: item.id, ...conditions[item.id] } });
      setResults(previous => ({ ...previous, [item.id]: data.prediction }));
      const refreshed = await api('/api/food'); setItems(refreshed.items || []);
    } catch (err) { setError(err.message || 'The reference estimate could not be created.'); }
    finally { setBusy(''); }
  }

  return <>
    <PageHeader eyebrow="TRANSPARENT REFERENCE ESTIMATES" title="Predict estimated shelf life" subtitle="Indian NHB guidance for selected fruits, with USDA FoodKeeper as a fallback. Check the source for each estimate." />
    <WeatherCard />
    <div className="notice notice-warning prediction-safety-note"><ShieldAlert size={17} /><span>A saved estimate, date, freshness score, or photograph cannot establish whether food is safe. Manufacturer dates are kept separate and are never extended.</span></div>
    {error && <div className="inline-error" role="alert"><AlertTriangle size={16} /> {error} <button onClick={() => load()}>Reload</button></div>}
    {loading ? <LoadingBlock label="Loading your food inventory…" /> : items.length === 0 ? <EmptyState icon={Sparkles} title="Add a real food item first" copy="The estimator needs an item, storage type and purchase date. It will ask for more information if the reference does not support a numeric estimate." action={<Link className="button button-primary" to="/app/inventory/new">Add food</Link>} /> : <div className="prediction-tool-list">{items.map(item => {
      const result = results[item.id];
      const dates = result?.estimated_expiry_date ? `${result.estimated_expiry_date}${result.estimated_expiry_date_upper && result.estimated_expiry_date_upper !== result.estimated_expiry_date ? ` to ${result.estimated_expiry_date_upper}` : ''}` : null;
      return <Panel key={item.id} className="prediction-tool-card"><div className="prediction-item-row"><ImageWithFallback src={item.image_url} name={item.name} category={item.category} alt={item.name} /><div className="prediction-item-copy"><strong>{item.name}</strong><small>{item.category} · {item.storage_type} · Bought {item.purchase_date}</small><small>Package date: {item.manufacturer_expiry_date || 'not recorded'} · Opened: {item.opening_date || 'not recorded'}</small></div><button className="button button-primary button-small" disabled={busy === item.id} onClick={() => predict(item)}>{busy === item.id ? 'Estimating…' : 'Predict expiry'}</button><Link className="icon-button" to={`/app/inventory/${item.id}`} aria-label={`Open ${item.name}`}><ArrowRight size={17} /></Link></div>
        {item.category === 'Fruits' && <div className="india-fields">
          <label>Harvest date (optional)<input type="date" max={item.purchase_date} disabled={busy===item.id} value={conditions[item.id]?.harvest_date || ''} onChange={e=>update(item.id,'harvest_date',e.target.value)}/></label>
          <label>Storage humidity (%)<input type="number" min="0" max="100" disabled={busy===item.id} value={conditions[item.id]?.storage_humidity ?? ''} placeholder="Measured, if known" onChange={e=>update(item.id,'storage_humidity',e.target.value)}/></label>
          <small>NHB · Mature green mango or litchi at room temperature, or papaya at 10–13 °C and 85–90% RH. Use actual harvest date only. Set temperature and condition in Edit details. Extra inputs apply to this estimate.</small>
        </div>}
        {result && <div className="prediction-result"><div className="prediction-result-header"><span className="status-badge status-unknown"><CircleHelp size={12} /> {readable(result.freshness_category)}</span><span className="prediction-confidence">{readable(result.confidence?.level)} confidence · not calibrated</span></div>{dates ? <div className="prediction-date-result"><CalendarDays size={17} /><div><small>Estimated reference window</small><strong>{dates}</strong><span>{result.estimated_remaining_days_range ? `${[...new Set(result.estimated_remaining_days_range)].join('–')} days from today` : ''}</span></div></div> : <div className="notice notice-neutral"><CircleHelp size={16} /><span>No numeric date was returned. {result.requires_more_information?.length ? `More information needed: ${result.requires_more_information.join(', ').replaceAll('_', ' ')}.` : 'The available source did not support a numeric range.'}</span></div>}{result.freshness_score !== null && result.freshness_score !== undefined && <div className="reference-score"><span>Elapsed reference-window marker</span><strong>{result.freshness_score}/100</strong><div><i style={{ width: `${result.freshness_score}%` }} /></div><small>This is a time-within-guideline indicator, not a freshness measurement or safety score.</small></div>}{result.visible_condition_observation?.appearance && <p><strong>Photo · </strong>{result.visible_condition_observation.appearance}</p>}<p className="prediction-explanation">{result.explanation}</p>{result.warnings?.length ? <ul className="prediction-warning-list">{result.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul> : null}<div className="prediction-source"><span>{result.reference_name} · {result.reference_version}</span>{result.reference_url && <a href={result.reference_url} target="_blank" rel="noreferrer">View source ↗</a>}</div></div>}
      </Panel>;
    })}</div>}
  </>;
}
