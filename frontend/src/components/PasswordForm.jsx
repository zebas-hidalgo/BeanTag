import React, { useState } from 'react';
import { apiFetchJson } from '../utils/api';

/** Cambiar la contraseña, o crear una si la cuenta entra con Google. */
export default function PasswordForm({ email, onSession, showToast }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (next.length < 8) {
      setError('La contraseña nueva debe tener al menos 8 caracteres.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const data = await apiFetchJson('api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('beantag-token')}` },
        body: JSON.stringify({ current_password: current, new_password: next })
      });
      onSession(data.user, data.token);
      setOpen(false);
      setCurrent('');
      setNext('');
      if (showToast) showToast('Contraseña guardada. Cerramos tus otras sesiones.', { type: 'success', duration: 3500 });
    } catch (err) {
      setError(err.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="barista-btn-secondary" style={{ width: '100%', minHeight: '44px', margin: 0, fontSize: '13px' }} onClick={() => setOpen(true)}>
        Cambiar o crear contraseña
      </button>
    );
  }
  return (
    <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <input type="email" autoComplete="username" value={email || ''} readOnly hidden />
      <div className="form-group" style={{ margin: 0 }}>
        <label htmlFor="bt-pass-current">Contraseña actual</label>
        <input id="bt-pass-current" type="password" autoComplete="current-password" className="candy-input" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <small style={{ color: 'var(--ink-muted)' }}>Déjala vacía si siempre entras con Google.</small>
      </div>
      <div className="form-group" style={{ margin: 0 }}>
        <label htmlFor="bt-pass-new">Contraseña nueva</label>
        <input id="bt-pass-new" type="password" autoComplete="new-password" minLength={8} className="candy-input" placeholder="Mínimo 8 caracteres" value={next} onChange={(e) => setNext(e.target.value)} />
      </div>
      {error && <p role="alert" style={{ margin: 0, fontSize: '13px', color: 'var(--bad-text)' }}>{error}</p>}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" className="barista-btn-secondary" style={{ flex: 1, margin: 0, minHeight: '44px' }} onClick={() => { setOpen(false); setError(''); }}>Cancelar</button>
        <button type="submit" className="barista-btn-primary" style={{ flex: 1, minHeight: '44px' }} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  );
}
