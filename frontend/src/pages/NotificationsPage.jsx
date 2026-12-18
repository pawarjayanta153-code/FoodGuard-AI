import React from 'react';
import { useEffect, useState } from 'react';
import { BellRing, Check, CheckCheck, Clock3, Settings2, ShieldAlert, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { EmptyState, LoadingBlock, PageHeader } from '../components/UI.jsx';

function relative(date) { const hours = Math.floor((Date.now() - new Date(date).getTime()) / 3600000); if (hours < 1) return 'Just now'; if (hours < 24) return `${hours}h ago`; const days = Math.floor(hours / 24); return `${days}d ago`; }
export default function NotificationsPage() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const load = () => api('/api/notifications').then(setData).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  const markRead = async id => { try { await api(`/api/notifications/${id}/read`, { method: 'PUT' }); await load(); } catch (e) { setError(e.message); } };
  if (error && !data) return <div className="page-error"><TriangleAlert size={20} /><div><strong>Reminders are unavailable</strong><p>{error}</p></div></div>;
  if (!data) return <LoadingBlock label="Checking your saved dates…" />;
  return <>
    <PageHeader eyebrow="YOUR REMINDER HISTORY" title="Reminders" subtitle="Notices are generated from dates in your inventory and your selected schedule." actions={<Link to="/app/settings" className="button button-secondary"><Settings2 size={16} /> Preferences</Link>} />
    <div className="notice notice-warning reminder-disclaimer"><ShieldAlert size={17} /><span>Reminder dates are not a safety determination. Always follow product labels and safe-handling guidance.</span></div>
    {error && <div className="inline-error">{error}</div>}
    {!data.notifications.length ? <EmptyState icon={BellRing} title="No reminders to show" copy="When a saved item enters your chosen reminder window, it will appear here." action={<Link className="button button-secondary" to="/app/settings">Choose reminder schedule</Link>} /> : <div className="notification-list">{data.notifications.map(n => <article className={`notification-card${n.is_read ? ' read' : ' unread'}`} key={n.id}><div className={`notification-type-icon ${n.category === 'expired' ? 'alert' : 'soon'}`}><BellRing size={17} /></div><div className="notification-copy"><div className="notification-title-row"><h2>{n.title}</h2><span className="notification-age"><Clock3 size={12} /> {relative(n.created_at)}</span></div><p>{n.body}</p><div className="notification-meta"><span>{n.due_date ? `Recorded date: ${n.due_date}` : 'Inventory reminder'}</span><span>{n.delivery.email_sent ? 'Email accepted' : 'Email not sent'}</span><span>{n.delivery.push_sent ? 'Push accepted' : 'Push not sent'}</span></div>{n.food_item_id && <Link to={`/app/inventory/${n.food_item_id}`} className="inline-link">View food item ↗</Link>}</div>{!n.is_read && <button className="icon-button mark-read" onClick={() => markRead(n.id)} aria-label="Mark as read"><Check size={17} /></button>}</article>)}</div>}
    {data.notifications.length > 0 && <div className="notification-bottom"><span><CheckCheck size={15} /> {data.unread_count} unread reminder{data.unread_count === 1 ? '' : 's'}</span><Link to="/app/settings">Manage delivery preferences</Link></div>}
  </>;
}
