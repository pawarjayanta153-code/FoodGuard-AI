import React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Camera, ImagePlus, LoaderCircle, X } from 'lucide-react';
import { api, apiUpload } from '../api.js';

function localToday() { const value = new Date(); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; }
const EMPTY = { name: '', category: 'Fruits', storage_type: 'Refrigerator', purchase_date: localToday(), opening_date: '', manufacture_date: '', manufacturer_expiry_date: '', quantity: '1', unit: 'item', storage_temperature_c: '', packaging_type: '', initial_condition: '', unit_cost: '', notes: '' };

export default function FoodForm({ item = null, onSaved, onCancel }) {
  const [values, setValues] = useState(item ? { ...EMPTY, ...item, quantity: String(item.quantity), unit_cost: item.unit_cost ?? '', storage_temperature_c: item.storage_temperature_c ?? '' } : EMPTY);
  const [categories, setCategories] = useState([]);
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => photo ? URL.createObjectURL(photo) : '', [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { api('/api/food/categories').then(r => { setCategories(r.categories); if (!item && r.categories.length) setValues(v => ({ ...v, category: r.categories[0].name })); }).catch(e => setError(e.message)); }, [item]);
  const change = event => setValues(v => ({ ...v, [event.target.name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    if (!item && !photo) { setError('Add a photograph of this food item before saving.'); return; }
    if (photo && photo.size > 8 * 1024 * 1024) { setError('Choose an image smaller than 8 MB.'); return; }
    setBusy(true);
    try {
      const form = new FormData();
      Object.entries(values).forEach(([key, value]) => { if (value !== null && value !== undefined) form.append(key, value); });
      if (photo) form.append('image', photo);
      const result = await apiUpload(item ? `/api/food/${item.id}` : '/api/food', form, item ? 'PUT' : 'POST');
      onSaved?.(result.item);
    } catch (e) { setError(e.message || 'Unable to save this food item.'); }
    finally { setBusy(false); }
  };
  const imageSrc = preview || item?.image_url;
  return <form className="food-form" onSubmit={submit}>
    <div className="form-section-label">ITEM DETAILS <span>Fields marked * are required</span></div>
    <div className="food-form-grid"><label>Food name *<input name="name" value={values.name} onChange={change} placeholder="Apple / सफरचंद / आंबा" required maxLength={160} /></label><label>Category *<select name="category" value={values.category} onChange={change} required>{categories.map(c => <option key={c.id}>{c.name}</option>)}</select></label><label>Storage type *<select name="storage_type" value={values.storage_type} onChange={change} required><option>Refrigerator</option><option>Freezer</option><option>Room Temperature</option><option>Pantry</option></select></label><label>Quantity *<div className="quantity-row"><input name="quantity" type="number" min="0.001" step="0.001" value={values.quantity} onChange={change} required /><select name="unit" value={values.unit} onChange={change}><option>item</option><option>pieces</option><option>kg</option><option>g</option><option>lb</option><option>oz</option><option>L</option><option>ml</option><option>pack</option><option>loaf</option></select></div></label></div>
    <div className="form-section-label">DATES & CONDITIONS <span>Manufacturer dates stay separate from estimates</span></div>
    <div className="food-form-grid"><label>Purchase date *<input max={localToday()} name="purchase_date" type="date" value={values.purchase_date} onChange={change} required /></label><label>Opening date (cut or opened only)<input max={localToday()} name="opening_date" type="date" value={values.opening_date || ''} onChange={change} /></label><label>Manufacture date<input name="manufacture_date" type="date" value={values.manufacture_date || ''} onChange={change} /></label><label>Manufacturer expiry / use-by date<input name="manufacturer_expiry_date" type="date" value={values.manufacturer_expiry_date || ''} onChange={change} /></label><label>Storage temperature (°C)<input name="storage_temperature_c" type="number" step="0.1" value={values.storage_temperature_c ?? ''} onChange={change} placeholder="Optional" /></label><label>Package type<input name="packaging_type" value={values.packaging_type || ''} onChange={change} placeholder="e.g. sealed carton" maxLength={80} /></label><label>Initial condition<select name="initial_condition" value={values.initial_condition || ''} onChange={change}><option value="">Not recorded</option><option>Good</option><option>Mature green</option><option>Spoiled</option><option>Ripe</option><option>Overripe</option><option>Bruised</option><option>Damaged</option><option>Other</option></select></label><label>Unit cost (optional)<input name="unit_cost" type="number" min="0" step="0.01" value={values.unit_cost || ''} onChange={change} placeholder="For loss estimates" /></label></div>
    <small>अख्ख्या, न कापलेल्या सुट्या फळासाठी Opening date रिकामी ठेवा. Enter measured storage temperature, not outdoor weather.</small><label className="full-field">Notes<textarea name="notes" value={values.notes || ''} onChange={change} rows="3" maxLength={4000} placeholder="Package instructions, storage notes or other details" /></label>
    <div className="form-section-label">FOOD PHOTOGRAPH <span>Use an actual photo of this item · JPEG, PNG or WebP · max 8 MB</span></div>
    <label className={`photo-drop${imageSrc ? ' has-photo' : ''}`}>{imageSrc ? <img src={imageSrc} alt="Selected food" /> : <span className="photo-drop-icon"><ImagePlus size={20} /></span>}<span><strong>{photo ? photo.name : item?.image_url ? 'Replace this item photo' : 'Add a clear photo of this food'}</strong><small>Camera or photo library</small></span><Camera size={18} /><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => setPhoto(e.target.files?.[0] || null)} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions"><button type="button" className="button button-quiet" onClick={onCancel}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16} /> Saving…</> : item ? 'Save changes' : 'Add to inventory'}</button></div>
  </form>;
}
