import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Nfc, CheckCircle2, AlertCircle, Info, X, Scale } from 'lucide-react';
import { useSharedTimemoreScale } from './context/TimemoreScaleContext';
import Inventory from './components/Inventory';
import BottomNav from './components/BottomNav';
import { apiUrl } from './utils/api';
import { normalizeTheme } from './utils/theme';
import { confirmDialog } from './utils/confirmDialog';

const BatchDetail = lazy(() => import('./components/BatchDetail'));
const BatchCreator = lazy(() => import('./components/BatchCreator'));
const BrewHistory = lazy(() => import('./components/BrewHistory'));
const Settings = lazy(() => import('./components/Settings'));
const QuickBrewView = lazy(() => import('./components/QuickBrewView'));
const NfcToolsModal = lazy(() => import('./components/NfcToolsModal'));
const AuthModal = lazy(() => import('./components/AuthModal'));
const Welcome2027Modal = lazy(() => import('./components/Welcome2027Modal'));

const getInitialRoute = () => {
  const path = window.location.pathname;
  const searchParams = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  const queryBatchId = searchParams.get('batch') || searchParams.get('b');
  const queryRecipeId = searchParams.get('recipe') || searchParams.get('r');
  const recipeId = queryRecipeId ? decodeURIComponent(queryRecipeId) : null;
  
  let targetBatchId = null;
  if (path.includes('/batch/')) {
    const parts = path.split('/batch/');
    if (parts[1]) {
      targetBatchId = decodeURIComponent(parts[1].split('?')[0].replace(/\/$/, ''));
    }
  } else if (queryBatchId) {
    targetBatchId = decodeURIComponent(queryBatchId);
  } else if (hash && hash.includes('/batch/')) {
    const parts = hash.split('/batch/');
    if (parts[1]) {
      targetBatchId = decodeURIComponent(parts[1].split('?')[0].replace(/\/$/, ''));
    }
  } else if (hash && hash.includes('batch=')) {
    const match = hash.match(/batch=([^&]+)/);
    if (match) targetBatchId = decodeURIComponent(match[1]);
  }

  if (targetBatchId) {
    return { view: 'detail', batchId: targetBatchId, recipeId };
  }
  return { view: 'inventory', batchId: null, recipeId: null };
};

