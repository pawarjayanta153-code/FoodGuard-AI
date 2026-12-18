import React from 'react';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Leaf, LockKeyhole } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { BrandMark } from '../components/AppShell.jsx';

function AuthFrame({ children, eyebrow = 'YOUR KITCHEN, IN BETTER VIEW' }) {
  return <main className="auth-screen"><div className="auth-brand-rail"><Link to="/" className="landing-brand"><BrandMark /><span>FoodGuard <i>AI</i></span></Link><Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link></div><section className="auth-card"><span className="eyebrow"><Leaf size={14} /> {eyebrow}</span>{children}<p className="auth-safety-note"><LockKeyhole size={14} /> Estimates are guidance—not a food-safety guarantee.</p></section><div className="auth-image-rail"><img src="/manus-storage/apples_ad7b5aef.jpg" onError={event => { event.currentTarget.src = '/images/food/apples.jpg'; }} alt="Red apples" /><div><strong>Use what you have.</strong><span>Keep your pantry in view.</span></div></div></main>;
}

function PasswordInput({ value, onChange, required = true, autoComplete = 'new-password' }) {
  const [visible, setVisible] = useState(false);
  return <div className="password-input"><input type={visible ? 'text' : 'password'} value={value} onChange={onChange} required minLength={10} maxLength={128} autoComplete={autoComplete} /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>;
}

export function LoginPage({ adminMode = false }) {
  const { signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const user = await signIn(email, password);
      if (adminMode && user.role !== 'ADMIN') { await signOut(); throw new Error('This account does not have administrator access.'); }
      navigate(adminMode ? '/admin' : (location.state?.from || '/app'), { replace: true });
    } catch (err) { setError(err instanceof ApiError ? err.message : err.message || 'Unable to sign in.'); }
    finally { setBusy(false); }
  };
  return <AuthFrame eyebrow={adminMode ? 'SECURE ADMIN ACCESS' : 'WELCOME BACK'}><h1>{adminMode ? 'Administrator sign in' : 'Sign in to your pantry'}</h1><p className="auth-lede">{adminMode ? 'Use an account with an administrator role.' : 'Your food inventory, in one calmer view.'}</p><form className="form-stack" onSubmit={submit}><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required maxLength={254} /></label><label>Password<PasswordInput value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label><div className="auth-inline"><span>Use the email linked to your account</span><Link to="/forgot-password">Forgot password?</Link></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary button-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button></form>{!adminMode && <p className="auth-switch">New to FoodGuard? <Link to="/register">Create your account</Link></p>}{adminMode && <p className="auth-switch"><Link to="/login">Return to user sign in</Link></p>}</AuthFrame>;
}

export function RegisterPage() {
  const { register } = useAuth(); const navigate = useNavigate();
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async event => { event.preventDefault(); setError(''); if (password !== confirm) { setError('The passwords do not match.'); return; } setBusy(true); try { await register(name, email, password); navigate('/app', { replace: true }); } catch (err) { setError(err.message || 'Unable to create your account.'); } finally { setBusy(false); } };
  return <AuthFrame><h1>Make room for what matters.</h1><p className="auth-lede">Start with a real view of the food you already have.</p><form className="form-stack" onSubmit={submit}><label>Your name<input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={120} required autoComplete="name" /></label><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required autoComplete="email" /></label><label>Password <span className="field-hint">At least 10 characters</span><PasswordInput value={password} onChange={e => setPassword(e.target.value)} /></label><label>Confirm password<PasswordInput value={confirm} onChange={e => setConfirm(e.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary button-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={16} /></button></form><p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p></AuthFrame>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState(''); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async event => { event.preventDefault(); setError(''); setBusy(true); try { const result = await api('/api/auth/forgot-password', { method: 'POST', body: { email } }); setMessage(result.message); } catch (err) { setError(err.message || 'Unable to request a reset.'); } finally { setBusy(false); } };
  return <AuthFrame><h1>Reset your password</h1><p className="auth-lede">If an active account matches, we’ll send a reset link when email delivery is configured.</p><form className="form-stack" onSubmit={submit}><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}<button className="button button-primary button-full" disabled={busy}>{busy ? 'Sending…' : 'Request reset link'} <ArrowRight size={16} /></button></form><p className="auth-switch"><Link to="/login">Back to sign in</Link></p></AuthFrame>;
}

export function ResetPasswordPage() {
  const [params] = useSearchParams(); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async event => { event.preventDefault(); setError(''); if (!params.get('token')) { setError('This reset link does not contain a token. Request a new link.'); return; } if (password !== confirm) { setError('The passwords do not match.'); return; } setBusy(true); try { const result = await api('/api/auth/reset-password', { method: 'POST', body: { token: params.get('token'), password } }); setMessage(result.message); } catch (err) { setError(err.message || 'Unable to reset your password.'); } finally { setBusy(false); } };
  return <AuthFrame><h1>Choose a new password</h1><p className="auth-lede">Use at least 10 characters. Reset links expire after 30 minutes.</p><form className="form-stack" onSubmit={submit}><label>New password<PasswordInput value={password} onChange={e => setPassword(e.target.value)} /></label><label>Confirm new password<PasswordInput value={confirm} onChange={e => setConfirm(e.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message} <Link to="/login">Sign in</Link></p>}<button className="button button-primary button-full" disabled={busy}>{busy ? 'Updating…' : 'Update password'} <ArrowRight size={16} /></button></form><p className="auth-switch"><Link to="/login">Back to sign in</Link></p></AuthFrame>;
}
