import React from 'react';
import { useEffect, useState } from 'react';
import { Filter, Plus, Search, SlidersHorizontal, TriangleAlert, Warehouse } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import FoodForm from '../components/FoodForm.jsx';
import { EmptyState, FreshnessBadge, ImageWithFallback, LoadingBlock, PageHeader } from '../components/UI.jsx';

export default function InventoryPage({ createOnLoad = false }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]); const [categories, setCategories] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [search, setSearch] = useState(''); const [category, setCategory] = useState(''); const [storage, setStorage] = useState(''); const [sort, setSort] = useState('expiry'); const [showForm, setShowForm] = useState(createOnLoad); const [toast, setToast] = useState('');
  useEffect(() => { api('/api/food/categories').then(r => setCategories(r.categories)).catch(e => setError(e.message)); }, []);
  useEffect(() => setShowForm(createOnLoad), [createOnLoad]);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ sort }); if (search.trim()) query.set('q', search.trim()); if (category) query.set('category', category); if (storage) query.set('storage', storage);
      api(`/api/food?${query}`).then(r => { if (active) setItems(r.items); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [search, category, storage, sort]);
  const saved = item => { setShowForm(false); setToast(`${item.name} added to your pantry.`); setTimeout(() => setToast(''), 3500); navigate(`/app/inventory/${item.id}`); };
  const titleAction = <button className="button button-primary" onClick={() => setShowForm(true)}><Plus size={16} /> Add food</button>;
  return <>
    <PageHeader eyebrow="YOUR KITCHEN, IN ONE VIEW" title="Food inventory" subtitle="The real food you have, the dates you recorded, and what to use next." actions={titleAction} />
    <div className="inventory-toolbar"><label className="search-control"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search food or notes…" aria-label="Search inventory" /></label><label className="filter-control"><Filter size={15} /><select aria-label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c => <option key={c.id}>{c.name}</option>)}</select></label><label className="filter-control"><Warehouse size={15} /><select aria-label="Filter by storage" value={storage} onChange={e => setStorage(e.target.value)}><option value="">All storage</option><option>Refrigerator</option><option>Freezer</option><option>Room Temperature</option><option>Pantry</option></select></label><label className="filter-control"><SlidersHorizontal size={15} /><select aria-label="Sort items" value={sort} onChange={e => setSort(e.target.value)}><option value="expiry">Sort: expiry</option><option value="name">Sort: name</option></select></label></div>
    {error && <div className="inline-error"><TriangleAlert size={16} /> {error} <button onClick={() => window.location.reload()}>Retry</button></div>}
    <div className="inventory-results"><div className="result-count"><strong>{loading ? '…' : items.length}</strong> {items.length === 1 ? 'food item' : 'food items'}{category ? ` · ${category}` : ''}</div>
      {loading ? <LoadingBlock label="Reading your inventory…" /> : items.length ? <div className="inventory-list">{items.map(item => { const due = item.manufacturer_expiry_date || item.estimated_expiry_date; return <Link to={`/app/inventory/${item.id}`} className="inventory-card" key={item.id}><ImageWithFallback src={item.image_url} alt={item.name} name={item.name} category={item.category} className="inventory-photo" /><div className="inventory-main"><span className="inventory-category">{item.category} <i>·</i> {item.storage_type}</span><h2>{item.name}</h2><p>{item.quantity} {item.unit}{item.opening_date ? ` · opened ${item.opening_date}` : ''}</p></div><div className="inventory-date"><FreshnessBadge dueDate={due} estimated={!item.manufacturer_expiry_date && !!item.estimated_expiry_date} /><small>{item.manufacturer_expiry_date ? `Label date ${item.manufacturer_expiry_date}` : item.estimated_expiry_date ? `Estimate ${item.estimated_expiry_date}` : 'No date recorded'}</small></div><span className="inventory-arrow">→</span></Link>; })}</div> : <EmptyState icon={Warehouse} title={search || category || storage ? 'No matching food found' : 'Your pantry is ready when you are'} copy={search || category || storage ? 'Try a different search or remove a filter.' : 'Add a real food item and a photo. FoodGuard will keep its label date separate from any estimate.'} action={!search && !category && !storage ? <button className="button button-primary" onClick={() => setShowForm(true)}><Plus size={16} /> Add your first food</button> : null} />}
    </div>
    <div className="safety-inline"><TriangleAlert size={16} /><span>Past dates and estimates are prompts to check the package and storage history—not proof that food is unsafe.</span><a href="https://www.fsis.usda.gov/food-safety" target="_blank" rel="noreferrer">Safety guidance ↗</a></div>
    {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowForm(false); }}><section className="modal-card modal-large" role="dialog" aria-modal="true" aria-labelledby="food-modal-title"><header className="modal-header"><div><span className="eyebrow">YOUR PANTRY</span><h2 id="food-modal-title">Add food</h2></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Close form">×</button></header><FoodForm onSaved={saved} onCancel={() => setShowForm(false)} /></section></div>}
    {toast && <div className="toast-message">{toast}</div>}
  </>;
}