export default function App() {
  const initialRoute = getInitialRoute();
  const scale = useSharedTimemoreScale();
  const [currentView, setCurrentView] = useState(initialRoute.view);
  const [batches, setBatches] = useState(null);
  const [selectedBatchId, setSelectedBatchId] = useState(initialRoute.batchId);
  const [selectedRecipeId, setSelectedRecipeId] = useState(initialRoute.recipeId || null);
  const [returnView, setReturnView] = useState('inventory');
  const [prefillRecipe, setPrefillRecipe] = useState(null);
  const [autoStartBrew, setAutoStartBrew] = useState(false);
  const [consumedFromRack, setConsumedFromRack] = useState(null);
  const [lastSubtractedBatch, setLastSubtractedBatch] = useState(null);
  const [batchToEdit, setBatchToEdit] = useState(null);
  const [showNfcTools, setShowNfcTools] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showWelcome2027, setShowWelcome2027] = useState(false);
  
  // User Authentication State
  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('beantag-user')); } catch (e) { return null; }
  });
  const [token, setToken] = useState(() => localStorage.getItem('beantag-token') || '');

  const [theme, setTheme] = useState(() => normalizeTheme(localStorage.getItem('beantag-theme')));

  useEffect(() => {
    const savedTheme = normalizeTheme(localStorage.getItem('beantag-theme'));
    document.documentElement.setAttribute('data-theme', savedTheme);

    const handleThemeChange = () => {
      const updatedTheme = normalizeTheme(localStorage.getItem('beantag-theme'));
      setTheme(updatedTheme);
      document.documentElement.setAttribute('data-theme', updatedTheme);
    };

    window.addEventListener('beantag-theme-changed', handleThemeChange);
    return () => window.removeEventListener('beantag-theme-changed', handleThemeChange);
  }, []);

  useEffect(() => {
    if (theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('beantag-theme', theme);
    }
  }, [theme]);

  useEffect(() => {
    if (!currentUser || initialRoute.batchId || selectedBatchId) return;
    try {
      if (!localStorage.getItem('beantag-v4-2027-seen')) {
        setShowWelcome2027(true);
      }
    } catch (_) {}
  }, [currentUser, selectedBatchId]);

  // iOS / Mobile Virtual Keyboard UX: track visualViewport height, hide BottomNav while typing, and keep focused inputs visible
  useEffect(() => {
    const isEditable = (el) => {
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toUpperCase();
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const t = (el.type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file'].includes(t);
      }
      return Boolean(el.isContentEditable);
    };

    const updateViewportKb = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const kbH = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty('--kb-height', `${kbH}px`);
      if (kbH > 120) {
        document.body.classList.add('keyboard-open');
      } else if (!isEditable(document.activeElement)) {
        document.body.classList.remove('keyboard-open');
      }
    };

    const onFocusIn = (e) => {
      if (!isEditable(e.target)) return;
      document.body.classList.add('keyboard-open');
      setTimeout(() => {
        try {
          if (document.activeElement === e.target && typeof e.target.scrollIntoView === 'function') {
            e.target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          }
        } catch (err) {}
      }, 280);
    };

    const onFocusOut = () => {
      setTimeout(() => {
        if (!isEditable(document.activeElement)) {
          document.body.classList.remove('keyboard-open');
          document.documentElement.style.setProperty('--kb-height', '0px');
        }
      }, 120);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', updateViewportKb);
    window.visualViewport?.addEventListener('scroll', updateViewportKb);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', updateViewportKb);
      window.visualViewport?.removeEventListener('scroll', updateViewportKb);
      document.body.classList.remove('keyboard-open');
      document.documentElement.style.setProperty('--kb-height', '0px');
    };
  }, []);

  // Toast Notification System State
  const [toast, setToast] = useState({
    visible: false,
    message: '',
    type: 'info',
    showUndo: false,
    onUndo: null,
    duration: 3000
  });

  const toastTimerRef = useRef(null);

  const showToast = (message, options = {}) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({
      visible: true,
      message,
      type: options.type || 'info',
      showUndo: options.showUndo || false,
      onUndo: typeof options.onUndo === 'function' ? options.onUndo : null,
      duration: options.duration || 3000
    });
    toastTimerRef.current = setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false }));
    }, options.duration || 3000);
  };

  const dismissToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(prev => ({ ...prev, visible: false }));
  };

  // Delete Confirmation Modal State (R10)
  const [deleteModal, setDeleteModal] = useState({
    visible: false,
    batchId: null,
    batchName: ''
  });

  const handleAuthSuccess = (arg1, arg2) => {
    // Defensively handle both (userData, authToken) and (responseObj)
    const userData = (arg1 && arg1.user) ? arg1.user : arg1;
    const authToken = arg2 || (arg1 && arg1.token) || '';

    setCurrentUser(userData);
    setToken(authToken);

    if (userData) {
      localStorage.setItem('beantag-user', JSON.stringify(userData));
    }
    if (authToken) {
      localStorage.setItem('beantag-token', authToken);
    }

    setShowAuthModal(false);
    fetchBatches(authToken);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setToken('');
    setBatches([]);
    localStorage.removeItem('beantag-token');
    localStorage.removeItem('beantag-user');
    if (currentView === 'creator') {
      setCurrentView('inventory');
    }
    showToast('Has cerrado sesión.', { type: 'info', duration: 2000 });
    fetchBatches('');
  };

  const fetchBatches = (authToken = token) => {
    const headers = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
    fetch(apiUrl('api/batches'), { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (Array.isArray(data)) setBatches(data);
      })
      .catch(err => {
        console.error('fetchBatches error:', err);
        setBatches(prev => (prev === null ? [] : prev));
        showToast('No se pudo cargar el inventario. Verifica tu conexión.', { type: 'error', duration: 4000 });
      });
  };

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const urlAuthToken = searchParams.get('auth_token');
    const urlAuthError = searchParams.get('auth_error');
    if (urlAuthToken) {
      localStorage.setItem('beantag-token', urlAuthToken);
      setToken(urlAuthToken);
      searchParams.delete('auth_token');
      const cleanQuery = searchParams.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`);
    } else if (urlAuthError) {
      showToast(urlAuthError, { type: 'error', duration: 4000 });
      searchParams.delete('auth_error');
      const cleanQuery = searchParams.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`);
    }

    const savedToken = urlAuthToken || localStorage.getItem('beantag-token');
    if (savedToken) {
      fetch(apiUrl('api/auth/me'), {
        headers: { 'Authorization': `Bearer ${savedToken}` }
      })
      .then(res => {
        if (res.status === 401 || res.status === 403) {
          const authErr = new Error('Token expirado');
          authErr.isAuthInvalid = true;
          throw authErr;
        }
        if (!res.ok) throw new Error('Error temporal de servidor');
        return res.json();
      })
      .then(data => {
        if (data && data.user) {
          setCurrentUser(data.user);
          localStorage.setItem('beantag-user', JSON.stringify(data.user));
          fetchBatches(savedToken);
          fetch(apiUrl('api/user/preferences'), {
            headers: { 'Authorization': `Bearer ${savedToken}` }
          })
            .then(r => (r.ok ? r.json() : null))
            .then(pref => {
              if (pref?.water_profile) {
                try { localStorage.setItem('beantag-water-profile', pref.water_profile); } catch (_) {}
              }
            })
            .catch(() => {});
        } else {
          setCurrentUser(null);
          setToken('');
          localStorage.removeItem('beantag-token');
          localStorage.removeItem('beantag-user');
          fetchBatches('');
        }
      })
      .catch((err) => {
        if (err && err.isAuthInvalid) {
          console.warn('Sesión no válida o expirada:', err);
          setCurrentUser(null);
          setToken('');
          localStorage.removeItem('beantag-token');
          localStorage.removeItem('beantag-user');
          fetchBatches('');
        } else {
          console.warn('Error de red validando sesión; manteniendo sesión cacheada:', err);
          fetchBatches(savedToken);
        }
      });
    } else {
      fetchBatches('');
    }
    
    const route = getInitialRoute();
    if (route.view === 'detail' && route.batchId) {
      setSelectedBatchId(route.batchId);
      setSelectedRecipeId(route.recipeId || null);
      setCurrentView('detail');
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const route = getInitialRoute();
      if (route.view === 'detail' && route.batchId) {
        setSelectedBatchId(route.batchId);
        setSelectedRecipeId(route.recipeId || null);
        setCurrentView('detail');
      } else {
        setCurrentView('inventory');
        setSelectedBatchId(null);
        setSelectedRecipeId(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectBatch = (batchOrId, options = {}) => {
    const id = typeof batchOrId === 'object' && batchOrId !== null ? batchOrId.id : batchOrId;
    if (['inventory', 'brews', 'settings', 'quick_brew'].includes(currentView)) {
      setReturnView(currentView);
    }
    setSelectedBatchId(id);
    setSelectedRecipeId(options && options.recipeId ? options.recipeId : null);
    setPrefillRecipe(options && options.prefillRecipe ? options.prefillRecipe : null);
    setAutoStartBrew(Boolean(options && (options.autoStart || options.openBrew)));
    setConsumedFromRack(options && options.doseAlreadyConsumed ? (options.consumedSlotInfo || true) : null);
    setCurrentView('detail');
  };

  const handleNavigateTab = (nextView) => {
    if (nextView === 'creator') {
      if (!currentUser) {
        setShowAuthModal(true);
        return;
      }
      setBatchToEdit(null);
      setSelectedBatchId(null);
      setSelectedRecipeId(null);
      setPrefillRecipe(null);
      setConsumedFromRack(null);
      setCurrentView('creator');
      return;
    }
    setBatchToEdit(null);
    setSelectedBatchId(null);
    setSelectedRecipeId(null);
    setPrefillRecipe(null);
    setConsumedFromRack(null);
    if (nextView === 'inventory' && window.location.pathname !== '/beantag/') {
      window.history.pushState({}, '', '/beantag/');
    }
    setCurrentView(nextView);
  };

  const handleBack = () => {
    if (batchToEdit) {
      setCurrentView('detail');
      setSelectedBatchId(batchToEdit.id);
      setBatchToEdit(null);
    } else {
      const targetTab = ['inventory', 'brews', 'settings', 'quick_brew'].includes(returnView) ? returnView : 'inventory';
      window.history.pushState({}, '', '/beantag/');
      setCurrentView(targetTab);
      setSelectedBatchId(null);
      setSelectedRecipeId(null);
      setPrefillRecipe(null);
      setConsumedFromRack(null);
    }
    fetchBatches();
  };

  const handleSubtractDose = (id, callback, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    const payload = { change: -1 };
    if (options && options.preferredRackId) {
      payload.preferred_rack_id = options.preferredRackId;
    }
    fetch(apiUrl(`api/batches/${id}/doses`), {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload)
    })
    .then(async res => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al restar dosis');
      }
      return data;
    })
    .then(data => {
      if (data.success) {
        if (callback) callback(data);
        fetchBatches();
        const freedSlot = Array.isArray(data.freed_slots) && data.freed_slots.length > 0
          ? data.freed_slots[0]
          : null;
        setLastSubtractedBatch({
          id,
          actualWeightDelta: data.actual_weight_delta,
          freedSlot
        });
        const toastMsg = freedSlot
          ? `Tubo #${String(freedSlot.position).padStart(2, '0')} de ${freedSlot.rack_name} descontado.`
          : 'Dosis restada con éxito.';
        showToast(toastMsg, { type: 'success', duration: 5500, showUndo: true });
        
        const badge = document.getElementById('doses-detail-badge');
        if (badge) {
          badge.classList.remove('bounce-pop');
          void badge.offsetWidth;
          badge.classList.add('bounce-pop');
        }
      }
    })
    .catch(err => {
      showToast(err.message, { type: 'error', duration: 4000 });
    });
  };

  // R4: Undo without page reload — re-fetch batch data instead
  const handleUndo = () => {
    if (!lastSubtractedBatch) return;
    const targetId = typeof lastSubtractedBatch === 'object' ? lastSubtractedBatch.id : lastSubtractedBatch;
    const weightDelta = typeof lastSubtractedBatch === 'object' ? lastSubtractedBatch.actualWeightDelta : undefined;
    const freedSlot = typeof lastSubtractedBatch === 'object' ? lastSubtractedBatch.freedSlot : null;
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    const body = freedSlot
      ? { change: 1, restore_slot: { rack_id: freedSlot.rack_id, position: freedSlot.position } }
      : (weightDelta !== undefined && weightDelta < 0
          ? { weight_change: Math.abs(weightDelta) }
          : { change: 1 });
    fetch(apiUrl(`api/batches/${targetId}/doses`), {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body)
    })
    .then(async res => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al restaurar dosis');
      }
      return data;
    })
    .then(data => {
      if (data.success) {
        dismissToast();
        showToast(
          freedSlot
            ? `Tubo #${String(freedSlot.position).padStart(2, '0')} de ${freedSlot.rack_name} restaurado.`
            : 'Dosis restaurada.',
          { type: 'info', duration: 2400 }
        );
        // R4: Instead of window.location.reload(), re-fetch batches
        fetchBatches();
        // If in detail view, trigger a re-fetch via key change
        if (currentView === 'detail' && selectedBatchId === targetId) {
          setSelectedBatchId(null);
          setTimeout(() => setSelectedBatchId(targetId), 50);
        }
      }
    })
    .catch(err => {
      showToast(err.message, { type: 'error', duration: 4000 });
    });
  };

  // R5: Save recipe with toast transition + automatic tube deduction
  // opts.stay: the brew guide keeps the user on screen (it shows its own confirmation + undo)
  const handleSaveRecipe = (recipePayload, opts = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    return fetch(apiUrl('api/recipes'), {
      method: 'POST',
      headers,
      body: JSON.stringify(recipePayload)
    })
    .then(async res => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al guardar la receta');
      }
      return data;
    })
    .then(data => {
      if (data.success) {
        fetchBatches();
        if (!opts.stay) {
          const freed = Array.isArray(data.freed_slots) && data.freed_slots.length > 0 ? data.freed_slots[0] : null;
          const msg = recipePayload.skip_deduction
            ? 'Receta guardada en bitácora (el tubo ya había sido descontado).'
            : freed
              ? `Receta guardada y Tubo #${String(freed.position).padStart(2, '0')} de ${freed.rack_name} descontado.`
              : 'Receta guardada y stock descontado del inventario.';
          showToast(msg, { type: 'success', duration: 2800 });
          setTimeout(() => {
            handleBack();
          }, 1500);
        }
      }
      return data;
    })
    .catch(err => {
      showToast(err.message, { type: 'error', duration: 4000 });
      if (opts.stay) throw err;
      return null;
    });
  };

  // Undo a brew saved from the guide: delete the log entry and give the dose back (unless deduction was skipped)
  const handleUndoRecipe = async ({ recipeId, batchId, doseG, isBag, skipDeduction }) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    if (recipeId) {
      const del = await fetch(apiUrl(`api/recipes/${recipeId}`), { method: 'DELETE', headers });
      if (!del.ok) throw new Error('No se pudo deshacer el registro');
    }
    if (batchId && !skipDeduction) {
      const body = isBag && doseG ? { weight_change: Number(doseG) } : { change: 1 };
      const res = await fetch(apiUrl(`api/batches/${batchId}/doses`), { method: 'PATCH', headers, body: JSON.stringify(body) });
      if (!res.ok) throw new Error('No se pudo devolver la dosis');
    }
    fetchBatches();
    showToast(
      skipDeduction ? 'Deshecho: registro borrado de la bitácora.' : 'Deshecho: registro borrado y dosis devuelta.',
      { type: 'info', duration: 2500 }
    );
  };

  // R1: NFC scan with toast instead of alert
  const handleNfcScan = async () => {
    if ('NDEFReader' in window) {
      try {
        const ndef = new NDEFReader();
        await ndef.scan();
        showToast('Lector NFC activado. Acerca el tag...', { type: 'info', duration: 8000 });
        ndef.onreading = (event) => {
          const message = event.message;
          for (const record of message.records) {
            if (record.recordType === 'url') {
              const decoder = new TextDecoder();
              const url = decoder.decode(record.data);
              let batchId = null;
              try {
                const parsed = new URL(url, window.location.origin);
                batchId = parsed.searchParams.get('batch') || parsed.searchParams.get('b');
                if (!batchId && parsed.pathname.includes('/batch/')) {
                  batchId = decodeURIComponent(parsed.pathname.split('/batch/')[1].split('?')[0].replace(/\/$/, ''));
                }
              } catch (e) {
                const parts = url.split('/batch/');
                if (parts.length > 1) batchId = parts[1].trim();
              }
              if (batchId) {
                setSelectedBatchId(batchId);
                setCurrentView('detail');
                showToast(`Café detectado: ${batchId}`, { type: 'success', duration: 3000 });
              }
            }
          }
        };
      } catch (error) {
        showToast('Error al escanear NFC: ' + error.message, { type: 'error', duration: 4000 });
      }
    } else {
      showToast('NFC no disponible. En iPhone, acerca el tag desde la pantalla de inicio.', { type: 'info', duration: 5000 });
    }
  };

  // R10: Delete batch handler
  const handleDeleteBatch = (batchId, batchName) => {
    setDeleteModal({ visible: true, batchId, batchName });
  };

  const confirmDeleteBatch = () => {
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    fetch(apiUrl(`api/batches/${deleteModal.batchId}`), { 
      method: 'DELETE',
      headers
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Error al eliminar lote');
        }
        return data;
      })
      .then(data => {
        if (data.success) {
          setDeleteModal({ visible: false, batchId: null, batchName: '' });
          showToast('Lote eliminado.', { type: 'success', duration: 2500 });
          handleBack();
        }
      })
      .catch(err => {
        showToast(err.message, { type: 'error', duration: 4000 });
      });
  };
  // Modern App Notification Banner tokens (Sonner / iOS style)
  const toastMeta = {
    success: {
      title: 'Listo',
      icon: <CheckCircle2 size={17} strokeWidth={2.3} />,
      badgeBg: 'var(--ok-bg)',
      badgeColor: 'var(--ok-text)',
      accentBorder: 'color-mix(in oklab, var(--ok) 32%, transparent)'
    },
    error: {
      title: 'Aviso',
      icon: <AlertCircle size={17} strokeWidth={2.3} />,
      badgeBg: 'var(--bad-bg)',
      badgeColor: 'var(--bad-text)',
      accentBorder: 'color-mix(in oklab, var(--bad) 32%, transparent)'
    },
    info: {
      title: 'BeanTag',
      icon: <Info size={17} strokeWidth={2.3} />,
      badgeBg: 'var(--accent-bg)',
      badgeColor: 'var(--accent-text)',
      accentBorder: 'var(--line, var(--border-color))'
    }
  };

  return (
    <div className="app-container">
      <header className="app-header bt-appbar">
        <button
          type="button"
          className="bt-appbar-brand"
          onClick={() => handleNavigateTab('inventory')}
          aria-label="Ir a mi cava"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="22" height="22" aria-hidden="true">
            <g transform="rotate(-28 50 50)">
              <ellipse cx="50" cy="52" rx="29" ry="40" fill="var(--brand, #C23B22)" />
              <path d="M50 31 C 40 45, 60 58, 50 72 C 46 78, 47 84, 50 88" fill="none" stroke="var(--surface, #FBFAF8)" strokeWidth="6" strokeLinecap="round" />
              <circle cx="50" cy="21" r="4.8" fill="var(--surface, #FBFAF8)" />
            </g>
          </svg>
          <span>BeanTag</span>
        </button>
        <div className="bt-appbar-actions">
          {scale.connected && (
            <button
              type="button"
              className="bt-ble-pill"
              onClick={() => scale.tare()}
              title="Balanza conectada — toca para tarar"
              aria-label={`Balanza conectada: ${scale.weightG.toFixed(1)} gramos. Toca para tarar`}
            >
              <Scale size={13} aria-hidden="true" />
              <span>{scale.weightG.toFixed(1)}g</span>
            </button>
          )}
          {currentUser && (
            <button
              type="button"
              className="bt-appbar-btn"
              onClick={() => setShowNfcTools(true)}
              title="Herramientas NFC"
              aria-label="Herramientas NFC"
            >
              <Nfc size={18} strokeWidth={2} />
            </button>
          )}
          {currentUser ? (
            <button
              type="button"
              className="bt-appbar-btn bt-appbar-avatar"
              onClick={() => handleNavigateTab('settings')}
              title="Mi perfil y equipo"
              aria-label={`Perfil de ${currentUser.name || 'usuario'}`}
            >
              {currentUser.picture ? (
                <img src={currentUser.picture} alt="" />
              ) : (
                <div className="bt-appbar-initial">{currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}</div>
              )}
            </button>
          ) : (
            <button
              type="button"
              className="btn-candy primary bt-appbar-login"
              onClick={() => setShowAuthModal(true)}
            >
              Entrar
            </button>
          )}
        </div>
      </header>

      <main 
        onScroll={(e) => {
          if (e.currentTarget.scrollLeft !== 0) {
            e.currentTarget.scrollLeft = 0;
          }
        }}
        style={{ flex: 1, position: 'relative', width: '100%', maxWidth: '100%', overflowX: 'hidden' }}
      >
        {currentView === 'inventory' && (
          <Inventory 
            batches={batches} 
            currentUser={currentUser}
            onRequireAuth={() => setShowAuthModal(true)}
            onSelectBatch={handleSelectBatch} 
            onCreateTrigger={() => {
              if (!currentUser) {
                setShowAuthModal(true);
              } else {
                setCurrentView('creator');
              }
            }}
            onSubtractDose={handleSubtractDose}
            onRefreshBatches={fetchBatches}
            showToast={showToast}
          />
        )}

        <Suspense fallback={<div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="barista-spinner" /></div>}>
          {currentView === 'quick_brew' && (
            <QuickBrewView
              onBack={() => handleNavigateTab('inventory')}
              showToast={showToast}
              currentUser={currentUser}
              onRequireAuth={() => setShowAuthModal(true)}
              onRefreshBatches={fetchBatches}
              onOpenBatch={(batchId) => handleSelectBatch(batchId)}
            />
          )}

          {currentView === 'detail' && selectedBatchId && (
            <BatchDetail 
              key={`${selectedBatchId}:${selectedRecipeId || ''}`}
              batchId={selectedBatchId} 
              batches={batches}
              currentUser={currentUser}
              onRequireAuth={() => setShowAuthModal(true)}
              prefillRecipe={prefillRecipe}
              initialRecipeId={selectedRecipeId}
              autoStartBrew={autoStartBrew}
              onAutoStartHandled={() => setAutoStartBrew(false)}
              consumedFromRack={consumedFromRack}
              onConsumeHandled={() => setConsumedFromRack(null)}
              onUndoRecipe={handleUndoRecipe}
              onBack={handleBack}
              onSubtractDose={handleSubtractDose}
              onSaveRecipe={handleSaveRecipe}
              onDeleteBatch={handleDeleteBatch}
              onEditBatch={(batch) => { setBatchToEdit(batch); setCurrentView('creator'); }}
              onRefreshBatches={fetchBatches}
              showToast={showToast}
            />
          )}

          {currentView === 'creator' && (
            <BatchCreator 
              batchToEdit={batchToEdit}
              onRefreshBatches={fetchBatches}
              onBatchCreated={() => {
                fetchBatches();
                if (batchToEdit) {
                  setCurrentView('detail');
                  setSelectedBatchId(batchToEdit.id);
                  setBatchToEdit(null);
                } else {
                  setCurrentView('inventory');
                }
              }} 
              onBack={handleBack}
              onCancel={handleBack}
              showToast={showToast}
            />
          )}

          {currentView === 'brews' && (
            <BrewHistory 
              batches={batches}
              currentUser={currentUser}
              onRequireAuth={() => setShowAuthModal(true)}
              onSelectBatch={handleSelectBatch}
              onSaveRecipe={handleSaveRecipe}
              onUndoRecipe={handleUndoRecipe}
              onRefreshBatches={fetchBatches}
              onNavigateToInventory={() => setCurrentView('inventory')}
              showToast={showToast}
            />
          )}

          {currentView === 'settings' && (
            <Settings 
              theme={theme}
              setTheme={setTheme}
              currentUser={currentUser}
              batches={batches}
              onLogout={handleLogout}
              onRequireAuth={() => setShowAuthModal(true)}
              onSelectBatch={handleSelectBatch}
              onOpenWelcome2027={() => setShowWelcome2027(true)}
              showToast={showToast}
            />
          )}
        </Suspense>
      </main>

      {toast.visible && (() => {
        const meta = toastMeta[toast.type] || toastMeta.info;
        return (
          <div
            className="toast-notification"
            role={toast.type === 'error' ? 'alert' : 'status'}
            aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
            style={{
              borderColor: meta.accentBorder
            }}
          >
            <div
              className="toast-icon-badge"
              style={{
                backgroundColor: meta.badgeBg,
                color: meta.badgeColor
              }}
              aria-hidden="true"
            >
              {meta.icon}
            </div>
            <div className="toast-body">
              <div className="toast-title">{meta.title}</div>
              <div className="toast-msg">{toast.message}</div>
            </div>
            <div className="toast-actions">
              {toast.showUndo && (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof toast.onUndo === 'function') {
                      const undoFn = toast.onUndo;
                      dismissToast();
                      undoFn();
                    } else {
                      handleUndo();
                    }
                  }}
                  className="toast-undo-btn"
                >
                  Deshacer
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                className="toast-close-btn"
                aria-label="Cerrar notificación"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        );
      })()}

      {deleteModal.visible && typeof document !== 'undefined' && createPortal(
        <div
          className="bento-modal-overlay"
          style={{
            zIndex: 'var(--z-modal)',
            padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={() => setDeleteModal({ visible: false, batchId: null, batchName: '' })}
          onKeyDown={(e) => { if (e.key === 'Escape') setDeleteModal({ visible: false, batchId: null, batchName: '' }); }}
          tabIndex={-1}
        >
          <div
            className="candy-card static animate-entrance"
            style={{ maxWidth: '340px', width: '100%', padding: '20px', margin: 'auto', textAlign: 'center', cursor: 'default' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id="delete-modal-title" style={{ margin: '0 0 8px 0', fontFamily: 'var(--font-heading)' }}>¿Eliminar este Lote?</h4>
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
              Se eliminará "{deleteModal.batchName}" y todo su historial de tubos. Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button 
                type="button"
                className="barista-btn-secondary" 
                style={{ flex: 1, margin: 0, textAlign: 'center' }} 
                onClick={() => setDeleteModal({ visible: false, batchId: null, batchName: '' })}
              >
                Cancelar
              </button>
              <button 
                type="button"
                className="barista-btn-danger" 
                style={{ flex: 1 }} 
                onClick={confirmDeleteBatch}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <Suspense fallback={null}>
        {showNfcTools && (
          <NfcToolsModal batches={batches} onClose={() => setShowNfcTools(false)} showToast={showToast} />
        )}

        {showAuthModal && (
          <AuthModal 
            isOpen={showAuthModal} 
            onClose={() => setShowAuthModal(false)} 
            onSuccess={handleAuthSuccess} 
            showToast={showToast} 
          />
        )}

        {showWelcome2027 && (
          <Welcome2027Modal
            isOpen={showWelcome2027}
            currentTheme={theme}
            onSelectTheme={(nextTheme) => {
              setTheme(nextTheme);
              localStorage.setItem('beantag-theme', nextTheme);
              if (token) {
                fetch(apiUrl('api/user/preferences'), {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ theme: nextTheme })
                }).catch(() => {});
              }
              showToast(`Tema activado: ${nextTheme === 'aqua' ? 'Aqua 27' : 'Kissa Aqua'}`, { type: 'info', duration: 2500 });
            }}
            onClose={() => setShowWelcome2027(false)}
          />
        )}
      </Suspense>

      {/* Genjutsu Floating Bottom Navigation Bar (hidden on detail child view so sticky CTA owns the bottom dock) */}
      {currentView !== 'detail' && (
        <BottomNav currentView={currentView} setCurrentView={handleNavigateTab} canCreate={Boolean(currentUser)} />
      )}
    </div>
  );
}
