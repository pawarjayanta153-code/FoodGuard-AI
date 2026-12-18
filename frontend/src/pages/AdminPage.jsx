import React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Activity, Ban, Check, Database, Plus, ShieldCheck, TriangleAlert, WandSparkles, Users } from 'lucide-react';
import { api } from '../api.js';
import { LoadingBlock, PageHeader, Panel } from '../components/UI.jsx';

export default function AdminPage() {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [reference, setReference] = useState(null);
  const [referenceQuery, setReferenceQuery] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async (term = search) => {
    const [a, u, c, p, r] = await Promise.all([
      api('/api/admin/analytics'),
      api(`/api/admin/users${term ? `?q=${encodeURIComponent(term)}` : ''}`),
      api('/api/admin/categories'),
      api('/api/admin/predictions'),
      api('/api/admin/reference-data?limit=15'),
    ]);
    setAnalytics(a); setUsers(u.users); setCategories(c.categories); setPredictions(p.predictions); setReference(r);
  }, [search]);
  useEffect(() => { load().catch(err => setError(err.message)); }, [load]);

  async function updateUser(userId, body) {
    setBusy(userId); setError(''); setMessage('');
    try { await api(`/api/admin/users/${userId}`, { method: 'PATCH', body }); await load(); setMessage('User record updated.'); }
    catch (err) { setError(err.message || 'User could not be updated.'); }
    finally { setBusy(''); }
  }
  async function createCategory(event) {
    event.preventDefault();
    const name = newCategory.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) { setError('Provide a category name using letters or numbers.'); return; }
    setBusy('category'); setError(''); setMessage('');
    try { await api('/api/admin/categories', { method: 'POST', body: { name, slug } }); setNewCategory(''); await load(); setMessage('Category added.'); }
    catch (err) { setError(err.message || 'Category could not be added.'); }
    finally { setBusy(''); }
  }
  async function toggleCategory(category) {
    setBusy(`category-${category.id}`); setError(''); setMessage('');
    try { await api(`/api/admin/categories/${category.id}`, { method: 'PATCH', body: { is_active: !category.is_active } }); await load(); setMessage(`${category.name} is now ${category.is_active ? 'inactive' : 'active'}.`); }
    catch (err) { setError(err.message || 'Category could not be updated.'); }
    finally { setBusy(''); }
  }

  async function searchReference(event) {
    event.preventDefault(); setBusy('reference'); setError('');
    try { setReference(await api(`/api/admin/reference-data?limit=15${referenceQuery.trim() ? `&q=${encodeURIComponent(referenceQuery.trim())}` : ''}`)); }
    catch (err) { setError(err.message || 'FoodKeeper reference data could not be loaded.'); }
    finally { setBusy(''); }
  }

  if (!analytics && !error) return <LoadingBlock label="Loading system overview…" />;
  return <>
    <PageHeader eyebrow="ROLE-RESTRICTED OPERATIONS" title="Administration" subtitle="User management, inventory statistics, prediction monitoring, reference categories and audit events." />
    {error && <div className="inline-error" role="alert"><TriangleAlert size={16} /> {error} <button onClick={() => load().catch(err => setError(err.message))}>Retry</button></div>}
    {message && <div className="form-success"><Check size={15} /> {message}</div>}
    {analytics && <div className="metric-row admin-metrics">{[[Users, 'Total users', analytics.total_users], [ShieldCheck, 'Active users', analytics.active_users], [Database, 'Inventory records', analytics.total_food_items], [WandSparkles, 'Saved predictions', analytics.total_predictions]].map(([Icon, label, value]) => <article className="metric-card" key={label}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={17} /></span></div><strong>{value}</strong><small>Current database total</small></article>)}</div>}
    <div className="admin-grid">
      <Panel title="User management" subtitle="Role changes and account activation are audited." className="admin-users-panel"><div className="admin-search"><input value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') load().catch(err => setError(err.message)); }} placeholder="Name or email" aria-label="Search users" /><button className="button button-secondary button-small" onClick={() => load().catch(err => setError(err.message))}>Search</button></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map(user => <tr key={user.id}><td><strong>{user.name}</strong><small>{user.email}</small></td><td><span className={`role-pill ${user.role.toLowerCase()}`}>{user.role}</span></td><td>{user.is_active ? 'Active' : 'Disabled'}</td><td><div className="admin-row-actions"><label className="visually-hidden" htmlFor={`role-${user.id}`}>Role for {user.email}</label><select id={`role-${user.id}`} value={user.role} disabled={busy === user.id} onChange={event => updateUser(user.id, { role: event.target.value })}><option>USER</option><option>ADMIN</option></select><button className="icon-button" disabled={busy === user.id} onClick={() => updateUser(user.id, { is_active: !user.is_active })} aria-label={user.is_active ? `Disable ${user.email}` : `Enable ${user.email}`}>{user.is_active ? <Ban size={15} /> : <Check size={15} />}</button></div></td></tr>)}</tbody></table>{users.length === 0 && <p className="muted-copy table-empty">No users match this search.</p>}</div></Panel>
      <Panel title="Food category reference" subtitle={`${categories.filter(category => category.is_active).length} active categories`} className="admin-categories-panel"><form className="category-create-form" onSubmit={createCategory}><input value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="New category name" required maxLength={64} /><button className="button button-primary button-small" disabled={busy === 'category'}><Plus size={14} /> Add</button></form><div className="admin-category-list">{categories.map(category => <div key={category.id}><span>{category.name}</span><span className={`category-state${category.is_active ? '' : ' inactive'}`}>{category.is_active ? 'Active' : 'Inactive'}</span><button className="icon-button" disabled={busy === `category-${category.id}`} onClick={() => toggleCategory(category)} aria-label={`${category.is_active ? 'Deactivate' : 'Activate'} ${category.name}`}>{category.is_active ? <Ban size={14} /> : <Check size={14} />}</button></div>)}</div></Panel>
    </div>
    <Panel title="Recent prediction monitoring" subtitle="Saved estimate metadata only; results are not safety scores." className="admin-predictions"><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Food</th><th>Owner ID</th><th>Engine</th><th>Saved</th><th>Result</th></tr></thead><tbody>{predictions.map(prediction => <tr key={prediction.id}><td>{prediction.food_name || 'Unlinked item'}{prediction.estimated_expiry_date && <small>Estimate {prediction.estimated_expiry_date}</small>}</td><td><code>{prediction.user_id.slice(0, 8)}…</code></td><td>{prediction.engine}</td><td>{new Date(prediction.created_at).toLocaleString()}</td><td>{prediction.freshness_category?.replaceAll('_', ' ') || 'Estimate saved'}<small>{prediction.confidence?.level || 'confidence unreported'}</small></td></tr>)}</tbody></table>{predictions.length === 0 && <p className="muted-copy table-empty">No prediction records yet.</p>}</div></Panel>
    <Panel title="USDA FoodKeeper reference viewer" subtitle={`${reference?.product_count ?? '…'} products · ${reference?.version || 'loading source version'} · source data is read-only`} className="admin-reference-panel"><form className="admin-search" onSubmit={searchReference}><input value={referenceQuery} onChange={event => setReferenceQuery(event.target.value)} placeholder="Search food or reference category" aria-label="Search FoodKeeper reference data" /><button className="button button-secondary button-small" disabled={busy === 'reference'}>Search</button></form><p className="muted-copy">{reference?.note || 'Official source guidance is displayed for inspection; only the local category list is editable.'}</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>FoodKeeper product</th><th>Category</th><th>Refrigerated from purchase</th><th>After opening</th><th>Frozen from purchase</th></tr></thead><tbody>{(reference?.items || []).map(row => <tr key={row.id}><td><strong>{row.name}</strong>{row.subtitle && <small>{row.subtitle}</small>}</td><td>{row.category}{row.subcategory && <small>{row.subcategory}</small>}</td><td>{referenceWindow(row.purchase_refrigerated)}</td><td>{referenceWindow(row.after_opening_refrigerated)}</td><td>{referenceWindow(row.purchase_frozen)}</td></tr>)}</tbody></table>{reference?.items?.length === 0 && <p className="muted-copy table-empty">No reference records match this search.</p>}</div></Panel>
    <Panel title="Recent admin activity" subtitle="Audit history from material administrative changes."><div className="audit-list">{analytics?.recent_activity?.length ? analytics.recent_activity.map(log => <div key={log.id}><span className="audit-icon"><Activity size={15} /></span><strong>{log.action.replaceAll('_', ' ')}</strong><small>{log.target_type || 'system'} · {new Date(log.created_at).toLocaleString()}</small></div>) : <p className="muted-copy">No administrative changes have been logged.</p>}</div></Panel>
  </>;
}

function referenceWindow(window) {
  if (!window?.metric) return 'No numeric reference';
  if (window.min == null || window.max == null) return window.metric;
  const value = Number(window.min) === Number(window.max) ? `${window.min}` : `${window.min}–${window.max}`;
  return `${value} ${window.metric}`;
}
