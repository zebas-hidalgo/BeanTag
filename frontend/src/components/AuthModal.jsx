import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Mail, Lock, User, LogIn, UserPlus, Sparkles, AlertCircle, KeyRound } from 'lucide-react';
import { apiUrl } from '../utils/api';

export default function AuthModal({ isOpen, onClose, onSuccess, showToast }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isGoogleOnlyError, setIsGoogleOnlyError] = useState(false);
  const [googleInitialized, setGoogleInitialized] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('167578250344-6e3dbkah789lpad56abbijv4j6vcb9jt.apps.googleusercontent.com');
  const googleBtnContainerRef = useRef(null);

  const renderNativeBtn = () => {
    if (googleBtnContainerRef.current && window.google?.accounts?.id) {
      try {
        googleBtnContainerRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          locale: 'es',
          width: 300,
          logo_alignment: 'left'
        });
      } catch (e) {
        console.warn("Error rendering Google button:", e);
      }
    }
  };

  const isNativeApp = Boolean(
    typeof window !== 'undefined' &&
    window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform()
  );

  const isLocalOrigin = Boolean(
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname)
  );

  const initGoogleAuth = (cId) => {
    if (!cId) return;
    if (window.google && window.google.accounts && window.google.accounts.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: cId,
          callback: handleGoogleCallback,
          auto_select: false,
          ux_mode: 'popup',
          itp_support: true,
          use_fedcm_for_prompt: true
        });
        setGoogleInitialized(true);
        renderNativeBtn();
        setTimeout(renderNativeBtn, 150);
        setTimeout(renderNativeBtn, 500);
      } catch (e) {
        console.warn("Google Auth Init error:", e);
      }
    }
  };

  const loadAndInitGoogle = (cId) => {
    if (!cId) return;
    if (!window.google && !document.getElementById('google-gsi-script')) {
      const script = document.createElement('script');
      script.id = 'google-gsi-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => initGoogleAuth(cId);
      document.body.appendChild(script);
    } else if (window.google) {
      initGoogleAuth(cId);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setIsGoogleOnlyError(false);

    if (isNativeApp || isLocalOrigin) return; // WKWebView / localhost origins block GSI; use email + password form

    const defaultCId = '167578250344-6e3dbkah789lpad56abbijv4j6vcb9jt.apps.googleusercontent.com';

    fetch(apiUrl('api/auth/config'))
      .then(res => res.json())
      .then(data => {
        const cId = data.googleClientId || defaultCId;
        setGoogleClientId(cId);
        loadAndInitGoogle(cId);
      })
      .catch(() => {
        loadAndInitGoogle(defaultCId);
      });
  }, [isOpen, isNativeApp]);

  useEffect(() => {
    if (isOpen && googleInitialized) {
      renderNativeBtn();
      const t = setTimeout(renderNativeBtn, 200);
      return () => clearTimeout(t);
    }
  }, [isOpen, googleInitialized, mode]);

  const handlePromptFallback = () => {
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          console.warn("Google prompt skipped:", notification.getNotDisplayedReason());
          if (showToast) showToast('Google One-Tap no disponible en este navegador. Usa correo y contraseña abajo.', { type: 'info' });
        }
      });
    } else {
      if (showToast) showToast('Cargando servicio Google, un momento...', { type: 'info' });
    }
  };

  const handleGoogleCallback = (response) => {
    if (!response || !response.credential) return;
    setLoading(true);
    setErrorMsg('');
    setIsGoogleOnlyError(false);

    fetch(apiUrl('api/auth/google'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    })
    .then(res => res.json())
    .then(data => {
      if (data.success && data.token) {
        localStorage.setItem('beantag-token', data.token);
        localStorage.setItem('beantag-user', JSON.stringify(data.user));
        if (onSuccess) onSuccess(data.user, data.token);
        onClose();
      } else {
        setErrorMsg(data.error || 'Error al iniciar sesión con Google.');
      }
    })
    .catch(() => {
      setErrorMsg('Error de red al autenticar con Google.');
    })
    .finally(() => setLoading(false));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg('Ingresa tu correo y contraseña.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setIsGoogleOnlyError(false);

    const endpoint = mode === 'login' ? 'api/auth/login' : 'api/auth/register';
    const payload = mode === 'login' ? { email, password } : { email, password, name };

    fetch(apiUrl(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(data => {
      if (data.success && data.token) {
        localStorage.setItem('beantag-token', data.token);
        localStorage.setItem('beantag-user', JSON.stringify(data.user));
        const toastMsg = data.linked
          ? `¡Contraseña vinculada a tu cuenta con éxito! Sesión iniciada como ${data.user.name} `
          : (mode === 'login' ? `¡Sesión iniciada como ${data.user.name}! ` : '¡Cuenta creada con éxito! ');
        if (showToast) showToast(toastMsg, { type: 'success', duration: 3000 });
        if (onSuccess) onSuccess(data.user, data.token);
        onClose();
      } else {
        setErrorMsg(data.error || 'Error al procesar la solicitud.');
        if (data.isGoogleOnly) {
          setIsGoogleOnlyError(true);
        }
      }
    })
    .catch(() => {
      setErrorMsg('Error al conectar con el servidor.');
    })
    .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="bento-modal-overlay"
      onClick={onClose}
      style={{
        zIndex: 'var(--z-modal)',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Iniciar sesión"
      tabIndex={-1}
    >
      <div className="candy-card static animate-entrance" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', width: '100%', padding: '20px 18px', margin: 'auto', background: 'var(--color-surface)', boxSizing: 'border-box', cursor: 'default' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={24} color="var(--color-crimson)" />
            <div>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '18px', margin: 0, fontWeight: '700' }}>
                Acceso a BeanTag
              </h3>
              <p style={{ fontSize: '12px', margin: '2px 0 0 0', color: 'var(--color-text-muted)' }}>
                Guarda tus cafés, recetas y favoritos en cualquier dispositivo
              </p>
            </div>
          </div>
          <button aria-label="Cerrar" type="button" className="bt-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {errorMsg && (
          <div style={{
            background: 'var(--bad-bg)',
            color: 'var(--bad-text)',
            padding: '10px 12px',
            borderRadius: '12px',
            fontSize: '12.5px',
            marginBottom: '14px',
            fontWeight: '600',
            border: '1px solid color-mix(in oklab, var(--bad) 32%, transparent)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} style={{ color: 'var(--bad)', flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
            {isGoogleOnlyError && (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                  setIsGoogleOnlyError(false);
                }}
                className="barista-btn-secondary"
                style={{ width: '100%', marginTop: '8px', fontSize: '12px', padding: '8px 10px' }}
              >
                <KeyRound size={14} />
                <span>Asignar contraseña a este correo en "Crear Cuenta"</span>
              </button>
            )}
          </div>
        )}

        {/* HERO: Google Sign-In Container (Web browsers) or Direct Gmail Notice (iOS Native App / Localhost) */}
        {isNativeApp ? (
          <div style={{ background: 'var(--color-bg)', border: '1px solid var(--line, var(--color-border))', borderRadius: 'var(--r-tile)', padding: '12px 14px', marginBottom: '16px', fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: 1.45 }}>
            <strong style={{ color: 'var(--color-text)', display: 'block', marginBottom: '4px' }}>Acceso directo en iOS App</strong>
            Ingresa con tu <strong>correo Gmail</strong> y contraseña abajo. Si antes entrabas con el botón de Google, la contraseña que escribas se vinculará automáticamente en este primer ingreso.
          </div>
        ) : isLocalOrigin ? (
          <div style={{ background: 'var(--color-bg)', border: '1px solid var(--line, var(--color-border))', borderRadius: 'var(--r-tile)', padding: '12px 14px', marginBottom: '16px', fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: 1.45 }}>
            Vista local: usa correo y contraseña abajo (Google Sign-In está activo en producción).
          </div>
        ) : (
          <>
            <div style={{ background: 'var(--color-bg)', border: '1.5px solid var(--color-border)', borderRadius: 'var(--r-tile)', padding: '16px 14px', textAlign: 'center', marginBottom: '18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '12px', color: 'var(--color-text)' }}>
                Acceso Rápido con tu Cuenta de Google
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '44px', width: '100%' }}>
                <div ref={googleBtnContainerRef} id="google-btn-container" style={{ display: 'flex', justifyContent: 'center', width: '100%', minHeight: '40px' }}></div>
              </div>

              {!googleInitialized && (
                <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '8px' }}>
                  Cargando Google Sign-In... o ingresa con tu correo abajo.
                </div>
              )}

              {googleInitialized && (
                <div style={{ marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={handlePromptFallback}
                    style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                  >
                    ¿No puedes hacer clic? Abrir selector Google One-Tap
                  </button>
                </div>
              )}
            </div>

            {/* Divider */}
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '16px', color: 'var(--color-text-muted)', fontSize: '12px' }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--color-border)' }}></div>
              <span style={{ padding: '0 10px', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 'bold' }}>o continuar con correo</span>
              <div style={{ flex: 1, height: '1px', background: 'var(--color-border)' }}></div>
            </div>
          </>
        )}

        {/* Tab Switcher for Email Auth */}
        <div className="bt-seg" role="tablist" aria-label="Modo de acceso" style={{ marginBottom: '14px' }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`bt-seg-btn${mode === 'login' ? ' is-active' : ''}`}
            onClick={() => { setMode('login'); setErrorMsg(''); setIsGoogleOnlyError(false); }}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`bt-seg-btn${mode === 'register' ? ' is-active' : ''}`}
            onClick={() => { setMode('register'); setErrorMsg(''); setIsGoogleOnlyError(false); }}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Email Form */}
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {mode === 'register' && (
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="bt-authmodal-1" style={{ fontSize: '12px' }}>Tu nombre</label>
              <div style={{ position: 'relative' }}>
                <User size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input id="bt-authmodal-1" aria-label="Tu nombre"
                  type="text" className="candy-input" placeholder="¿Cómo te llamas?"
                  style={{ paddingLeft: '36px' }} value={name} onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="bt-authmodal-2" style={{ fontSize: '12px' }}>Correo electrónico</label>
            <div style={{ position: 'relative' }}>
              <Mail size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input id="bt-authmodal-2"
                type="email" aria-label="Correo electrónico" autoComplete="email" className="candy-input" placeholder="tu@correo.com" required
                style={{ paddingLeft: '36px' }} value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="bt-authmodal-3" style={{ fontSize: '12px' }}>Contraseña</label>
            <div style={{ position: 'relative' }}>
              <Lock size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input id="bt-authmodal-3"
                type="password" aria-label="Contraseña" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 8 : undefined} className="candy-input" placeholder="Mínimo 8 caracteres" required
                style={{ paddingLeft: '36px' }} value={password} onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {mode === 'register' && (
              <div style={{ fontSize: '11.5px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                Usa al menos 8 caracteres.
              </div>
            )}
          </div>

          <button
            type="submit" className="barista-btn-primary" disabled={loading}
            style={{ width: '100%', marginTop: '4px' }}
          >
            {mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
            <span>{loading ? 'Procesando...' : (mode === 'login' ? 'Entrar con Correo' : 'Registrar Cuenta Gratis')}</span>
          </button>

          <p style={{ margin: '6px 0 0 0', fontSize: '11.5px', color: 'var(--color-text-muted)', textAlign: 'center', lineHeight: 1.4 }}>
            Tus cafés y recetas son privados. Puedes exportar o eliminar tu cuenta cuando quieras desde Ajustes.
          </p>
        </form>

      </div>
    </div>,
    document.body
  );
}
