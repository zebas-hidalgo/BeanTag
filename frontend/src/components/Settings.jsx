import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun, Download, Upload, Nfc, FileSpreadsheet, Activity, CheckCircle2, Check, AlertTriangle, Loader2, Sparkles, Compass, Share2, ClipboardList, X, Eye, EyeOff, Coffee, Zap, Cpu, Palette, SlidersHorizontal, SunMoon, LogOut, User, ArrowRight, Droplet, Trash2 } from 'lucide-react';
import { normalizeTheme, THEME_OPTIONS } from '../utils/theme';
import { WATER_PROFILES, getStoredWaterProfile, setStoredWaterProfile } from '../utils/waterProfiles';
import { isExpertMode, setExpertMode, getUserBrewProfile } from '../utils/userProfile';
import NfcToolsModal from './NfcToolsModal';
const Wrapped2026Modal = lazy(() => import('./Wrapped2026Modal'));
import { apiUrl, apiFetchJson } from '../utils/api';
import { GRINDERS } from '../utils/grinders';
import { CARD_STYLE_OPTIONS, generateCoffeeMenuCardImage, generateCoffeeMenuText, normalizeCardStyle, DEFAULT_CARD_STYLE } from '../utils/cardGenerator';
import { copyToClipboard, shareImageNative, STICKER_HINTS } from '../utils/clipboard';
import { confirmDialog } from '../utils/confirmDialog';

