import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { confirmDialog, alertDialog } from '../utils/confirmDialog';
import { formatLocalDateStr } from '../utils/date';
import { Trash2, Image as ImageIcon, Share2, ClipboardCopy, X, Search, RotateCcw, Filter, Zap, Droplet, Coffee, Edit3, SlidersHorizontal, Play } from 'lucide-react';
import { stripEmojis, RenderScaChips } from '../utils/scaIcons';
import { apiUrl } from '../utils/api';
import { generateRecipeCardImage, generateCoffeeStickerImage, getPreferredCardFormat, setPreferredCardFormat, normalizeCardStyle, DEFAULT_CARD_STYLE } from '../utils/cardGenerator';
import { parseGrindToMicrons } from '../utils/grinders';
import StickerShareModal from './StickerShareModal';
import { MethodIcon } from './icons/CoffeeIcons';

const BrewGuideModal = lazy(() => import('./BrewGuideModal'));

const getMethodLucideIcon = (methodName, size = 18) => (
  <MethodIcon method={methodName} size={size} style={{ color: 'var(--accent-text, var(--accent))' }} />
);

export default function BrewHistory({
  onNavigateToInventory,
  onSelectBatch,
  onSaveRecipe,
  onUndoRecipe,
  onRefreshBatches,
  batches,
  currentUser,
  onRequireAuth,
  showToast
}) {
  const [history, setHistory] = useState(null); // null = loading, [] = empty
  const [fetchError, setFetchError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [repeatBrew, setRepeatBrew] = useState(null);

  const handleRepeatExtraction = (item, e) => {
    if (e) e.stopPropagation();
    const doseIn = parseFloat(item.dose_in_g) || 18;
    const ratioMatch = String(item.ratio || '1:16').match(/1\s*:\s*([\d.]+)/);
    const ratioNum = ratioMatch ? parseFloat(ratioMatch[1]) : 16;
    const waterTotal = parseFloat(item.dose_out_g) || Math.round(doseIn * ratioNum);
    const tempNum = parseFloat(String(item.temperature || 93).replace(/[^0-9.]/g, '')) || 93;
    const matchedBatch = (Array.isArray(batches) ? batches : []).find(b => b.id === item.batch_id) || {
      id: item.batch_id,
      name: item.batch_name || 'Café de Especialidad',
      origin: item.batch_origin || '',
      roaster: item.batch_roaster || ''
    };
    setRepeatBrew({
      batch: matchedBatch,
      recipe: {
        method: item.method || 'V60 (Filtrado)',
        dose_in_g: doseIn,
        water_total_g: waterTotal,
        ratio: item.ratio || `1:${ratioNum}`,
        temperature: tempNum,
        brew_time: item.brew_time || '3:00 min',
        grind: item.grind || '',
        notes: item.notes || ''
      }
    });
  };
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [editForm, setEditForm] = useState({
    method: '',
    grind: '',
    ratio: '',
    brew_time: '',
    temperature: '',
    sensory_balance: '',
    sensory_body: '',
    sensory_extraction: '',
    notes: '',
    rating: 0,
    dose_in_g: '',
    dose_out_g: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [shareImage, setShareImage] = useState(null);
  const [shareStatus, setShareStatus] = useState('');
  const [shareIncludeRecipe, setShareIncludeRecipe] = useState(true);
  const [shareFormat, setShareFormat] = useState('sticker'); // sticker over a photo (default) | 'card'
  const [cardFormat, setCardFormat] = useState(() => getPreferredCardFormat()); // 'feed' (4:5) | 'story' (9:16)
  const [stickerTransparent, setStickerTransparent] = useState(false);
  const [stickerOrientation, setStickerOrientation] = useState('horizontal'); // 'horizontal' | 'vertical'
  const [shareTemplate, setShareTemplate] = useState(() => {
    try {
      const pref = localStorage.getItem('beantag-share-style');
      return normalizeCardStyle(pref);
    } catch (e) {
      return DEFAULT_CARD_STYLE;
    }
  });
  const textureRef = useRef(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState('Todos');

  const handleSaveRepeatedBrew = async (tunedData) => {
    if (!repeatBrew?.batch?.id || !tunedData) return null;
    const batchObj = repeatBrew.batch;
    const payload = {
      batch_id: batchObj.id,
      method: tunedData.method || repeatBrew.recipe.method,
      ratio: tunedData.ratio || repeatBrew.recipe.ratio,
      grind: tunedData.grind || repeatBrew.recipe.grind,
      temperature: typeof tunedData.temperature === 'number' ? `${tunedData.temperature}°C` : tunedData.temperature,
      brew_time: tunedData.brew_time || repeatBrew.recipe.brew_time,
      notes: tunedData.notes || '',
      sensory_extraction: tunedData.sensory_extraction || 'En Punto',
      rating: tunedData.rating || 5,
      dose_in_g: tunedData.dose_in_g || repeatBrew.recipe.dose_in_g,
      dose_out_g: tunedData.water_total_g || repeatBrew.recipe.water_total_g
    };
    let result = null;
    if (typeof onSaveRecipe === 'function') {
      result = await onSaveRecipe(payload, { stay: true });
    } else {
      const token = localStorage.getItem('beantag-token');
      const res = await fetch(apiUrl('api/recipes'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload)
      });
      result = await res.json();
    }
    if (!result || !result.success) throw new Error((result && result.error) || 'No se pudo guardar');
    setReloadKey(k => k + 1);
    if (onRefreshBatches) onRefreshBatches();
    return {
      ...result,
      payload,
      undo: typeof onUndoRecipe === 'function'
        ? async () => {
            await onUndoRecipe({ recipeId: result.recipe_id, batchId: batchObj.id, doseG: payload.dose_in_g, isBag: batchObj.storage_type === 'bag' });
            setReloadKey(k => k + 1);
            if (onRefreshBatches) onRefreshBatches();
          }
        : null
    };
  };

  useEffect(() => {
    let active = true;
    setFetchError(false);
    const token = localStorage.getItem('beantag-token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    fetch(apiUrl('api/recipes'), { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (active) {
          setHistory(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (active) {
          setFetchError(true);
          setHistory([]);
        }
      });
      
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}paper_texture.webp`;
    img.onload = () => { textureRef.current = img; };

    return () => { active = false; };
  }, [currentUser?.id, reloadKey]);


  const dataURLtoBlob = (dataurl) => {
    const arr = dataurl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  };

  const loadTexture = () => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = `${import.meta.env.BASE_URL}paper_texture.webp`;
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
    });
  };

  const exportRecipeAsImage = async (recipe, templateOverride, includeRecipeOverride, formatOverride, transparentOverride, orientationOverride) => {
    const currentTpl = templateOverride || shareTemplate || DEFAULT_CARD_STYLE;
    const incRecipe = includeRecipeOverride !== undefined ? includeRecipeOverride : shareIncludeRecipe;
    const currentFormat = formatOverride !== undefined ? formatOverride : shareFormat;
    const isTransparent = transparentOverride !== undefined ? transparentOverride : stickerTransparent;
    const currentOrientation = orientationOverride !== undefined ? orientationOverride : stickerOrientation;

    setShareStatus(currentFormat === 'sticker' ? 'Generando Sticker Story...' : 'Generando tarjeta en Ultra-HD...');
    setShareImage(null);

    try {
      let dataUrl;
      if (currentFormat === 'sticker') {
        dataUrl = await generateCoffeeStickerImage(recipe, { template: currentTpl, transparent: isTransparent, orientation: currentOrientation, includeRecipe: incRecipe });
        setShareStatus('Sticker Story generado con éxito');
      } else {
        dataUrl = await generateRecipeCardImage(recipe, currentTpl, incRecipe);
        setShareStatus('Tarjeta generada con éxito');
      }
      setShareImage(dataUrl);
    } catch (err) {
      console.error("Canvas export error:", err);
      setShareStatus('Error al generar imagen: ' + err.message);
    }
  };


  const handleNativeShare = async () => {
    if (!shareImage || !selectedRecipe) return;
    setShareStatus('Intentando compartir...');

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;

    console.log("[BeanTag] NativeShare triggered. Env:", { isIOS, isStandalone, hasShare: !!navigator.share, hasClipboard: !!navigator.clipboard });

    try {
      const blob = dataURLtoBlob(shareImage);
      const suffix = shareFormat === 'sticker' ? 'sticker' : 'receta';
      const filename = `${selectedRecipe.batch_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${suffix}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      // Fallback 1: Web Share API with File
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          console.log("[BeanTag] Attempting Web Share with file...");
          await navigator.share({
            files: [file],
            title: `Receta de ${selectedRecipe.batch_name}`,
            text: `Calibración de café: ${selectedRecipe.method}`
          });
          setShareStatus('Compartido con éxito');
          return;
        } catch (shareErr) {
          if (shareErr.name === 'AbortError') {
            setShareStatus('Compartido cancelado por el usuario.');
            return;
          }
          console.warn("[BeanTag] Web Share con archivos falló:", shareErr);
        }
      }

      // Fallback 2: Web Share API con solo texto
      if (navigator.share) {
        try {
          console.log("[BeanTag] Attempting Web Share with text/link...");
          await navigator.share({
            title: `Receta de ${selectedRecipe.batch_name}`,
            text: `☕ Bitácora de Café: ${selectedRecipe.batch_name} - Método: ${selectedRecipe.method}\nMolienda: ${selectedRecipe.grind || 'N/A'}\nRatio: ${selectedRecipe.ratio || 'N/A'}`
          });
          setShareStatus('Compartido enlace/texto con éxito');
          return;
        } catch (shareTextErr) {
          if (shareTextErr.name === 'AbortError') {
            setShareStatus('Compartido cancelado por el usuario.');
            return;
          }
          console.warn("[BeanTag] Web Share de texto falló:", shareTextErr);
        }
      }

      // Fallback 3: Copiar imagen al portapapeles (directo o con Promise)
      if (navigator.clipboard && window.ClipboardItem) {
        try {
          console.log("[BeanTag] Attempting Clipboard copy (direct blob)...");
          await navigator.clipboard.write([
            new window.ClipboardItem({
              [blob.type]: blob
            })
          ]);
          setShareStatus('¡Imagen copiada al portapapeles! Puedes pegarla directamente.');
          return;
        } catch (clipImgErr) {
          console.warn("[BeanTag] Copiar imagen al portapapeles (directo) falló, intentando con Promise...", clipImgErr);
          try {
            console.log("[BeanTag] Attempting Clipboard copy (promise wrapped)...");
            await navigator.clipboard.write([
              new window.ClipboardItem({
                [blob.type]: Promise.resolve(blob)
              })
            ]);
            setShareStatus('¡Imagen copiada al portapapeles! Puedes pegarla directamente.');
            return;
          } catch (clipImgErrPromise) {
            console.warn("[BeanTag] Copiar imagen al portapapeles (con Promise) falló:", clipImgErrPromise);
          }
        }
      }

      // Fallback 4: Copiar texto al portapapeles
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          console.log("[BeanTag] Attempting Clipboard text copy...");
          const recipeText = `☕ RECETA DE CAFÉ (BeanTag)\n` +
            `Café: ${selectedRecipe.batch_name}\n` +
            `Método: ${selectedRecipe.method}\n` +
            `Molienda: ${selectedRecipe.grind || 'N/A'}\n` +
            `Ratio: ${selectedRecipe.ratio || 'N/A'}\n` +
            `Tiempo: ${selectedRecipe.brew_time || 'N/A'}\n` +
            `Notas: ${selectedRecipe.notes || ''}`;
          await navigator.clipboard.writeText(recipeText);
          setShareStatus('¡Datos de la receta copiados como texto!');
          return;
        } catch (clipTextErr) {
          console.warn("[BeanTag] Copiar texto al portapapeles falló:", clipTextErr);
        }
      }

      // Fallback 5: Descarga directa (si no es iOS standalone)
      console.log("[BeanTag] Attempting direct anchor download...");
      const link = document.createElement('a');
      link.download = filename;
      link.href = shareImage;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (isIOS && isStandalone) {
        setShareStatus('Safari PWA: Mantén presionada la imagen para guardarla.');
      } else {
        setShareStatus('Descarga iniciada.');
      }
    } catch (e) {
      console.error("[BeanTag] All share and download attempts failed", e);
      setShareStatus('Error al compartir. Mantén presionada la imagen para guardarla.');
    }
  };

  const handleDeleteRecipe = async (recipeId) => {
    if (await confirmDialog('¿Estás seguro de que deseas eliminar esta preparación de la bitácora?', { okText: 'Eliminar' })) {
      const token = localStorage.getItem('beantag-token');
      const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
      fetch(apiUrl(`api/recipes/${recipeId}`), { method: 'DELETE', headers })
        .then(async res => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Error al eliminar receta');
          return data;
        })
        .then(data => {
          if (data.success) {
            setSelectedRecipe(null);
            fetch(apiUrl('api/recipes'), { headers })
              .then(res => res.json())
              .then(d => setHistory(Array.isArray(d) ? d : []));
          }
        })
        .catch(err => {
          if (showToast) showToast(err.message, { type: 'error' });
          else alertDialog(err.message);
        });
    }
  };

  const handleOpenEdit = (recipe) => {
    if (!recipe) return;
    setEditingRecipe(recipe);
    setEditForm({
      method: recipe.method || '',
      grind: recipe.grind || '',
      ratio: recipe.ratio || '',
      brew_time: recipe.brew_time || '',
      temperature: recipe.temperature || '',
      sensory_balance: recipe.sensory_balance || '',
      sensory_body: recipe.sensory_body || '',
      sensory_extraction: recipe.sensory_extraction || '',
      notes: recipe.notes || '',
      rating: recipe.rating || 0,
      dose_in_g: recipe.dose_in_g !== undefined && recipe.dose_in_g !== null ? recipe.dose_in_g : '',
      dose_out_g: recipe.dose_out_g !== undefined && recipe.dose_out_g !== null ? recipe.dose_out_g : '',
      espresso_pressure: recipe.espresso_pressure ?? null,
      espresso_preinfusion: recipe.espresso_preinfusion ?? null
    });
  };

  const handleSaveEdit = async (e) => {
    if (e) e.preventDefault();
    if (!editingRecipe) return;
    setSavingEdit(true);

    try {
      const token = localStorage.getItem('beantag-token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(apiUrl(`api/recipes/${editingRecipe.id}`), {
        method: 'PUT',
        headers,
        body: JSON.stringify(editForm)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al actualizar receta');

      // Updates history state immutably
      setHistory(prev => (Array.isArray(prev) ? prev.map(r => r.id === editingRecipe.id ? data.recipe : r) : [data.recipe]));
      // Updates selectedRecipe so the open detail view reflects the changes immediately
      setSelectedRecipe(data.recipe);
      // Closes modal
      setEditingRecipe(null);
      if (showToast) showToast('Bitácora actualizada con éxito');
    } catch (err) {
      if (showToast) {
        showToast(err.message, { type: 'error' });
      } else {
        alertDialog(err.message);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const safeHistory = Array.isArray(history) ? history : [];

  const filteredHistory = safeHistory.filter(recipe => {
    const method = (recipe.method || '').toLowerCase();
    if (methodFilter && methodFilter !== 'Todos') {
      const mf = methodFilter.toLowerCase();
      if (mf === 'pulsar mini') {
        if (!method.includes('pulsar')) return false;
      } else if (mf === 'aeropress go') {
        if (!method.includes('aeropress go')) return false;
      } else if (mf === 'aeropress') {
        if (!method.includes('aeropress') || method.includes('go')) return false;
      } else if (!method.includes(mf)) {
        return false;
      }
    }
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const batchName = (recipe.batch_name || '').toLowerCase();
      const roaster = (recipe.batch_roaster || recipe.roaster || '').toLowerCase();
      const origin = (recipe.batch_origin || recipe.origin || '').toLowerCase();
      const notes = (recipe.notes || '').toLowerCase();
      return batchName.includes(term) || roaster.includes(term) || origin.includes(term) || notes.includes(term) || method.includes(term);
    }
    return true;
  });

  // R3: Skeleton loading state
  if (history === null) return (
    <div>
      <h2 className="bt-page-title" style={{ marginBottom: '14px' }}>
        Bitácoras
      </h2>
      {[1, 2, 3].map(i => (
        <div key={i} className="candy-card skeleton-card" style={{ cursor: 'default', height: '90px' }}>
          <div className="skeleton-line" style={{ width: '50%', height: '14px' }} />
          <div className="skeleton-line" style={{ width: '80%', height: '10px', marginTop: '10px' }} />
          <div className="skeleton-line" style={{ width: '30%', height: '10px', marginTop: '6px' }} />
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 className="bt-page-title" style={{ margin: 0 }}>
          Bitácoras
        </h2>
        {safeHistory.length > 0 && (
          <span style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--color-text-muted)' }}>
            {filteredHistory.length} {filteredHistory.length === 1 ? 'receta' : 'recetas'}
          </span>
        )}
      </div>

      {safeHistory.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <div style={{ position: 'relative', marginBottom: '10px' }}>
            <div style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }}>
              <Search size={16} strokeWidth={2.2} />
            </div>
            <input aria-label="Buscar por nombre, tostador, método u origen..."
              type="text"
              placeholder="Buscar café, tostador u origen..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="candy-input"
              style={{ width: '100%', padding: searchTerm ? '11px 40px 11px 40px' : '11px 14px 11px 40px', fontSize: '14px', boxSizing: 'border-box', borderRadius: 'var(--r-pill)' }}
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: '4px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'var(--fill)',
                  color: 'var(--ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Independent Quick Method Filters (Full-Pill 2028) */}
          <div style={{ 
            display: 'flex', 
            gap: '6px', 
            overflowX: 'auto', 
            overscrollBehaviorX: 'contain',
            WebkitOverflowScrolling: 'touch',
            width: '100%',
            boxSizing: 'border-box',
            paddingBottom: '4px' 
          }} className="hide-scrollbar">
            {['Todos', 'V60', 'Espresso', 'AeroPress', 'AeroPress Go', 'Pulsar Mini', 'Prensa'].map((m) => {
              const isSelected = methodFilter === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setMethodFilter(m)}
                  style={{
                    minHeight: '34px',
                    padding: '0 13px',
                    borderRadius: 'var(--r-pill)',
                    border: isSelected ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                    background: isSelected ? 'var(--accent-bg)' : 'var(--surface)',
                    color: isSelected ? 'var(--accent-text)' : 'var(--ink-2)',
                    fontSize: '12px',
                    fontWeight: isSelected ? '700' : '500',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {safeHistory.length === 0 ? (
        /* R8: Empty state CTA with guidance */
        <div className="candy-card static" style={{ textAlign: 'center', padding: '30px' }}>
          <div style={{ marginBottom: '12px', color: 'var(--ink-muted)', display: 'flex', justifyContent: 'center' }}><Coffee size={32} strokeWidth={1.75} aria-hidden="true" /></div>
          <p style={{ fontWeight: 'bold', margin: '0 0 6px 0' }}>
            {!currentUser
              ? 'Inicia sesión para ver tu bitácora.'
              : (fetchError ? 'No se pudo cargar tu bitácora.' : 'Aún no has registrado ninguna receta.')}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 16px 0' }}>
            {!currentUser
              ? 'Tus preparaciones y notas sensoriales se guardan vinculadas a tu cuenta.'
              : (fetchError ? 'Verifica tu conexión e inténtalo de nuevo.' : 'Selecciona un café de tu inventario y registra tu primera preparación.')}
          </p>
          <button
            className="btn-candy primary"
            style={{ margin: '0 auto' }}
            onClick={!currentUser && onRequireAuth ? onRequireAuth : (fetchError ? () => { setHistory(null); setReloadKey(k => k + 1); } : onNavigateToInventory)}
          >
            {!currentUser ? 'Iniciar Sesión' : (fetchError ? 'Reintentar' : 'Ir al inventario')}
          </button>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="candy-card static soft-fade-in" style={{ textAlign: 'center', padding: '30px' }}>
          <p style={{ fontWeight: 'bold', margin: '0 0 6px 0' }}>No hay resultados</p>
          <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 14px 0' }}>
            Prueba quitando alguno de los filtros activos.
          </p>
          <button
            type="button"
            className="barista-btn-secondary"
            style={{ margin: '0 auto', minHeight: '38px', fontSize: '12.5px' }}
            onClick={() => { setSearchTerm(''); setMethodFilter('Todos'); }}
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        filteredHistory.map(item => {
          const microns = parseGrindToMicrons(item.grind);
          return (
            <div 
              key={item.id} 
              className="candy-card soft-fade-in" 
              onClick={() => setSelectedRecipe(item)}
            >
              <div className="card-header-flex">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--fill)' }}>
                      {getMethodLucideIcon(item.method, 16)}
                    </div>
                    <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '14px', margin: 0 }}>{item.method}</h3>
                  </div>
                  <span 
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectBatch) onSelectBatch(item.batch_id);
                    }}
                    style={{ 
                      fontSize: '12px', 
                      fontWeight: 700, 
                      color: 'var(--color-crimson)',
                      cursor: 'pointer',
                      textDecoration: 'underline'
                    }}
                  >
                    {item.batch_name}
                  </span>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {new Date(item.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <div style={{ fontSize: '12px', marginTop: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '6px' }}>
                <p style={{ margin: '2px 0' }}>
                  <strong>Molienda:</strong> {item.grind || 'N/A'} {microns ? `(~${microns} µm)` : ''} | <strong>Ratio:</strong> {item.ratio || 'N/A'}
                </p>
                
                {/* Sensory properties tag row (Balance, Body, Extraction) */}
                {(item.sensory_balance || item.sensory_body || item.sensory_extraction) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', margin: '6px 0' }}>
                    {item.sensory_balance && (
                      <span style={{ fontSize: '12px', fontWeight: 'bold', background: 'var(--barista-accent-mint-bg)', color: 'var(--barista-accent-mint-text)', padding: '3px 9px', borderRadius: 'var(--r-pill)' }}>
                        {item.sensory_balance}
                      </span>
                    )}
                    {item.sensory_body && (
                      <span style={{ fontSize: '12px', fontWeight: 'bold', background: 'var(--barista-accent-honey-bg)', color: 'var(--barista-accent-honey-text)', padding: '3px 9px', borderRadius: 'var(--r-pill)' }}>
                        {item.sensory_body}
                      </span>
                    )}
                    {item.sensory_extraction && (
                      <span style={{
                        fontSize: '12px', fontWeight: 'bold',
                        background: item.sensory_extraction === 'En Punto' ? 'var(--barista-accent-mint-bg)' : 'var(--barista-accent-danger-bg)',
                        color: item.sensory_extraction === 'En Punto' ? 'var(--barista-accent-mint-text)' : 'var(--barista-accent-danger-text)',
                        padding: '3px 9px', borderRadius: 'var(--r-pill)'
                      }}>
                        {item.sensory_extraction === 'Sub' ? 'Sub-ext' : item.sensory_extraction === 'Sobre' ? 'Sobre-ext' : 'En Punto'}
                      </span>
                    )}
                  </div>
                )}

                {item.notes && <p style={{ margin: '4px 0 2px 0', fontStyle: 'italic', color: 'var(--color-text)' }}><strong>Notas:</strong> {item.notes}</p>}
                <RenderScaChips notesStr={item.batch_roaster_notes || item.notes} />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
                  <button
                    type="button"
                    onClick={(e) => handleRepeatExtraction(item, e)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      minHeight: '34px',
                      padding: '0 12px',
                      borderRadius: 'var(--r-pill)',
                      border: '1px solid var(--line)',
                      background: 'var(--fill)',
                      color: 'var(--ink)',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <Play size={12} fill="currentColor" aria-hidden="true" />
                    <span>Repetir</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}

      {repeatBrew && (
        <Suspense fallback={null}>
          <BrewGuideModal
            isOpen={Boolean(repeatBrew)}
            onClose={() => setRepeatBrew(null)}
            recipe={repeatBrew.recipe}
            batch={repeatBrew.batch}
            onSaveTunedRecipe={currentUser ? handleSaveRepeatedBrew : null}
          />
        </Suspense>
      )}

      {/* Modal / Vista de Detalle de Receta */}
      {selectedRecipe && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de extracción"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setSelectedRecipe(null); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(26, 5, 5, 0.4)', // backdrop overlay
            zIndex: 'var(--z-modal)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px',
            boxSizing: 'border-box'
          }}
          onClick={() => setSelectedRecipe(null)}
        >
          <div className="candy-card static" style={{
            maxWidth: '380px', width: '100%',
            margin: 'auto',
            padding: '20px', boxSizing: 'border-box',
            boxShadow: 'var(--shadow-2)',
            border: '1px solid var(--line)',
            animation: 'soft-pop 250ms var(--transition-spring)'
          }} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: 'var(--r-pill)', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--fill)' }}>
                    {getMethodLucideIcon(selectedRecipe.method, 18)}
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '15px', margin: 0 }}>
                    {selectedRecipe.method}
                  </h3>
                </div>
                <span 
                  onClick={() => {
                    setSelectedRecipe(null);
                    if (onSelectBatch) onSelectBatch(selectedRecipe.batch_id);
                  }}
                  style={{ 
                    fontSize: '12px', 
                    fontWeight: '700', 
                    color: 'var(--color-crimson)',
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  {selectedRecipe.batch_name}
                </span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--color-text-muted)', background: 'var(--fill)', padding: '3px 10px', borderRadius: 'var(--r-pill)' }}>
                {new Date(selectedRecipe.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>

            {/* Ficha técnica de la preparación */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '12px 0', margin: '14px 0', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 'bold' }}>Molienda:</span>
                <strong>{selectedRecipe.grind || 'N/A'} {parseGrindToMicrons(selectedRecipe.grind) ? `(~${parseGrindToMicrons(selectedRecipe.grind)} µm)` : ''}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 'bold' }}>Ratio:</span>
                <strong>{selectedRecipe.ratio || 'N/A'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 'bold' }}>Tiempo de Extracción:</span>
                <strong>{selectedRecipe.brew_time || 'N/A'}</strong>
              </div>
              {selectedRecipe.temperature && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-text-muted)', fontWeight: 'bold' }}>Temperatura:</span>
                  <strong>{selectedRecipe.temperature}</strong>
                </div>
              )}
            </div>

            {/* Evaluación sensorial */}
            {(selectedRecipe.sensory_balance || selectedRecipe.sensory_body || selectedRecipe.sensory_extraction) && (
              <div style={{ marginBottom: '14px' }}>
                <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '12px', margin: '0 0 8px 0', color: 'var(--color-crimson)' }}>
                  Evaluación sensorial
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {selectedRecipe.sensory_balance && (
                    <span style={{ fontSize: '12px', fontWeight: 'bold', background: 'var(--barista-accent-mint-bg)', color: 'var(--barista-accent-mint-text)', padding: '4px 10px', borderRadius: 'var(--r-pill)' }}>
                      {selectedRecipe.sensory_balance}
                    </span>
                  )}
                  {selectedRecipe.sensory_body && (
                    <span style={{ fontSize: '12px', fontWeight: 'bold', background: 'var(--barista-accent-honey-bg)', color: 'var(--barista-accent-honey-text)', padding: '4px 10px', borderRadius: 'var(--r-pill)' }}>
                      {selectedRecipe.sensory_body}
                    </span>
                  )}
                  {selectedRecipe.sensory_extraction && (
                    <span style={{
                      fontSize: '12px', fontWeight: 'bold',
                      background: selectedRecipe.sensory_extraction === 'En Punto' ? 'var(--barista-accent-mint-bg)' : 'var(--barista-accent-danger-bg)',
                      color: selectedRecipe.sensory_extraction === 'En Punto' ? 'var(--barista-accent-mint-text)' : 'var(--barista-accent-danger-text)',
                      padding: '4px 10px', borderRadius: 'var(--r-pill)'
                    }}>
                      {selectedRecipe.sensory_extraction === 'Sub' ? 'Sub-ext' : selectedRecipe.sensory_extraction === 'Sobre' ? 'Sobre-ext' : 'En Punto'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Notas y Puntuación */}
            {(() => {
              let displayNotes = '';
              if (selectedRecipe.batch_roaster_notes) {
                const notesStr = String(selectedRecipe.batch_roaster_notes);
                if (notesStr.includes(' | ')) {
                  displayNotes = stripEmojis(notesStr.split(' | ')[1].trim());
                } else if (!notesStr.includes('[Notas: ')) {
                  displayNotes = stripEmojis(notesStr.trim());
                }
              }
              if (!displayNotes && selectedRecipe.notes) {
                displayNotes = selectedRecipe.notes;
              }
              
              if (!displayNotes) return null;

              return (
                <div style={{ marginBottom: '14px' }}>
                  <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '12px', margin: '0 0 4px 0', color: 'var(--color-crimson)' }}>
                    Notas de cata
                  </h4>
                  <p style={{ margin: 0, fontStyle: 'italic', fontSize: '12px', lineHeight: '1.4' }}>
                    "{displayNotes}"
                  </p>
                </div>
              );
            })()}

            {/* Opciones de Compartir */}
            <div style={{ 
              marginTop: '16px', 
              padding: '12px', 
              borderRadius: 'var(--r-tile)', 
              backgroundColor: 'var(--fill)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              {/* Opciones del Ticket POS */}
              <div style={{ marginTop: '12px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--color-text-muted)', marginBottom: '6px', display: 'block' }}>
                  Texto del ticket:
                </span>
                <div className="canvas-tab-selector">
                  <button
                    type="button"
                    className={`canvas-tab-btn ${shareIncludeRecipe ? 'active' : ''}`}
                    onClick={() => setShareIncludeRecipe(true)}
                  >
                    Con receta
                  </button>
                  <button
                    type="button"
                    className={`canvas-tab-btn ${!shareIncludeRecipe ? 'active' : ''}`}
                    onClick={() => setShareIncludeRecipe(false)}
                  >
                    Solo el café
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '18px', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', flex: 1 }}>
                <button type="button" className="btn-candy" style={{ padding: '8px 10px', margin: 0, fontSize: '12px', color: 'var(--color-crimson)', borderColor: 'var(--color-crimson)', display: 'flex', alignItems: 'center', gap: '4px' }} onClick={() => handleDeleteRecipe(selectedRecipe.id)}>
                  <Trash2 size={12} strokeWidth={2.5} />
                  Eliminar
                </button>
                <button 
                  type="button" 
                  className="btn-candy" 
                  style={{ padding: '8px 10px', margin: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }} 
                  onClick={() => handleOpenEdit(selectedRecipe)}
                >
                  <Edit3 size={12} strokeWidth={2.5} />
                  Editar
                </button>
                <button type="button" className="btn-candy" style={{ padding: '8px 10px', margin: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }} onClick={() => exportRecipeAsImage(selectedRecipe, shareTemplate, shareIncludeRecipe)}>
                  <ImageIcon size={12} strokeWidth={2.5} />
                  Exportar ticket
                </button>
                <button type="button" className="btn-candy primary" style={{ padding: '8px 10px', margin: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }} onClick={() => setSelectedRecipe(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal / Vista de Edición de Receta */}
      {editingRecipe && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar bitácora"
          tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'Escape') setEditingRecipe(null); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(26, 5, 5, 0.55)',
            zIndex: 'var(--z-modal)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px',
            boxSizing: 'border-box'
          }}
          onClick={() => setEditingRecipe(null)}
        >
          <div className="candy-card static" style={{
            maxWidth: '420px', width: '100%', maxHeight: '90vh', overflowY: 'auto',
            margin: 'auto',
            padding: '20px', boxSizing: 'border-box',
            boxShadow: 'var(--shadow-2)',
            border: '1px solid var(--line)',
            animation: 'soft-pop 250ms var(--transition-spring)'
          }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '15px', margin: 0 }}>
                Editar bitácora
              </h3>
              <button aria-label="Cerrar" type="button" onClick={() => setEditingRecipe(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, minWidth: '44px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="bt-brewhistory-1" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Método</label>
                <input id="bt-brewhistory-1" aria-label="Método"
                  type="text"
                  list="edit-method-list"
                  className="candy-input"
                  value={editForm.method}
                  onChange={(e) => setEditForm({ ...editForm, method: e.target.value })}
                  required
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
                <datalist id="edit-method-list">
                  <option value="V60 (Filtrado)" />
                  <option value="Espresso" />
                  <option value="AeroPress" />
                  <option value="AeroPress Go" />
                  <option value="NextLevel Pulsar Mini" />
                  <option value="Prensa Francesa" />
                </datalist>
                <div style={{ display: 'flex', gap: '4px', marginTop: '6px', flexWrap: 'wrap' }}>
                  {['V60 (Filtrado)', 'Espresso', 'AeroPress', 'AeroPress Go', 'NextLevel Pulsar Mini', 'Prensa Francesa'].map(m => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={editForm.method === m}
                      onClick={() => setEditForm({ ...editForm, method: m })}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 'var(--r-control)',
                        border: editForm.method === m ? '1.5px solid var(--color-crimson)' : '1px solid var(--border-color)',
                        background: editForm.method === m ? 'var(--bg-header)' : 'var(--bg-card)',
                        color: 'var(--color-text)',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      {m === 'NextLevel Pulsar Mini' ? 'Pulsar Mini' : m}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label htmlFor="bt-brewhistory-2" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Molienda</label>
                  <input id="bt-brewhistory-2" aria-label="Molienda"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: J-Max 2.4.0"
                    value={editForm.grind}
                    onChange={(e) => setEditForm({ ...editForm, grind: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label htmlFor="bt-brewhistory-3" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Ratio</label>
                  <input id="bt-brewhistory-3" aria-label="Ratio"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: 1:16"
                    value={editForm.ratio}
                    onChange={(e) => setEditForm({ ...editForm, ratio: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label htmlFor="bt-brewhistory-4" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Tiempo</label>
                  <input id="bt-brewhistory-4" aria-label="Tiempo"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: 2:45"
                    value={editForm.brew_time}
                    onChange={(e) => setEditForm({ ...editForm, brew_time: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label htmlFor="bt-brewhistory-5" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Temperatura</label>
                  <input id="bt-brewhistory-5" aria-label="Temperatura"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: 93°C"
                    value={editForm.temperature}
                    onChange={(e) => setEditForm({ ...editForm, temperature: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label htmlFor="bt-brewhistory-6" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Café (g)</label>
                  <input id="bt-brewhistory-6" aria-label="Dosis In (g)"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: 15.0"
                    value={editForm.dose_in_g}
                    onChange={(e) => setEditForm({ ...editForm, dose_in_g: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label htmlFor="bt-brewhistory-7" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Bebida (g)</label>
                  <input id="bt-brewhistory-7" aria-label="Dosis Out (g)"
                    type="text"
                    className="candy-input"
                    placeholder="Ej: 240.0"
                    value={editForm.dose_out_g}
                    onChange={(e) => setEditForm({ ...editForm, dose_out_g: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Sensory Evaluation Selection */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Extracción</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {['Sub', 'En Punto', 'Sobre'].map(ext => (
                    <button
                      key={ext}
                      type="button"
                      onClick={() => setEditForm({ ...editForm, sensory_extraction: editForm.sensory_extraction === ext ? '' : ext })}
                      style={{
                        flex: 1, padding: '6px', fontSize: '12px', fontWeight: 'bold', borderRadius: 'var(--r-control)',
                        border: editForm.sensory_extraction === ext ? '2px solid var(--color-crimson)' : '1px solid var(--border-color)',
                        background: editForm.sensory_extraction === ext ? 'var(--bg-header)' : 'var(--bg-card)',
                        color: 'var(--color-text)',
                        cursor: 'pointer'
                      }}
                    >
                      {ext === 'Sub' ? 'Sub-ext' : ext === 'Sobre' ? 'Sobre-ext' : 'En Punto'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="bt-brewhistory-8" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Balance</label>
                <input id="bt-brewhistory-8" aria-label="Balance Sensorial"
                  type="text"
                  className="candy-input"
                  placeholder="Ej: Acidez brillante, Equilibrado, Dulzor predominante"
                  value={editForm.sensory_balance}
                  onChange={(e) => setEditForm({ ...editForm, sensory_balance: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label htmlFor="bt-brewhistory-9" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Cuerpo</label>
                <input id="bt-brewhistory-9" aria-label="Cuerpo"
                  type="text"
                  className="candy-input"
                  placeholder="Ej: Sedoso, Jugoso, Ligero, Cremoso"
                  value={editForm.sensory_body}
                  onChange={(e) => setEditForm({ ...editForm, sensory_body: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label htmlFor="bt-brewhistory-10" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Notas de cata</label>
                <textarea id="bt-brewhistory-10" aria-label="Notas de Cata / Observaciones"
                  className="candy-input"
                  rows="3"
                  placeholder="Observaciones de la extracción y notas de sabor..."
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn-candy"
                  style={{ flex: 1, padding: '10px' }}
                  onClick={() => setEditingRecipe(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-candy primary"
                  style={{ flex: 1, padding: '10px' }}
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Vista Previa de Compartir Sticker */}
      <StickerShareModal
        shareImage={shareImage}
        title={selectedRecipe?.batch_name ? `Sticker · ${selectedRecipe.batch_name}` : 'Sticker'}
        shareTemplate={shareTemplate || DEFAULT_CARD_STYLE}
        onChangeTemplate={(id) => {
          setShareTemplate(id);
          exportRecipeAsImage(selectedRecipe, id, shareIncludeRecipe, 'sticker', stickerTransparent, stickerOrientation);
        }}
        stickerOrientation={stickerOrientation}
        onChangeOrientation={(o) => {
          setStickerOrientation(o);
          exportRecipeAsImage(selectedRecipe, shareTemplate, shareIncludeRecipe, 'sticker', stickerTransparent, o);
        }}
        includeRecipe={shareIncludeRecipe}
        onChangeIncludeRecipe={(inc) => {
          setShareIncludeRecipe(inc);
          exportRecipeAsImage(selectedRecipe, shareTemplate, inc, 'sticker', stickerTransparent, stickerOrientation);
        }}
        stickerTransparent={stickerTransparent}
        onChangeTransparent={(transp) => {
          setStickerTransparent(transp);
          exportRecipeAsImage(selectedRecipe, shareTemplate, shareIncludeRecipe, 'sticker', transp, stickerOrientation);
        }}
        shareStatus={shareStatus}
        setShareStatus={setShareStatus}
        onClose={() => { setShareImage(null); setShareStatus(''); }}
        onShareNative={handleNativeShare}
      />
    </div>
  );
}
