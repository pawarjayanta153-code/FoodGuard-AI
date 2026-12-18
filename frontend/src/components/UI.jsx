import React from 'react';
import { AlertCircle, CalendarClock, Camera, CheckCircle2, CircleHelp, ImageOff, Leaf } from 'lucide-react';
import { foodPhoto, imageFallback } from '../photos.js';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return <div className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="page-header-actions">{actions}</div>}</div>;
}

export function Panel({ children, className = '', title, subtitle, action }) {
  return <section className={`panel ${className}`}><div className="panel-heading">{title && <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>}{action}</div>{children}</section>;
}

export function Toggle({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle${checked ? ' checked' : ''}`} onClick={() => onChange(!checked)}><span /></button>;
}

export function EmptyState({ icon: Icon = Leaf, title, copy, action }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={22} /></span><h3>{title}</h3><p>{copy}</p>{action}</div>;
}

export function ImageWithFallback({ src, alt, name = '', className = '', category = '' }) {
  const key = /milk|dairy/i.test(`${name} ${category}`) ? 'milk' : /bread|bakery/i.test(`${name} ${category}`) ? 'bread' : /tomato|vegetable/i.test(`${name} ${category}`) ? 'tomatoes' : 'apples';
  return <img className={className} src={src || foodPhoto(key).primary} alt={alt || name} onError={event => imageFallback(event, key)} loading="lazy" />;
}

export function FreshnessBadge({ dueDate, estimated = false }) {
  if (!dueDate) return <span className="status-badge status-unknown"><CircleHelp size={13} /> No estimate</span>;
  const days = Math.ceil((new Date(`${dueDate}T23:59:59`).getTime() - Date.now()) / 86400000);
  if (days < 0) return <span className="status-badge status-expired"><AlertCircle size={13} /> Past date</span>;
  if (days <= 3) return <span className="status-badge status-soon"><CalendarClock size={13} /> {days === 0 ? 'Today' : `${days}d left`}</span>;
  return <span className="status-badge status-fresh"><CheckCircle2 size={13} /> {estimated ? 'Estimate' : `${days}d left`}</span>;
}

export function CameraNotice() {
  return <div className="notice notice-neutral"><Camera size={16} /><span>Photos can show visible changes, not microbial contamination or food safety.</span></div>;
}

export function LoadingBlock({ label = 'Loading…' }) {
  return <div className="loading-block"><span className="spinner" />{label}</div>;
}