export default function Settings({ theme, setTheme, currentUser, expertMode = false, batches = [], onLogout, onRequireAuth, onSelectBatch, onOpenOnboarding, showToast }) {
  const [showNfcModal, setShowNfcModal] = useState(false);
  const [showWrappedModal, setShowWrappedModal] = useState(false);
  const [wrappedRecipes, setWrappedRecipes] = useState([]);
  const [wrappedLoading, setWrappedLoading] = useState(false);
  const [waterProfile, setWaterProfile] = useState(() => getStoredWaterProfile());
  const [pendingImportData, setPendingImportData] = useState(null);
  const [importMode, setImportMode] = useState('merge');
  const [localExpertMode, setLocalExpertMode] = useState(() => Boolean(expertMode || isExpertMode()));
  const [showAllThemes, setShowAllThemes] = useState(() => Boolean(expertMode));
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setLocalExpertMode(Boolean(expertMode));
  }, [expertMode]);
  // App Theme State & compact family filter ('light' | 'dark' | 'auto')
  const [appTheme, setAppTheme] = useState(() => normalizeTheme(localStorage.getItem('beantag-theme')));
  const [themeTab, setThemeTab] = useState(() => {
    const initial = normalizeTheme(localStorage.getItem('beantag-theme'));
    const meta = THEME_OPTIONS.find(t => t.id === initial);
    return meta?.mode === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    if (theme && theme !== appTheme) {
      setAppTheme(theme);
    }
  }, [theme]);

  const syncPreference = (patch) => {
    const token = localStorage.getItem('beantag-token');
    if (!token || !currentUser) return;
    fetch(apiUrl('api/user/preferences'), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch)
    }).catch(() => {});
  };

  const handleOpenWrapped = async () => {
    const token = localStorage.getItem('beantag-token');
    if (!token || !currentUser) {
      setWrappedRecipes([]);
      setShowWrappedModal(true);
      return;
    }
    setWrappedLoading(true);
    try {
      const res = await fetch(apiUrl('api/recipes'), { headers: { Authorization: `Bearer ${token}` } });
      const data = res.ok ? await res.json() : [];
      setWrappedRecipes(Array.isArray(data) ? data : []);
    } catch (_) {
      setWrappedRecipes([]);
    } finally {
      setWrappedLoading(false);
      setShowWrappedModal(true);
    }
  };

  const handleThemeChange = (nextTheme) => {
    setAppTheme(nextTheme);
    localStorage.setItem('beantag-theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    if (typeof setTheme === 'function') {
      setTheme(nextTheme);
    }
    syncPreference({ theme: nextTheme });
    try {
      window.dispatchEvent(new Event('beantag-theme-changed'));
    } catch (e) {}
    if (showToast) {
      const meta = THEME_OPTIONS.find(t => t.id === nextTheme);
      showToast(`Tema aplicado: ${meta ? meta.label : nextTheme}`, { type: 'success', duration: 2200 });
    }
  };

  // AI Provider & Keys State
  const aiProvider = 'groq'; // Cascada Barista IA en servidor (override opcional de Groq)
  const [groqKey, setGroqKey] = useState(() => localStorage.getItem('groq-key') || '');
  const [groqModel, setGroqModel] = useState(() => {
    const stored = localStorage.getItem('groq-model');
    if (!stored || stored.includes('llama')) {
      localStorage.setItem('groq-model', 'openai/gpt-oss-120b');
      return 'openai/gpt-oss-120b';
    }
    return stored;
  });
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [testGroqLoading, setTestGroqLoading] = useState(false);
  const [testGroqResult, setTestGroqResult] = useState(null);

  const [defaultGrinder, setDefaultGrinder] = useState(() => {
    return localStorage.getItem('default-grinder') || 'jmax';
  });

  // Sommelier IA & Menu Share State
  const [sommelierLoading, setSommelierLoading] = useState(false);
  const [sommelierResult, setSommelierResult] = useState(null);
  const [showMenuShareModal, setShowMenuShareModal] = useState(false);
  const [menuShareImage, setMenuShareImage] = useState(null);
  const [menuShareTemplate, setMenuShareTemplate] = useState(() => {
    try {
      const pref = localStorage.getItem('beantag-share-style');
      return normalizeCardStyle(pref);
    } catch (e) {
      return DEFAULT_CARD_STYLE;
    }
  });
  const [menuShareStatus, setMenuShareStatus] = useState('');
  const menuSeqRef = useRef(0);

  const safeBatches = Array.isArray(batches) ? batches : [];
  const availableBatches = safeBatches.filter(b => b && (
    b.storage_type === 'bag'
      ? (parseFloat(b.remaining_weight_g) > 0 || (b.remaining_doses || 0) > 0)
      : (b.remaining_doses || 0) > 0
  ));

  const handleOpenMenuShare = async (template = menuShareTemplate) => {
    const targetList = availableBatches.length > 0 ? availableBatches : safeBatches;
    if (targetList.length === 0) {
      if (showToast) showToast('No hay cafés en el inventario para generar la carta.', { type: 'info' });
      return;
    }
    const seq = ++menuSeqRef.current;
    try {
      const imgData = await generateCoffeeMenuCardImage(targetList, template);
      if (seq !== menuSeqRef.current) return;
      setMenuShareImage(imgData);
      setMenuShareTemplate(template);
      setShowMenuShareModal(true);
      setMenuShareStatus('');
    } catch (err) {
      if (seq !== menuSeqRef.current) return;
      console.error("Menu card generation error:", err);
      if (showToast) showToast('Error al generar la carta: ' + err.message, { type: 'error' });
    }
  };

  const handleCopyMenuText = async () => {
    const targetList = availableBatches.length > 0 ? availableBatches : safeBatches;
    const text = generateCoffeeMenuText(targetList);
    const success = await copyToClipboard(text);
    if (success) {
      setMenuShareStatus('¡Carta de cafés copiada al portapapeles!');
      if (showToast) showToast('Carta de cafés copiada en formato texto.', { type: 'success' });
    } else {
      setMenuShareStatus('No se pudo copiar automáticamente.');
    }
  };

  const handleNativeMenuShare = async () => {
    if (!menuShareImage) return;
    try {
      const how = await shareImageNative(menuShareImage, {
        filename: `Carta_Cafes_BeanTag_${Date.now()}.png`,
        title: 'Carta de Cafés de Especialidad • BeanTag'
      });
      if (how === 'cancelled') {
        setMenuShareStatus('Compartido cancelado.');
      } else if (how === 'shared') {
        setMenuShareStatus(STICKER_HINTS.shared);
      } else {
        setMenuShareStatus('Imagen de la carta descargada');
      }
    } catch (err) {
      setMenuShareStatus('No se pudo compartir la carta: ' + (err.message || err));
    }
  };

  const handleAskSommelier = async () => {
    const targetBatches = availableBatches.length > 0 ? availableBatches : safeBatches;
    if (targetBatches.length === 0) {
      if (showToast) showToast('No hay lotes en el inventario para evaluar.', { type: 'info', duration: 3000 });
      return;
    }

    setSommelierLoading(true);
    setSommelierResult(null);

    const now = new Date();
    const hour = now.getHours();
    const timeOfDay = hour < 12 ? 'mañana (buscando acidez brillante y claridad)' : (hour < 18 ? 'tarde (buscando dulzor y balance)' : 'noche (buscando cuerpo suave y relajante)');

    try {
      const trimmedGroqKey = groqKey.trim();
      const token = localStorage.getItem('beantag-token');
      const headers = {
        'Content-Type': 'application/json',
        'x-ai-provider': aiProvider,
        'x-ai-model': groqModel,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(trimmedGroqKey ? { 'x-groq-key': trimmedGroqKey } : {})
      };

      const data = await apiFetchJson('api/ai/sommelier', {
        method: 'POST',
        timeoutMs: 16000,
        retries: 1,
        headers,
        body: {
          batches: targetBatches,
          timeOfDay
        }
      });
      if (data.error) {
        if (showToast) showToast(`Error del sommelier: ${data.error}`, { type: 'error', duration: 4000 });
        return;
      }
      setSommelierResult(data);
      if (data.recommended_batch_id === null) {
        if (showToast) showToast('Sin dosis disponibles en inventario. Repón stock para sugerencias.', { type: 'info', duration: 3500 });
      }
    } catch (err) {
      if (showToast) showToast(err?.message || 'Error al conectar con el Sommelier IA.', { type: 'error', duration: 3000 });
    } finally {
      setSommelierLoading(false);
    }
  };

  const handleGroqKeyChange = (val) => {
    setGroqKey(val);
    localStorage.setItem('groq-key', val);
  };

  const handleGroqModelChange = (newModel) => {
    setGroqModel(newModel);
    localStorage.setItem('groq-model', newModel);
    if (showToast) {
      showToast(`Modelo Barista IA cambiado a ${newModel}.`, { type: 'info', duration: 2000 });
    }
  };

  const handleSaveKey = () => {
    localStorage.setItem('beantag-ai-provider', aiProvider);
    localStorage.setItem('groq-key', groqKey);
    localStorage.setItem('groq-model', groqModel);
    localStorage.setItem('default-grinder', defaultGrinder);
    if (showToast) {
      showToast('Configuración guardada correctamente.', { type: 'success', duration: 2500 });
    }
  };

  const handleTestGroq = async () => {
    setTestGroqLoading(true);
    setTestGroqResult(null);
    const trimmedGroqKey = groqKey.trim();
    const token = localStorage.getItem('beantag-token');
    try {
      const data = await apiFetchJson('api/test-groq', {
        method: 'POST',
        timeoutMs: 12000,
        retries: 0,
        headers: {
          'Content-Type': 'application/json',
          'x-ai-provider': 'groq',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(trimmedGroqKey ? { 'x-groq-key': trimmedGroqKey } : {}),
          ...(groqModel ? { 'x-ai-model': groqModel } : {})
        },
        body: {
          ...(trimmedGroqKey ? { groqKey: trimmedGroqKey } : {}),
          ...(groqModel ? { model: groqModel } : {})
        }
      });
      setTestGroqResult(data);
      if (data.success) {
        if (showToast) showToast(`Conexión con Barista IA exitosa (${data.model})`, { type: 'success', duration: 3000 });
      } else {
        if (showToast) showToast(`Error: ${data.message || data.error}`, { type: 'error', duration: 4000 });
      }
    } catch (err) {
      const fail = { success: false, error: 'network_error', message: `Fallo de conexión con el servidor: ${err.message}` };
      setTestGroqResult(fail);
      if (showToast) showToast('Error de conexión con el servidor.', { type: 'error', duration: 3500 });
    } finally {
      setTestGroqLoading(false);
    }
  };

  const authHeaders = () => {
    const t = localStorage.getItem('beantag-token');
    return t ? { 'Authorization': `Bearer ${t}` } : {};
  };

  const handleExportBackup = () => {
    fetch(apiUrl('api/backup/export'), { headers: authHeaders() })
      .then(res => {
        if (res.status === 401) throw new Error('auth');
        return res.json();
      })
      .then(data => {
        if (data.success) {
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `beantag_backup_${new Date().toISOString().split('T')[0]}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          if (showToast) {
            showToast('Copia de seguridad exportada con éxito.', { type: 'success', duration: 2500 });
          }
        } else {
          if (showToast) showToast('Error al exportar copia de seguridad.', { type: 'error', duration: 2500 });
        }
      })
      .catch((err) => {
        const msg = err && err.message === 'auth' ? 'Inicia sesión para exportar tus datos.' : 'Error al conectar con el servidor.';
        if (showToast) showToast(msg, { type: 'error', duration: 2500 });
      });
  };

  const handleExportCsv = () => {
    fetch(apiUrl('api/backup/export/csv'), { headers: authHeaders() })
      .then(res => {
        if (res.status === 401) throw new Error('auth');
        if (!res.ok) throw new Error('fail');
        return res.blob();
      })
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `beantag_bitacora_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        if (showToast) showToast('Bitácora CSV descargada.', { type: 'success', duration: 2500 });
      })
      .catch((err) => {
        const msg = err && err.message === 'auth' ? 'Inicia sesión para exportar tus datos.' : 'Error al generar el CSV.';
        if (showToast) showToast(msg, { type: 'error', duration: 2500 });
      });
  };

  const handleImportBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const backupData = JSON.parse(event.target.result);
        if (!backupData.batches || !backupData.recipes) {
          if (showToast) showToast('Formato de archivo de respaldo no válido.', { type: 'error', duration: 3000 });
          return;
        }
        setPendingImportData(backupData);
      } catch (err) {
        if (showToast) showToast('Error al leer el archivo JSON.', { type: 'error', duration: 3000 });
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // reset input
  };

  const confirmImportWithMode = () => {
    if (!pendingImportData) return;
    fetch(apiUrl('api/backup/import'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ ...pendingImportData, mode: importMode })
    })
    .then(res => res.json())
    .then(data => {
      if (data.error && !data.success) {
        if (showToast) showToast(data.error, { type: 'error', duration: 3500 });
        return;
      }
      if (data.success) {
        if (showToast) showToast('Respaldo procesado con éxito.', { type: 'success', duration: 3000 });
        setPendingImportData(null);
        window.location.reload();
      } else {
        if (showToast) showToast('Error al importar datos.', { type: 'error', duration: 3000 });
      }
    })
    .catch(() => {
      if (showToast) showToast('Error de conexión con el servidor.', { type: 'error', duration: 3000 });
    });
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}>
      <h2 className="bt-page-title">
        Perfil y Equipo
      </h2>

      {/* Cuenta & Sesión */}
      <section className="bt-section" aria-label="Tu cuenta" style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            {currentUser?.picture ? (
              <img
                src={currentUser.picture}
                alt=""
                style={{ width: '44px', height: '44px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--line)' }}
              />
            ) : (
              <div style={{
                width: '44px', height: '44px', borderRadius: '50%', flexShrink: 0,
                background: 'var(--accent-bg)', color: 'var(--accent-text)',
                display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: '16px'
              }}>
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : <User size={20} />}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser ? (currentUser.name || 'Barista BeanTag') : 'Modo Invitado'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser ? (currentUser.email || 'Sesión activa') : 'Inicia sesión para guardar tu cava y bitácora'}
              </div>
            </div>
          </div>

          {currentUser && onLogout ? (
            <button
              type="button"
              className="barista-btn-secondary"
              style={{ minHeight: '44px', padding: '8px 14px', fontSize: '12.5px', color: 'var(--bad)' }}
              onClick={async () => {
                if (await confirmDialog(`¿Cerrar la sesión de ${currentUser.name || 'tu cuenta'}?`, { okText: 'Cerrar sesión' })) {
                  onLogout();
                }
              }}
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          ) : (
            onRequireAuth && (
              <button
                type="button"
                className="barista-btn-primary"
                style={{ minHeight: '44px', padding: '8px 16px', fontSize: '12.5px' }}
                onClick={onRequireAuth}
              >
                <span>Iniciar sesión</span>
              </button>
            )
          )}
        </div>
        {currentUser && (
          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>Privacidad y cuenta</span>
            <button
              type="button"
              disabled={deletingAccount}
              onClick={async () => {
                const confirmed = await confirmDialog(
                  '¿Eliminar permanentemente tu cuenta, cafés, portatubos y recetas guardadas? Esta acción no se puede deshacer.',
                  { okText: 'Eliminar cuenta', danger: true }
                );
                if (!confirmed) return;
                setDeletingAccount(true);
                try {
                  const res = await fetch(apiUrl('api/auth/account'), {
                    method: 'DELETE',
                    headers: authHeaders()
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) throw new Error(data.error || 'No se pudo eliminar la cuenta.');
                  if (showToast) showToast('Tu cuenta y datos han sido eliminados.', { type: 'info', duration: 3000 });
                  if (onLogout) onLogout();
                } catch (err) {
                  if (showToast) showToast(err.message || 'Error al eliminar la cuenta.', { type: 'error', duration: 3500 });
                } finally {
                  setDeletingAccount(false);
                }
              }}
              style={{
                minHeight: '44px',
                padding: '0 12px',
                borderRadius: 'var(--r-pill)',
                border: '1px solid color-mix(in oklab, var(--bad) 32%, transparent)',
                background: 'transparent',
                color: 'var(--bad)',
                fontSize: '12px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>{deletingAccount ? 'Eliminando…' : 'Eliminar mi cuenta'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Modo de experiencia (Cotidiano vs Barista Experto) */}
      <section className="bt-section" aria-labelledby="bt-mode-title" style={{ marginBottom: '14px' }}>
        <div className="bt-section-head">
          <h4 id="bt-mode-title" className="bt-section-title" style={{ margin: 0 }}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Modo de experiencia</span>
          </h4>
          <p className="bt-section-desc">
            {localExpertMode
              ? 'Modo Barista Experto: activa clicks de molino, perfiles de agua, portatubos, NFC y balanza Bluetooth.'
              : 'Modo Cotidiano: interfaz directa con cucharadas, tazas y molienda sin tecnicismos.'}
          </p>
        </div>

        <div className="bt-seg" role="radiogroup" aria-label="Modo de interfaz" style={{ marginBottom: '10px' }}>
          <button
            type="button"
            role="radio"
            aria-checked={!localExpertMode}
            className={`bt-seg-btn${!localExpertMode ? ' is-active' : ''}`}
            onClick={() => {
              setLocalExpertMode(false);
              setExpertMode(false);
              syncPreference({ expert_mode: 0 });
              if (showToast) showToast('Modo Cotidiano activado.', { type: 'info', duration: 2200 });
            }}
          >
            <span>Modo Cotidiano</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={localExpertMode}
            className={`bt-seg-btn${localExpertMode ? ' is-active' : ''}`}
            onClick={() => {
              setLocalExpertMode(true);
              setExpertMode(true);
              syncPreference({ expert_mode: 1 });
              if (showToast) showToast('Modo Barista Experto activado.', { type: 'success', duration: 2200 });
            }}
          >
            <span>Barista Experto</span>
          </button>
        </div>

        {typeof onOpenOnboarding === 'function' && (
          <button
            type="button"
            className="barista-btn-secondary"
            onClick={onOpenOnboarding}
            style={{ width: '100%', minHeight: '44px', margin: 0, fontSize: '12.5px' }}
          >
            <Coffee size={15} aria-hidden="true" />
            <span>Configurar mi cafetera y gusto ({getUserBrewProfile().method || 'Personalizar'})</span>
          </button>
        )}
      </section>

      {/* Tema de la Aplicación (compacto por familias: Claros / Oscuros / Auto) */}
      <section className="bt-section" aria-labelledby="bt-theme-title" style={{ marginBottom: '14px' }}>
        <div className="bt-section-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <h4 id="bt-theme-title" className="bt-section-title" style={{ margin: 0 }}>
              <Palette size={16} aria-hidden="true" />
              <span>Apariencia ({THEME_OPTIONS.length} temas)</span>
            </h4>
            <button
              type="button"
              onClick={() => handleThemeChange('auto')}
              style={{
                minHeight: '44px',
                padding: '0 14px',
                borderRadius: 'var(--r-pill)',
                border: appTheme === 'auto' ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                background: appTheme === 'auto' ? 'var(--accent-bg)' : 'var(--fill)',
                color: appTheme === 'auto' ? 'var(--accent-text)' : 'var(--ink-2)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <span>Automático</span>
              {appTheme === 'auto' && <Check size={16} aria-hidden="true" />}
            </button>
          </div>
          <p className="bt-section-desc">Paletas artesanales para toda la app. Durante la extracción puedes activar el Modo Barra OLED.</p>
        </div>

        {showAllThemes ? (
          <>
            <div className="bt-seg" role="tablist" aria-label="Familia de temas" style={{ marginBottom: '10px' }}>
              <button
                type="button"
                role="tab"
                aria-selected={themeTab === 'light'}
                className={`bt-seg-btn${themeTab === 'light' ? ' is-active' : ''}`}
                onClick={() => setThemeTab('light')}
              >
                <Sun size={14} aria-hidden="true" />
                <span>Claros ({THEME_OPTIONS.filter(t => t.mode === 'light').length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={themeTab === 'dark'}
                className={`bt-seg-btn${themeTab === 'dark' ? ' is-active' : ''}`}
                onClick={() => setThemeTab('dark')}
              >
                <Moon size={14} aria-hidden="true" />
                <span>Oscuros ({THEME_OPTIONS.filter(t => t.mode === 'dark').length})</span>
              </button>
            </div>

            <div
              role="radiogroup"
              aria-label="Tema de la aplicación"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '8px',
              }}
            >
              {THEME_OPTIONS.filter(t => t.mode === themeTab).map((t) => {
                const isActive = appTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => handleThemeChange(t.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      minHeight: '52px',
                      padding: '10px 12px',
                      borderRadius: 'var(--r-tile)',
                      border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                      background: isActive ? 'var(--accent-bg)' : 'var(--raised)',
                      color: 'var(--ink)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'border-color 140ms ease, background 140ms ease, transform 120ms ease',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '10px',
                        flexShrink: 0,
                        background: t.swatch,
                        border: '1px solid rgba(128, 128, 128, 0.28)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)'
                      }}
                    >
                      <span
                        style={{
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: t.accent,
                          border: `2px solid ${t.mode === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.12)'}`
                        }}
                      />
                    </span>
                    <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px', flex: 1 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: isActive ? 700 : 600, color: 'var(--ink)', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.label}
                        </span>
                        {t.badge && (
                          <span style={{
                            padding: '1px 5px',
                            borderRadius: '999px',
                            background: '#85CED1',
                            color: '#0D2022',
                            fontSize: '10.5px',
                            fontWeight: 800,
                            lineHeight: 1.2,
                            flexShrink: 0
                          }}>
                            {t.badge}
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowAllThemes(false)}
              style={{
                marginTop: '10px',
                width: '100%',
                minHeight: '44px',
                borderRadius: 'var(--r-pill)',
                border: '1px solid var(--line)',
                background: 'var(--fill)',
                color: 'var(--ink-muted)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Ver menos temas
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {THEME_OPTIONS.filter(t => ['aqua', 'aqua-dark', 'light', 'dark'].includes(t.id) || t.id === appTheme).slice(0, 4).map((t) => {
                const isActive = appTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => handleThemeChange(t.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      minHeight: '48px',
                      padding: '8px 12px',
                      borderRadius: 'var(--r-tile)',
                      border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                      background: isActive ? 'var(--accent-bg)' : 'var(--raised)',
                      color: 'var(--ink)',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '8px',
                        flexShrink: 0,
                        background: t.swatch,
                        border: '1px solid rgba(128,128,128,0.28)'
                      }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: isActive ? 700 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowAllThemes(true)}
              style={{
                width: '100%',
                minHeight: '44px',
                borderRadius: 'var(--r-pill)',
                border: '1px dashed var(--line)',
                background: 'transparent',
                color: 'var(--accent-text)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Ver todos los {THEME_OPTIONS.length} temas
            </button>
          </div>
        )}
      </section>

      {/* Preferencia de Molino Predeterminado y Agua (Barista Experto directo; plegado en Cotidiano) */}
      {localExpertMode && (
      <>
      <div className="candy-card static" style={{ padding: '18px', cursor: 'default', marginBottom: '14px' }}>
        <h4 className="bt-section-title" style={{ margin: '0 0 4px 0' }}>
          Molino por defecto
        </h4>
        <p className="bt-section-desc" style={{ marginBottom: '12px' }}>
          Selecciona tu molino principal para precargar sus diales y física en cada nueva receta.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))', gap: '8px' }}>
          {GRINDERS.map((grinder) => {
            const isActive = defaultGrinder === grinder.id;
            return (
              <button
                key={grinder.id}
                type="button"
                onClick={() => { 
                  setDefaultGrinder(grinder.id); 
                  localStorage.setItem('default-grinder', grinder.id); 
                  syncPreference({ default_grinder: grinder.id });
                  if (showToast) showToast(`Molino predeterminado: ${grinder.name}`, { type: 'info', duration: 2000 }); 
                }}
                style={{
                  minHeight: '52px',
                  padding: '8px 6px',
                  borderRadius: 'var(--r-control)',
                  border: isActive ? '2px solid var(--color-crimson)' : '1.5px solid var(--border-color)',
                  backgroundColor: isActive ? 'var(--bg-header)' : 'var(--bg-card)',
                  color: 'var(--color-text)',
                  cursor: 'pointer',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '3px',
                  transition: 'var(--transition-ui)'
                }}
              >
                <strong style={{ fontSize: '12px' }}>{grinder.name}</strong>
              </button>
            );
          })}
        </div>
      </div>

      {/* Agua de Preparación (Química base del motor barista) */}
      <section className="candy-card static" style={{ padding: '18px', cursor: 'default', marginBottom: '14px' }} aria-labelledby="bt-water-title">
        <h4 id="bt-water-title" className="bt-section-title" style={{ margin: '0 0 4px 0' }}>
          <Droplet size={16} aria-hidden="true" />
          <span>Agua de Preparación</span>
        </h4>
        <p className="bt-section-desc" style={{ marginBottom: '12px' }}>
          Ajusta automáticamente molienda y temperatura en la asistencia IA según la mineralización de tu agua.
        </p>
        <div role="radiogroup" aria-label="Perfil de agua" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '8px' }}>
          {WATER_PROFILES.map((wp) => {
            const active = waterProfile === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  const saved = setStoredWaterProfile(wp.id);
                  setWaterProfile(saved);
                  syncPreference({ water_profile: saved });
                  if (showToast) showToast(`Agua configurada: ${wp.label} (${wp.tdsRange})`, { type: 'success', duration: 2200 });
                }}
                style={{
                  minHeight: '52px',
                  padding: '10px 12px',
                  borderRadius: 'var(--r-tile)',
                  border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                  background: active ? 'var(--accent-bg)' : 'var(--raised)',
                  color: 'var(--ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <strong style={{ fontSize: '12.5px', color: active ? 'var(--accent-text)' : 'var(--ink)' }}>{wp.label}</strong>
                  <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)' }}>{wp.tdsRange}</span>
                </span>
                <span style={{ fontSize: '11.5px', color: 'var(--ink-muted)', lineHeight: 1.25 }}>{wp.desc}</span>
              </button>
            );
          })}
        </div>
      </section>
      </>
      )}

      {/* Resumen Anual */}
      <div className="candy-card static" style={{ padding: '16px 18px', cursor: 'default', marginBottom: '14px' }}>
        <h4 className="bt-section-title" style={{ margin: '0 0 10px 0' }}>
          <Sparkles size={16} aria-hidden="true" />
          <span>Resumen anual</span>
        </h4>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="barista-btn-primary"
            style={{ flex: 1, minWidth: '160px', minHeight: '44px', fontSize: '12.5px', margin: 0 }}
            disabled={wrappedLoading}
            onClick={handleOpenWrapped}
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>{wrappedLoading ? 'Cargando…' : 'Ver BeanTag Wrapped 2026'}</span>
          </button>
          {typeof onOpenOnboarding === 'function' && (
            <button
              type="button"
              className="barista-btn-secondary"
              style={{ flex: 1, minWidth: '150px', minHeight: '44px', fontSize: '12.5px', margin: 0 }}
              onClick={onOpenOnboarding}
            >
              <span>Personalizar perfil</span>
            </button>
          )}
        </div>
      </div>

      {/* Backup and restore section */}
      <div className="candy-card static" style={{ padding: '18px', cursor: 'default', marginBottom: '14px' }}>
        <h4 className="bt-section-title" style={{ margin: '0 0 8px 0' }}>
          Copia de seguridad
        </h4>
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 16px 0', lineHeight: 1.4 }}>
          Exporta tu bitácora o restaura un respaldo en cualquier dispositivo.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button 
              type="button"
              className="btn-candy" 
              style={{ margin: 0, fontSize: '12px', padding: '10px 14px', minHeight: '44px', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} 
              onClick={handleExportBackup}
            >
              <Download size={16} strokeWidth={2.5} />
              JSON Backup
            </button>
            <button 
              type="button"
              className="btn-candy" 
              style={{ margin: 0, fontSize: '12px', padding: '10px 14px', minHeight: '44px', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} 
              onClick={handleExportCsv}
            >
              <FileSpreadsheet size={16} strokeWidth={2.5} />
              Exportar CSV
            </button>
          </div>
          <label 
            className="btn-candy primary" 
            style={{ margin: 0, fontSize: '12px', padding: '12px 14px', minHeight: '44px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', width: '100%', boxSizing: 'border-box', fontWeight: 'bold' }}
          >
            <Upload size={18} strokeWidth={2.5} />
            Cargar Respaldo JSON
            <input 
              type="file" 
              accept=".json" 
              onChange={handleImportBackup} 
              style={{ display: 'none' }} 
            />
          </label>
        </div>
      </div>

      {/* ✨ Herramientas de Barista (Sommelier IA & Carta de Cafés) */}
      <div className="candy-card static" style={{ padding: '18px', cursor: 'default', marginBottom: '14px' }}>
        <div>
          <h4 className="bt-section-title" style={{ margin: '0 0 4px 0' }}>
            <Sparkles size={15} />
            <span>Carta de cafés</span>
          </h4>
          <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 14px 0' }}>
            Comparte lo que tienes en la cava o pide una sugerencia.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: sommelierResult ? '14px' : 0 }}>
          <button
            type="button"
            className="btn-candy"
            onClick={handleAskSommelier}
            disabled={sommelierLoading}
            style={{
              margin: 0,
              padding: '10px',
              fontSize: '12px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              color: 'var(--color-crimson)',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
            }}
          >
            {sommelierLoading ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            <span>{sommelierLoading ? 'Pensando...' : 'Sommelier IA'}</span>
          </button>

          <button
            type="button"
            className="btn-candy"
            onClick={() => handleOpenMenuShare(menuShareTemplate)}
            style={{
              margin: 0,
              padding: '10px',
              fontSize: '12px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              color: 'var(--color-text)',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
            }}
          >
            <Share2 size={15} color="var(--color-crimson)" strokeWidth={2.2} />
            <span>Compartir Carta ({availableBatches.length})</span>
          </button>
        </div>

        {/* Sommelier Recommendation Card */}
        {sommelierResult && (
          <div className="candy-card animate-entrance" style={{ 
            background: 'var(--surface)', 
            border: '1px solid var(--accent-line)', 
            padding: '14px', 
            marginTop: '12px',
            borderRadius: 'var(--r-tile)',
            boxShadow: 'var(--shadow-1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--accent-text)', textTransform: 'uppercase' }}>
                <Compass size={14} />
                <span>Recomendación Sommelier {sommelierResult._source === 'barista_fallback' ? '(Local)' : '(IA)'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {sommelierResult._source === 'barista_fallback' && (
                  <span style={{ 
                    fontSize: '12px', 
                    background: 'var(--barista-instr-bg)', 
                    border: '1px solid var(--barista-instr-border)', 
                    color: 'var(--barista-accent-honey)', 
                    padding: '3px 8px', 
                    borderRadius: 'var(--r-pill)', 
                    fontWeight: '600',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <Zap size={11} />
                    <span>Sommelier Local</span>
                  </span>
                )}
                {sommelierResult.badge && (
                  <span style={{ fontSize: '11.5px', background: 'var(--accent-bg)', border: '1px solid var(--accent-line)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 'var(--r-pill)', fontWeight: 700 }}>
                    {sommelierResult.badge}
                  </span>
                )}
              </div>
            </div>

            {sommelierResult.recommended_batch_id === null ? (
              <div style={{ marginTop: '8px', padding: '10px', background: 'var(--bg-canvas)', borderRadius: 'var(--r-control)', border: '1px dashed var(--border-color)' }}>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '13px', fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
                  Sin dosis disponibles en inventario
                </h4>
                <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                  {sommelierResult.reason || 'Todos los lotes en tu cava tienen 0 dosis restantes. Repón tu stock o registra nuevas dosis para recibir recomendaciones del sommelier.'}
                </p>
                <div style={{ fontSize: '12px', color: 'var(--accent-text)', fontWeight: '600' }}>
                  Sugerencia: Repón dosis de café en tus lotes para activar la selección experta de cata.
                </div>
              </div>
            ) : (
              <>
                <h4 style={{ margin: '4px 0 6px 0', fontSize: '15px', fontFamily: 'var(--font-heading)', color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Coffee size={15} color="var(--accent-text)" />
                  <span>{sommelierResult.recommended_batch_name}</span>
                </h4>

                <p className="bt-section-desc" style={{ marginBottom: '10px' }}>
                  {sommelierResult.reason}
                </p>

                {sommelierResult.flavor_focus && (
                  <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '10px' }}>
                    <span>Perfil:</span>
                    <span style={{ color: 'var(--accent-text)' }}>{sommelierResult.flavor_focus}</span>
                  </div>
                )}

                {onSelectBatch && sommelierResult.recommended_batch_id && (
                  <button
                    type="button"
                    className="barista-btn-primary"
                    style={{ width: '100%', minHeight: '44px', fontSize: '13px', marginTop: '4px' }}
                    onClick={() => onSelectBatch(sommelierResult.recommended_batch_id)}
                  >
                    <span>Abrir y preparar este café</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Avanzado (plegado): IA y NFC */}
      <details className="bt-more bt-section">
        <summary>Avanzado: inteligencia artificial y NFC</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '8px' }}>
      {/* Configuración de Inteligencia Artificial */}
      <div style={{ padding: '16px', borderRadius: 'var(--r-tile)', background: 'var(--fill)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <h4 className="bt-section-title" style={{ margin: 0 }}>
              Configuración de Inteligencia Artificial
            </h4>
            <span style={{ fontSize: '11.5px', background: 'var(--ok-bg)', color: 'var(--ok-text, var(--ok))', padding: '3px 9px', borderRadius: 'var(--r-pill)', fontWeight: '700' }}>
              Barista IA activa (cascada)
            </span>
          </div>
          <p style={{ fontSize: '12px', color: 'var(--ink-muted)', margin: 0, lineHeight: 1.45 }}>
            Barista IA (escáner OCR de bolsas, recetas recomendadas y Sommelier) opera en cascada automática desde el servidor. Solo ingresa una clave personal abajo si quieres usar tu propia cuota.
          </p>
        </div>

        {/* KISS: clave global en el servidor; campo opcional para clave personal */}
        {(
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* API Key Input + Action Buttons */}
            <div>
              <label htmlFor="bt-settings-1" className="barista-label" style={{ marginBottom: '6px' }}>Clave API personal opcional (override Groq)</label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '180px', display: 'flex', alignItems: 'center' }}>
                  <input id="bt-settings-1" aria-label="Clave API personal opcional (gsk_...)" 
                    type={showGroqKey ? 'text' : 'password'} 
                    className="candy-input" 
                    value={groqKey} 
                    onChange={(e) => handleGroqKeyChange(e.target.value)} 
                    placeholder="Vacío = usar clave global del servidor"
                    style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-mono)', minHeight: '44px', fontSize: '13px', paddingRight: '48px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowGroqKey(!showGroqKey)}
                    style={{
                      position: 'absolute',
                      right: '0',
                      width: '44px',
                      height: '44px',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      color: 'var(--color-text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title={showGroqKey ? 'Ocultar clave' : 'Mostrar clave'}
                    aria-label={showGroqKey ? 'Ocultar clave' : 'Mostrar clave'}
                  >
                    {showGroqKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <button 
                  type="button"
                  onClick={handleSaveKey} 
                  className="btn-candy primary"
                  style={{ margin: 0, padding: '10px 18px', fontSize: '13px', whiteSpace: 'nowrap', minHeight: '44px', fontWeight: 'bold' }}
                >
                  Guardar
                </button>
                <button 
                  type="button"
                  onClick={handleTestGroq} 
                  disabled={testGroqLoading}
                  className="btn-candy"
                  style={{ 
                    margin: 0, 
                    padding: '10px 16px', 
                    fontSize: '13px', 
                    whiteSpace: 'nowrap', 
                    minHeight: '44px', 
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {testGroqLoading ? <Loader2 size={16} className="spin" /> : <Activity size={16} color="var(--color-crimson)" />}
                  <span>{testGroqLoading ? 'Probando...' : 'Probar Conexión IA'}</span>
                </button>
              </div>
            </div>

            {/* Test Status Feedback Pill */}
            {testGroqResult && (
              <div 
                style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--r-tile)',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  backgroundColor: testGroqResult.success ? 'var(--ok-bg)' : 'var(--bad-bg)',
                  color: testGroqResult.success ? 'var(--ok-text)' : 'var(--bad-text)'
                }}
              >
                {testGroqResult.success ? (
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px', color: 'var(--ok)' }} />
                ) : (
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '1px', color: 'var(--bad)' }} />
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                  <span style={{ fontWeight: '600' }}>
                    {testGroqResult.success ? 'Conexión Exitosa con Barista IA' : 'Error de Conexión'}
                  </span>
                  <span style={{ fontSize: '12px', lineHeight: 1.35 }}>
                    {testGroqResult.message || testGroqResult.error}
                  </span>
                  {testGroqResult.model && (
                    <span style={{ fontSize: '12px', fontWeight: 'bold', opacity: 0.85, marginTop: '2px' }}>
                      Modelo: {testGroqResult.model}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Herramientas WebNFC */}
      <div style={{ padding: '16px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
        <h4 className="bt-section-title" style={{ margin: '0 0 4px 0' }}>
          Gestión Avanzada WebNFC
        </h4>
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 14px 0', lineHeight: 1.4 }}>
          Diagnostica etiquetas, borra registros nulos o clona lotes en serie a múltiples tubos/frascos.
        </p>
        <button
          type="button"
          className="btn-candy primary"
          onClick={() => setShowNfcModal(true)}
          style={{ width: '100%', margin: 0, minHeight: '44px', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '13px', fontWeight: 'bold' }}
        >
          <Nfc size={18} />
          Abrir Herramientas WebNFC
        </button>
      </div>
        </div>
      </details>

      {showNfcModal && (
        <NfcToolsModal batches={batches} onClose={() => setShowNfcModal(false)} showToast={showToast} />
      )}

      {pendingImportData && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Importar Respaldo"
          onKeyDown={(e) => { if (e.key === 'Escape') setPendingImportData(null); }}
          tabIndex={-1}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 'var(--z-modal)',
            padding: 'calc(20px + env(safe-area-inset-top, 0px)) 20px calc(20px + env(safe-area-inset-bottom, 0px)) 20px',
            overflowY: 'auto', WebkitOverflowScrolling: 'touch'
          }}
        >
          <div className="candy-card static" style={{ width: '100%', maxWidth: '350px', padding: '20px', cursor: 'default', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', margin: 'auto' }}>
            <h3 style={{ fontFamily: 'var(--font-heading)', margin: '0 0 16px 0', fontSize: '16px' }}>Importar Respaldo</h3>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '16px', lineHeight: 1.4 }}>
              ¿Cómo deseas procesar los datos importados?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="importMode" 
                  value="merge" 
                  checked={importMode === 'merge'} 
                  onChange={(e) => setImportMode(e.target.value)} 
                />
                <strong>Fusionar:</strong> Agrega los registros nuevos y mantiene los actuales.
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="importMode" 
                  value="replace" 
                  checked={importMode === 'replace'} 
                  onChange={(e) => setImportMode(e.target.value)} 
                />
                <strong>Reemplazar:</strong> Borra TODO y usa solo los datos del respaldo.
              </label>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button 
                type="button"
                className="btn-candy" 
                style={{ flex: 1, padding: '10px', margin: 0 }}
                onClick={() => setPendingImportData(null)}
              >
                Cancelar
              </button>
              <button 
                type="button"
                className="btn-candy primary" 
                style={{ flex: 1, padding: '10px', margin: 0 }}
                onClick={confirmImportWithMode}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL DE COMPARTIR CARTA DE CAFÉS (FREEZER MENU) */}
      {showMenuShareModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compartir carta de cafés"
          onKeyDown={(e) => { if (e.key === 'Escape') setShowMenuShareModal(false); }}
          tabIndex={-1}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            zIndex: 'var(--z-modal)', 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'flex-start',
            padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch'
          }}
          onClick={() => { setShowMenuShareModal(false); setMenuShareStatus(''); }}
        >
          <div className="candy-card static animate-entrance" style={{
            maxWidth: '480px', width: '100%',
            maxHeight: 'calc(100dvh - 32px)',
            margin: 'auto',
            padding: '16px', boxSizing: 'border-box',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            display: 'flex', flexDirection: 'column', gap: '10px',
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch'
          }} onClick={(e) => e.stopPropagation()}>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '14px', margin: 0, fontWeight: '600', color: 'var(--color-text)' }}>
                    Carta de cafés
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {availableBatches.length > 0 ? availableBatches.length : safeBatches.length} lotes disponibles
                  </span>
                </div>
                <button aria-label="Cerrar" 
                  type="button" 
                  onClick={() => setShowMenuShareModal(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0,
                    minWidth: '44px',
                    minHeight: '44px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--color-text-muted)'
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Template Selector (synced with all 8 official styles) */}
              <div className="bt-style-picker" role="radiogroup" aria-label="Estilo de carta">
                {CARD_STYLE_OPTIONS.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={menuShareTemplate === t.id}
                    className={`bt-style-btn${menuShareTemplate === t.id ? ' is-active' : ''}`}
                    style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px' }}
                    onClick={() => {
                      try { localStorage.setItem('beantag-share-style', t.id); } catch (e) {}
                      handleOpenMenuShare(t.id);
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Image Preview */}
            <div style={{
              textAlign: 'center',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: 'var(--r-control)',
              padding: '8px',
              overflow: 'hidden',
              flex: '0 1 auto',
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {menuShareImage && (
                <img 
                  src={menuShareImage} 
                  alt="Carta de cafés de especialidad" 
                  style={{
                    maxWidth: '100%',
                    maxHeight: 'calc(45dvh - 50px)',
                    height: 'auto',
                    objectFit: 'contain',
                    borderRadius: 'var(--r-control)', 
                    display: 'block',
                    margin: '0 auto',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.14)'
                  }} 
                />
              )}
            </div>

            {menuShareStatus && (
              <div style={{
                textAlign: 'center',
                fontSize: '12px',
                fontWeight: 'bold',
                color: 'var(--color-crimson)',
                background: 'rgba(188, 84, 73, 0.08)',
                padding: '6px',
                borderRadius: 'var(--r-control)'
              }}>
                {menuShareStatus}
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0, marginTop: '4px' }}>
              <button
                type="button"
                className="btn-candy"
                onClick={handleCopyMenuText}
                style={{
                  flex: 1, margin: 0, padding: '10px 8px', fontSize: '12px', fontWeight: 'bold',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--color-text)'
                }}
              >
                <span>Copiar Texto</span>
              </button>

              <button
                type="button"
                className="btn-candy"
                onClick={handleNativeMenuShare}
                style={{
                  flex: 1.3, margin: 0, padding: '10px 8px', fontSize: '12px', fontWeight: '600',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  background: 'var(--color-crimson)', color: 'var(--on-accent)', border: 'none'
                }}
              >
                <Share2 size={14} />
                <span>Compartir Imagen</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showWrappedModal && (
        <Suspense fallback={null}>
          <Wrapped2026Modal
            isOpen={showWrappedModal}
            onClose={() => setShowWrappedModal(false)}
            recipes={wrappedRecipes}
            batches={batches}
          />
        </Suspense>
      )}

      <div style={{ textAlign: 'center', marginTop: '40px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
        <p style={{ fontWeight: 'bold', margin: 0 }}>BeanTag Coffee Bitácora</p>
        <p style={{ margin: '4px 0 0 0' }}>Versión {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.0.0'} • Edición 2027</p>
      </div>
    </div>
  );
}
