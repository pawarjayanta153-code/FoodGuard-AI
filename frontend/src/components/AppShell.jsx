import React from 'react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, Camera, ChartNoAxesCombined, ChevronDown, CircleHelp, LayoutDashboard, LogOut, Menu, Moon, Plus, Settings, ShieldCheck, Sparkles, Sun, Warehouse, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const navigation = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/inventory', label: 'Food inventory', icon: Warehouse },
  { to: '/app/predict', label: 'Expiry estimate', icon: Sparkles },
  { to: '/app/scan', label: 'Photo scan', icon: Camera },
  { to: '/app/analytics', label: 'Waste insights', icon: ChartNoAxesCombined },
  { to: '/app/notifications', label: 'Reminders', icon: Bell },
];

export function BrandMark({ light = false }) {
  return <span className={`brand-mark${light ? ' brand-mark-light' : ''}`} aria-hidden="true"><svg viewBox="0 0 36 36"><path d="M18 3 30 8v9c0 8-4.6 13.4-12 16C10.6 30.4 6 25 6 17V8l12-5Z"/><path d="M12 20c5.9-.3 10-4.1 12-10 .6 7.1-2.2 12.4-8.1 15.6M12 22l-.2-5.2"/></svg></span>;
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [dark, setDark] = useState(() => localStorage.getItem('foodguard_theme') === 'dark');
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('foodguard_theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => { api('/api/notifications').then(data => setUnread(data.unread_count || 0)).catch(() => {}); }, []);
  const leave = async () => { await signOut(); navigate('/'); };
  const navContent = <>
    <div className="sidebar-brand"><BrandMark /><span><strong>FoodGuard</strong><small>AI pantry companion</small></span><button className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
    <div className="sidebar-label">YOUR PANTRY</div>
    <nav className="side-nav" aria-label="Main navigation">
      {navigation.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Reminders' && unread > 0 && <em className="nav-count">{unread}</em>}</NavLink>)}
    </nav>
    <div className="sidebar-spacer" />
    <div className="sidebar-help"><div className="help-icon"><CircleHelp size={17} /></div><div><strong>Food safety first</strong><p>Estimates are guides, never a safety test.</p><a href="https://www.foodsafety.gov/keep-food-safe" target="_blank" rel="noreferrer">Read food-safety guidance ↗</a></div></div>
    <div className="sidebar-bottom"><NavLink to="/app/settings" className="side-link"><Settings size={18} /><span>Settings</span></NavLink>{user?.role === 'ADMIN' && <NavLink to="/admin" className="side-link"><ShieldCheck size={18} /><span>Admin panel</span></NavLink>}<button className="side-link side-logout" onClick={leave}><LogOut size={18} /><span>Sign out</span></button></div>
  </>;
  return <div className="app-frame"><aside className="sidebar">{navContent}</aside>{mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="main-column"><header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="topbar-crumb"><span>FoodGuard</span><span className="crumb-dot">/</span><span>Home kitchen</span></div><div className="topbar-actions"><button className="icon-button" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setDark(v => !v)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><NavLink to="/app/notifications" className="icon-button notification-icon" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Bell size={18} />{unread > 0 && <i />}</NavLink><NavLink to="/app/profile" className="user-menu"><span className="avatar">{(user?.name || 'U').slice(0, 1).toUpperCase()}</span><span className="user-menu-copy"><strong>{user?.name || 'Your account'}</strong><small>{user?.role === 'ADMIN' ? 'Administrator' : 'Home pantry'}</small></span><ChevronDown size={15} /></NavLink></div></header>
      <main className="main-content"><Outlet /></main><footer className="app-footer"><span>FoodGuard AI</span><span>Freshness estimates are guidance—not a food-safety guarantee.</span></footer>
    </div>
    <div className={`mobile-drawer${mobileOpen ? ' open' : ''}`}>{navContent}</div>
    <NavLink to="/app/inventory/new" className="mobile-add-fab" aria-label="Add food"><Plus size={22} /></NavLink>
  </div>;
}
