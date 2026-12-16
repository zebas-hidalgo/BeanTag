import React, { useState, useRef, useMemo, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera, Sparkles, Play, Share2, Loader2,
  Coffee, CheckCircle2, AlertTriangle, Lock, Zap, Unlock, Droplet,
  BookmarkPlus, Check, Snowflake, RotateCcw, Trophy, X, SlidersHorizontal, ChevronRight
} from 'lucide-react';
import { apiUrl, apiFetchJson } from '../utils/api';
import { buildRecipeCacheKey, getCachedRecipe, setCachedRecipe } from '../utils/aiRecipeCache';
import AiBrewLoader from './AiBrewLoader';
import { compressImageForOcr } from '../utils/imageCompressor';
import { GRINDERS, EVERYDAY_GRIND_MODES, getGrinderConfig } from '../utils/grinders';
import {
  getUserBrewProfile,
  gramsToSpoonsLabel,
  waterToCupsLabel,
  tempToEverydayCue
} from '../utils/userProfile';
import { getStoredWaterProfile } from '../utils/waterProfiles';
import { FAMOUS_RECIPES } from '../utils/famousRecipes';
import { MethodIcon } from './icons/CoffeeIcons';
import StickerShareModal from './StickerShareModal';
import {
  DEFAULT_CARD_STYLE,
  normalizeCardStyle,
  generateCoffeeStickerImage
} from '../utils/cardGenerator';
import { copyToClipboard, shareImageNative, STICKER_HINTS } from '../utils/clipboard';

const BrewGuideModal = lazy(() => import('./BrewGuideModal'));

const QUICK_BREW_DRAFT_KEY = 'beantag-quickbrew-draft';
function readQuickBrewDraft() {
  try {
    const raw = sessionStorage.getItem(QUICK_BREW_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function mapGrinderIdToFamousKey(grinderId) {
  const id = String(grinderId || 'jmax').toLowerCase();
  if (id.includes('femobook')) return 'femobook';
  if (id.includes('kingrinder') || id.includes('k6')) return 'kingrinder';
  if (id.includes('k_ultra') || id.includes('k-ultra')) return 'k_ultra';
  if (id.includes('ode')) return 'ode_gen2';
  if (id.includes('comandante')) return 'comandante';
  if (id.includes('timemore')) return 'timemore';
  if (id.includes('baratza')) return 'baratza';
  return 'jmax';
}

const METHODS = [
  {
    id: 'Cafetera de Goteo',
    label: 'Goteo',
    baseRatio: 16.5,
    chamberMax: 1200,
    popular: true,
    prep: 'Coloca un filtro de papel en la canasta, agrega el café y llena el depósito con agua.'
  },
  {
    id: 'Moka Italiana',
    label: 'Moka',
    baseRatio: 9,
    chamberMax: 300,
    popular: true,
    prep: 'Llena la base con agua caliente justo debajo de la válvula, llena el embudo al ras sin presionar y ponla a fuego bajo.'
  },
  {
    id: 'Prensa Francesa',
    label: 'Prensa',
    baseRatio: 15.5,
    chamberMax: 1000,
    popular: true,
    prep: 'Precalienta la jarra con un poco de agua caliente y agrega el café en el fondo.'
  },
  {
    id: 'V60 (Filtrado)',
    label: 'V60',
    baseRatio: 16.5,
    chamberMax: 800,
    popular: true,
    prep: 'Enjuagar filtro cónico con agua caliente, precalentar servidor y tarar en 0.0g.'
  },
  {
    id: 'AeroPress',
    label: 'AeroPress',
    baseRatio: 15.5,
    chamberMax: 250,
    popular: true,
    prep: 'Filtro enjuagado, paleta/cuchara para agitar y émbolo listo para sello de vacío.'
  },
  {
    id: 'Espresso',
    label: 'Espresso',
    baseRatio: 2,
    chamberMax: 72,
    popular: true,
    prep: 'Distribución uniforme (WDT), tamp nivelado, purgar grupo y precalentar taza.'
  },
  {
    id: 'Hario Switch',
    label: 'Switch',
    baseRatio: 16,
    chamberMax: 350,
    popular: false,
    prep: 'Enjuagar filtro con válvula abierta, cerrarla antes del vertido de inmersión y tarar.'
  },
  {
    id: 'Kalita Wave',
    label: 'Kalita',
    baseRatio: 16.5,
    chamberMax: 500,
    popular: false,
    prep: 'Enjuagar filtro ondulado suavemente manteniendo las crestas y nivelar la cama seca.'
  },
  {
    id: 'Origami',
    label: 'Origami',
    baseRatio: 16.5,
    chamberMax: 500,
    popular: false,
    prep: 'Asentar filtro cónico o wave en las 20 estrías y precalentar por completo.'
  },
  {
    id: 'NextLevel Pulsar Mini',
    label: 'Pulsar Mini',
    baseRatio: 16.5,
    chamberMax: 400,
    popular: false,
    prep: 'Enjuagar filtro, cerrar válvula al 100%, colocar café y tener el dispersor listo.'
  },
  {
    id: 'AeroPress Go',
    label: 'AeroPress Go',
    baseRatio: 15,
    chamberMax: 210,
    popular: false,
    prep: 'Posición estándar o invertida, filtro enjuagado en tapa compacta, paleta y émbolo listos.'
  },
  {
    id: 'Chemex',
    label: 'Chemex',
    baseRatio: 16.5,
    chamberMax: 1000,
    popular: false,
    prep: 'Enjuagar abundantemente el filtro grueso (3 capas hacia el pico) y descartar agua.'
  }
];

const CUP_ML = 200;

function formatMicronsClean(val) {
  if (!val) return '';
  const num = String(val).replace(/[^0-9.,-]/g, '').trim();
  return num ? `~${num} µm` : '';
}

export default function QuickBrewView({
  showToast,
  currentUser,
  expertMode = false,
  onOpenOnboarding,
  onRequireAuth,
  onRefreshBatches,
  onOpenBatch
}) {
  const cameraInputRef = useRef(null);
  const renderSeqRef = useRef(0);
  const resultRef = useRef(null);
  const initialDraft = useMemo(() => readQuickBrewDraft(), []);
  const initialProfile = useMemo(() => getUserBrewProfile(), []);

  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [bean, setBean] = useState(() => initialDraft?.bean || {
    name: '',
    roaster: '',
    origin: '',
    producer: '',
    variety: '',
    process: '',
    altitude: '',
    roast_level: 'Medio',
    roaster_notes: '',
    sca_score: ''
  });

  const [method, setMethod] = useState(() => initialDraft?.method || initialProfile.method || (expertMode ? 'V60 (Filtrado)' : 'Prensa Francesa'));
  const [showAllMethods, setShowAllMethods] = useState(false);
  const [showConfigSheet, setShowConfigSheet] = useState(false);
  const [isEditingSetup, setIsEditingSetup] = useState(false);
  const [grinderMode, setGrinderMode] = useState(() => {
    const raw = initialDraft?.grinderMode || initialProfile.grinderMode || 'specialty';
    return raw === 'preground' ? 'preground' : 'specialty';
  });
  const [grinder, setGrinder] = useState(() => initialDraft?.grinder || localStorage.getItem('default-grinder') || 'jmax');

  // Output mode: 'cups' (200ml each) vs 'manual' (free water + optional dose)
  const [outputMode, setOutputMode] = useState(() => initialDraft?.outputMode || 'cups');
  const [cups, setCups] = useState(() => initialDraft?.cups ?? 1);
  const [manualWaterMl, setManualWaterMl] = useState(() => initialDraft?.manualWaterMl ?? 250);
  const [doseOverride, setDoseOverride] = useState(() => initialDraft?.doseOverride ?? null);

  const activeMethodObj = useMemo(() => METHODS.find(m => m.id === method) || METHODS[0], [method]);
  const isEspresso = method === 'Espresso';
  const isMoka = method === 'Moka Italiana';
  const maxCups = isEspresso ? 2 : (isMoka ? 3 : 4);
  const safeCups = Math.min(cups, maxCups);

  const targetWaterMl = useMemo(() => {
    if (outputMode === 'manual') return Math.max(isEspresso ? 18 : 100, manualWaterMl);
    if (isEspresso) return safeCups * 18;
    if (isMoka) return safeCups * 120;
    return safeCups * CUP_ML;
  }, [outputMode, manualWaterMl, isEspresso, isMoka, safeCups]);

  const needsBypass = !isEspresso && targetWaterMl > activeMethodObj.chamberMax;
  const bypassWaterG = needsBypass ? Math.max(0, targetWaterMl - activeMethodObj.chamberMax) : 0;

  const computedDoseG = useMemo(() => {
    if (isEspresso) return Math.round((targetWaterMl / 2) * 2) / 2;
    if (isMoka) return Math.max(10, Math.round((targetWaterMl / 9.0) * 2) / 2);
    return Math.max(5, Math.round((targetWaterMl / 17.0) * 2) / 2);
  }, [isEspresso, isMoka, targetWaterMl]);
  const doseInG = doseOverride !== null ? doseOverride : computedDoseG;

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiRecipe, setAiRecipe] = useState(() => initialDraft?.aiRecipe || null);
  const [recipeSpecKey, setRecipeSpecKey] = useState(() => initialDraft?.recipeSpecKey || '');
  const [cupStyle, setCupStyle] = useState(() => initialDraft?.cupStyle || initialProfile.cupStyle || 'balanced'); // 'clarity' | 'balanced' | 'body'
  const [brewMode, setBrewMode] = useState(() => initialDraft?.brewMode || 'hot'); // 'hot' | 'iced'
  const [brewOpen, setBrewOpen] = useState(false);
  const aiAbortRef = useRef(null);

  useEffect(() => () => {
    if (aiAbortRef.current) aiAbortRef.current.abort();
  }, []);

  useEffect(() => {
    const syncDefaults = () => {
      const p = getUserBrewProfile();
      if (p.method) {
        setMethod(p.method);
        setDoseOverride(null);
        if (p.method === 'Moka Italiana') {
          setCups((c) => Math.min(3, c));
          setManualWaterMl(180);
        } else if (p.method === 'Espresso') {
          setCups((c) => Math.min(2, c));
          setManualWaterMl(36);
        }
      }
      if (p.grinderMode) setGrinderMode(p.grinderMode === 'preground' ? 'preground' : 'specialty');
      try {
        const savedG = localStorage.getItem('default-grinder');
        if (savedG) setGrinder(savedG);
      } catch (_) {}
      if (p.cupStyle) setCupStyle(p.cupStyle);
    };
    window.addEventListener('beantag-profile-changed', syncDefaults);
    return () => window.removeEventListener('beantag-profile-changed', syncDefaults);
  }, []);

  const currentSpecKey = `${method}|${grinderMode}|${grinder}|${targetWaterMl}|${doseOverride === null ? 'auto' : doseInG}|${cupStyle}|${isEspresso ? 'hot' : brewMode}`;
  const isRecipeStale = Boolean(aiRecipe && recipeSpecKey && recipeSpecKey !== currentSpecKey);

  // Save to inventory / Historial state
  const [savingBatch, setSavingBatch] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [savedBatchId, setSavedBatchId] = useState(null);
  const [savedToCava, setSavedToCava] = useState(false);
  const [savedRecipeId, setSavedRecipeId] = useState(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(QUICK_BREW_DRAFT_KEY, JSON.stringify({
        bean,
        method,
        grinderMode,
        grinder,
        outputMode,
        cups,
        manualWaterMl,
        doseOverride,
        cupStyle,
        brewMode,
        aiRecipe,
        recipeSpecKey
      }));
    } catch {
      // Ignore storage quota errors
    }
  }, [bean, method, grinderMode, grinder, outputMode, cups, manualWaterMl, doseOverride, cupStyle, brewMode, aiRecipe, recipeSpecKey]);

  const handleClearDraft = () => {
    try { sessionStorage.removeItem(QUICK_BREW_DRAFT_KEY); } catch {}
    setPreviewUrl('');
    setBean({
      name: '',
      roaster: '',
      origin: '',
      producer: '',
      variety: '',
      process: '',
      altitude: '',
      roast_level: 'Medio',
      roaster_notes: '',
      sca_score: ''
    });
    const p = getUserBrewProfile();
    setMethod(p.method || (expertMode ? 'V60 (Filtrado)' : 'Prensa Francesa'));
    setGrinderMode(p.grinderMode === 'preground' ? 'preground' : 'specialty');
    setOutputMode('cups');
    setCups(1);
    setManualWaterMl(250);
    setDoseOverride(null);
    setCupStyle(p.cupStyle || 'balanced');
    setBrewMode('hot');
    setAiRecipe(null);
    setRecipeSpecKey('');
    setIsEditingSetup(false);
    setSavedBatchId(null);
    setSavedToCava(false);
    setSavedRecipeId(null);
    showToast?.('Borrador reiniciado', { type: 'info' });
  };

  const postQuickRecipe = async ({ saveToCava = false, recipeOverride = null } = {}) => {
    if (!currentUser) {
      if (showToast) showToast('Inicia sesión para guardar en tu Historial o Mis cafés.', { type: 'info' });
      if (onRequireAuth) onRequireAuth();
      return null;
    }
    const token = localStorage.getItem('beantag-token');
    const cleanName = (bean.name || '').trim() || 'Café de Especialidad';
    const rec = recipeOverride || syntheticRecipe;
    const res = await fetch(apiUrl('api/quick-recipes'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        batch_id: savedBatchId && (!saveToCava || savedToCava) ? savedBatchId : null,
        save_to_cava: saveToCava,
        bean: { ...bean, name: cleanName },
        recipe: {
          method: rec?.method || method,
          ratio: rec?.ratio || `1:${activeMethodObj.baseRatio}`,
          grind: rec?.grind || aiRecipe?.active_grinder_dial?.dial || '',
          temperature: rec?.temperature || 93,
          brew_time: rec?.brew_time || '3:00 min',
          dose_in_g: rec?.dose_in_g || doseInG,
          dose_out_g: rec?.water_total_g || targetWaterMl,
          rating: rec?.rating || 5,
          sensory_extraction: rec?.sensory_extraction || null,
          notes: rec?.notes || (needsBypass ? `Receta rápida IA con bypass +${bypassWaterG} ml.` : 'Receta rápida calibrada con IA.')
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'No se pudo guardar.');
    if (data.batch_id) setSavedBatchId(data.batch_id);
    if (saveToCava) setSavedToCava(true);
    if (data.recipe_id) setSavedRecipeId(data.recipe_id);
    if (onRefreshBatches) onRefreshBatches();
    return data;
  };

  const handleSaveToBitacora = async () => {
    setSavingHistory(true);
    try {
      const data = await postQuickRecipe({ saveToCava: false });
      if (data && showToast) {
        showToast('Receta rápida guardada en tu Historial.', { type: 'success' });
      }
    } catch (err) {
      if (showToast) showToast(err.message || 'Error al guardar en el Historial.', { type: 'error' });
    } finally {
      setSavingHistory(false);
    }
  };

  const handleSaveToInventory = async () => {
    if (savedBatchId && savedToCava && onOpenBatch) {
      onOpenBatch(savedBatchId);
      return;
    }
    setSavingBatch(true);
    try {
      const data = await postQuickRecipe({ saveToCava: true });
      if (data && showToast) {
        const cleanName = (bean.name || '').trim() || 'Café de Especialidad';
        showToast(`"${cleanName}" y su receta IA guardados en Mis cafés e Historial.`, { type: 'success' });
      }
    } catch (err) {
      if (showToast) showToast(err.message || 'Error al guardar el café.', { type: 'error' });
    } finally {
      setSavingBatch(false);
    }
  };

  const applyGrindAndTemp = (newGrindText, newTemp) => {
    setAiRecipe((prev) => {
      if (!prev) return prev;
      const grinderName = prev.active_grinder_dial?.grinder_name || activeGrinderMeta.name;
      return {
        ...prev,
        temperature: newTemp ? `${newTemp}°C` : prev.temperature,
        grind: newGrindText || prev.grind,
        active_grinder_dial: prev.active_grinder_dial
          ? { ...prev.active_grinder_dial, dial: newGrindText || prev.active_grinder_dial.dial }
          : { grinder_name: grinderName, dial: newGrindText }
      };
    });
  };

  const handleSaveTunedFromGuide = async (tunedData) => {
    if (!tunedData) return;
    applyGrindAndTemp(tunedData.newGrindText || tunedData.grind, tunedData.newTemp || tunedData.temperature);
    if (currentUser) {
      try {
        const res = await postQuickRecipe({
          saveToCava: false,
          recipeOverride: {
            ...syntheticRecipe,
            ...tunedData,
            grind: tunedData.grind || syntheticRecipe?.grind,
            temperature: tunedData.temperature || syntheticRecipe?.temperature
          }
        });
        if (showToast) showToast('Extracción guardada en tu Historial y receta recalibrada.', { type: 'success' });
        return res;
      } catch (err) {
        if (showToast) showToast(err.message || 'Ajuste aplicado (no se pudo guardar en tu Historial).', { type: 'info' });
        return null;
      }
    }
    if (showToast) showToast('Ajuste del cronómetro aplicado a tu receta rápida.', { type: 'success' });
    return { success: true, guestLocal: true, deducted: false };
  };

  // Share card state
  const [shareImage, setShareImage] = useState(null);
  const [shareTemplate, setShareTemplate] = useState(() => {
    try {
      return normalizeCardStyle(localStorage.getItem('beantag-share-style'));
    } catch (e) {
      return DEFAULT_CARD_STYLE;
    }
  });
  const [shareIncludeRecipe, setShareIncludeRecipe] = useState(true);
  const [stickerOrientation, setStickerOrientation] = useState('vertical');
  const [stickerTransparent, setStickerTransparent] = useState(false);
  const [shareStatus, setShareStatus] = useState('');

  const handleSelectPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setScanning(true);
      const { base64Data, mimeType } = await compressImageForOcr(file, 1280, 0.85);
      setPreviewUrl(base64Data);
      setSavedBatchId(null);
      setSavedToCava(false);
      setSavedRecipeId(null);

      const groqKey = (localStorage.getItem('groq-key') || '').trim();
      const token = localStorage.getItem('beantag-token');
      const data = await apiFetchJson('api/ai/scan-bag', {
        method: 'POST',
        timeoutMs: 25000,
        retries: 0,
        headers: {
          'Content-Type': 'application/json',
          'x-ai-provider': 'groq',
          'x-ai-model': 'qwen/qwen3.8-27b',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(groqKey ? { 'x-groq-key': groqKey } : {})
        },
        body: { imageBase64: base64Data, mimeType: mimeType || 'image/jpeg' }
      });

      setBean({
        name: data.name || '',
        roaster: data.roaster || '',
        origin: data.origin || '',
        producer: data.producer || '',
        variety: data.variety || '',
        process: data.process || '',
        altitude: data.altitude || '',
        roast_level: data.roast_level || 'Medio',
        roaster_notes: Array.isArray(data.sca_flavor_tags) && data.sca_flavor_tags.length > 0
          ? `[Notas: ${data.sca_flavor_tags.join(', ')}] ${data.roaster_notes || ''}`.trim()
          : (data.roaster_notes || ''),
        sca_score: data.sca_score || ''
      });
      if (showToast) showToast('Tarjeta leída con IA.', { type: 'success', duration: 2500 });
    } catch (err) {
      if (showToast) showToast(err.message || 'Error al escanear la tarjeta.', { type: 'error', duration: 4000 });
    } finally {
      setScanning(false);
    }
  };

  const handleCancelGenerateRecipe = () => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    setAiLoading(false);
  };

  const handleGenerateRecipe = async (forceRefresh = false) => {
    const effectiveMode = isEspresso ? 'hot' : brewMode;
    const waterProfileId = getStoredWaterProfile();
    const cacheKey = buildRecipeCacheKey({
      beanName: bean.name || 'Café de Especialidad',
      origin: bean.origin || '',
      roast: bean.roast_level || 'Medio',
      process: bean.process || '',
      method,
      grinder: grinderMode === 'specialty' ? grinder : grinderMode,
      dose: doseOverride === null ? 0 : doseInG,
      water: targetWaterMl,
      cupStyle,
      brewMode: effectiveMode,
      waterProfile: waterProfileId
    });

    if (!forceRefresh) {
      const cached = getCachedRecipe(cacheKey);
      if (cached) {
        setAiError('');
        setAiRecipe(cached);
        setRecipeSpecKey(currentSpecKey);
        setIsEditingSetup(false);
        setSavedRecipeId(null);
        setTimeout(() => {
          if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 60);
        return;
      }
    }

    if (aiAbortRef.current) aiAbortRef.current.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    const groqKey = (localStorage.getItem('groq-key') || '').trim();
    const rawGroqModel = (localStorage.getItem('groq-model') || '').trim();
    const token = localStorage.getItem('beantag-token');
    setAiLoading(true);
    setAiError('');

    try {
      const data = await apiFetchJson('api/recommend-recipe', {
        method: 'POST',
        signal: controller.signal,
        timeoutMs: 16000,
        retries: 1,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(groqKey ? { 'x-groq-key': groqKey } : {}),
          ...(rawGroqModel ? { 'x-groq-model': rawGroqModel } : {})
        },
        body: {
          batch_name: bean.name || 'Café de Especialidad',
          origin: bean.origin || 'Origen Especialidad',
          producer: bean.producer,
          variety: bean.variety,
          process: bean.process,
          altitude: bean.altitude,
          roast_level: bean.roast_level || 'Medio',
          roaster_notes: bean.roaster_notes,
          sca_score: bean.sca_score || null,
          method,
          cups: outputMode === 'cups' ? safeCups : null,
          target_water_g: targetWaterMl,
          chamber_max_g: activeMethodObj.chamberMax,
          bypass_water_g: bypassWaterG || null,
          optimize_min_dose: doseOverride === null,
          dose_in_g: doseInG,
          cup_style: cupStyle,
          brew_mode: effectiveMode,
          water_profile_id: waterProfileId,
          grinder: grinderMode === 'specialty' ? grinder : grinderMode,
          grinder_mode: grinderMode,
          force_refresh: Boolean(forceRefresh)
        }
      });
      if (controller.signal.aborted) return;
      setCachedRecipe(cacheKey, data);
      setAiRecipe(data);
      setRecipeSpecKey(currentSpecKey);
      setIsEditingSetup(false);
      setSavedRecipeId(null);
      setTimeout(() => {
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 60);
    } catch (err) {
      if (err?.isAbort) return;
      const msg = err?.message || 'Error al generar la receta.';
      setAiError(msg);
      if (showToast) showToast(msg, { type: 'error', duration: 3500 });
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const handleApplyFamousRecipe = (famous) => {
    if (!famous) return;
    const targetDose = doseOverride !== null ? doseOverride : (famous.defaultDose || 15);
    const pours = typeof famous.calculatePours === 'function' ? famous.calculatePours(targetDose) : [];
    const waterTotal = pours.reduce((s, p) => s + (Number(p.water_g) || 0), 0) || Math.round(targetDose * (famous.ratioVal || 16));
    const gKey = mapGrinderIdToFamousKey(grinder);
    const dialText = famous.grinderSettings?.[gKey]?.text || famous.grinderSettings?.jmax?.text || famous.grind || '';
    const gMeta = getGrinderConfig(grinder) || GRINDERS[0];
    const builtRecipe = {
      method: famous.method,
      dose_in_g: targetDose,
      water_total_g: waterTotal,
      ratio: famous.ratio,
      temperature: `${famous.temperature}°C`,
      brew_time: famous.brewTime,
      grind: dialText,
      grind_microns: `${famous.grindMicrons} µm`,
      active_grinder_dial: {
        grinder_id: grinder,
        grinder_name: gMeta.name,
        dial: dialText,
        microns: `${famous.grindMicrons} µm`
      },
      pours,
      steps: famous.steps || [],
      notes: `${famous.author}: ${famous.description}`,
      _model: `Campeón · ${famous.name}`
    };

    setMethod(famous.method);
    setOutputMode('manual');
    setManualWaterMl(waterTotal);
    setDoseOverride(targetDose);
    setBrewMode('hot');
    setAiRecipe(builtRecipe);
    setRecipeSpecKey(`${famous.method}|${grinderMode === 'specialty' ? grinder : grinderMode}|${waterTotal}|${targetDose}|${cupStyle}|hot`);
    setIsEditingSetup(false);
    setShowConfigSheet(false);
    setSavedRecipeId(null);
    showToast?.(`Receta "${famous.name}" aplicada`, { type: 'success', duration: 2400 });
    setTimeout(() => {
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  };

  const sortedFamousRecipes = useMemo(() => {
    const mLower = method.toLowerCase();
    const matchesCurrent = (f) => {
      const fm = String(f.method || '').toLowerCase();
      if (fm === mLower) return true;
      if (mLower.includes('v60') && fm.includes('v60')) return true;
      if (mLower.includes('switch') && fm.includes('switch')) return true;
      if (mLower.includes('kalita') && fm.includes('kalita')) return true;
      if (mLower.includes('origami') && fm.includes('origami')) return true;
      if (mLower.includes('pulsar') && fm.includes('pulsar')) return true;
      if (mLower.includes('aeropress go') && fm.includes('aeropress go')) return true;
      if (mLower === 'aeropress' && fm === 'aeropress') return true;
      if (mLower.includes('prensa') && fm.includes('prensa')) return true;
      if (mLower.includes('espresso') && fm.includes('espresso')) return true;
      return false;
    };
    return [...FAMOUS_RECIPES].sort((a, b) => Number(matchesCurrent(b)) - Number(matchesCurrent(a)));
  }, [method]);

  const syntheticBatch = useMemo(() => ({
    id: 'quick-brew',
    name: bean.name || 'Preparación Rápida',
    roaster: bean.roaster || '',
    origin: bean.origin || '',
    variety: bean.variety || '',
    process: bean.process || '',
    altitude: bean.altitude || '',
    roast_level: bean.roast_level || 'Medio',
    roaster_notes: bean.roaster_notes || '',
    sca_score: bean.sca_score || null,
    dose_weight: `${doseInG}g`
  }), [bean, doseInG]);

  const syntheticRecipe = useMemo(() => {
    if (!aiRecipe) return null;
    const effectiveDose = (doseOverride === null && aiRecipe.dose_in_g) ? aiRecipe.dose_in_g : doseInG;
    return {
      method,
      dose_in_g: effectiveDose,
      water_total_g: aiRecipe.water_total_g || targetWaterMl,
      ratio: aiRecipe.ratio || `1:${activeMethodObj.baseRatio}`,
      temperature: parseFloat(String(aiRecipe.temperature || 93).replace(/[^0-9.]/g, '')) || 93,
      brew_time: aiRecipe.brew_time || '3:00 min',
      brew_mode: aiRecipe.brew_mode || (isEspresso ? 'hot' : brewMode),
      ice_g: aiRecipe.ice_g ?? null,
      hot_water_g: aiRecipe.hot_water_g ?? null,
      _source: aiRecipe._source || null,
      _model: aiRecipe._model || null,
      grinder_id: grinder,
      active_grinder_dial: aiRecipe.active_grinder_dial || null,
      grind: aiRecipe.active_grinder_dial?.dial || aiRecipe.grind || '',
      pours: aiRecipe.pours || [],
      notes: aiRecipe.notes || ''
    };
  }, [aiRecipe, doseOverride, method, doseInG, targetWaterMl, activeMethodObj.baseRatio, grinder, isEspresso, brewMode]);

  const renderExportCard = async (
    styleId = shareTemplate,
    transparent = stickerTransparent,
    orientation = stickerOrientation,
    incRecipe = shareIncludeRecipe
  ) => {
    if (!syntheticRecipe) return;
    const seq = ++renderSeqRef.current;
    setShareStatus('Generando tarjeta...');
    try {
      const mergedData = { ...syntheticBatch, ...syntheticRecipe, batch_name: syntheticBatch.name };
      const img = await generateCoffeeStickerImage(mergedData, {
        template: styleId,
        includeRecipe: incRecipe,
        transparent,
        orientation
      });
      if (seq !== renderSeqRef.current) return;
      setShareImage(img);
      setShareStatus('');
    } catch (err) {
      if (seq === renderSeqRef.current) {
        setShareStatus('No se pudo generar la tarjeta.');
      }
    }
  };

  const buildShareText = () => {
    if (!syntheticRecipe) return syntheticBatch.name;
    return `☕ ${syntheticBatch.name}${syntheticBatch.origin ? ` · ${syntheticBatch.origin}` : ''}\n${syntheticRecipe.method} | ${syntheticRecipe.dose_in_g}g → ${syntheticRecipe.water_total_g}g (${syntheticRecipe.ratio}) | ${syntheticRecipe.temperature}°C | ${syntheticRecipe.brew_time}\nMolienda: ${syntheticRecipe.grind}`;
  };

  const activeGrinderMeta = getGrinderConfig(grinder) || GRINDERS[0];
  const cleanMicrons = formatMicronsClean(aiRecipe?.grind_microns);

  const visibleMethods = useMemo(() => {
    if (expertMode || showAllMethods) return METHODS;
    return METHODS.filter((m) => m.popular || m.id === method);
  }, [expertMode, showAllMethods, method]);

  const showBeanMeta = Boolean(previewUrl || bean.origin || bean.process);
  const showRecipeView = Boolean(aiRecipe && syntheticRecipe && !isEditingSetup);
  const hasBeanOrRecipe = Boolean(previewUrl || bean.name || bean.origin || bean.process || aiRecipe);

  return (
    <div className="soft-fade-in" style={{ paddingBottom: showRecipeView ? '96px' : '24px' }}>
      {/* Cabecera limpia */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
        <h2 className="bt-page-title" style={{ margin: 0, fontVariationSettings: '"opsz" 72' }}>Preparar Café</h2>
        {hasBeanOrRecipe && (
          <button
            type="button"
            onClick={handleClearDraft}
            title="Limpiar"
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: 'var(--r-pill)',
              border: '0',
              background: 'var(--fill)',
              color: 'var(--ink-2)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer'
            }}
          >
            <RotateCcw size={13} />
            <span>Limpiar</span>
          </button>
        )}
      </div>

      {!showRecipeView ? (
        <>
          {/* Estado 1 · Tu taza de hoy (1 pantalla, 0 scroll) */}
          <section className="bt-section" style={{ padding: '12px 14px', gap: '10px', marginBottom: '10px' }}>
            <input ref={cameraInputRef} type="file" accept="image/*" onChange={handleSelectPhoto} style={{ display: 'none' }} />

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                disabled={scanning}
                onClick={() => cameraInputRef.current?.click()}
                className="barista-btn-secondary"
                style={{ flex: '0 0 auto', minHeight: '44px', margin: 0, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', fontSize: '13px' }}
              >
                {scanning ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                <span>{scanning ? 'Leyendo…' : 'Escanear bolsa'}</span>
              </button>
              <input
                type="text"
                className="candy-input"
                aria-label="Nombre del café"
                placeholder="Nombre del café"
                value={bean.name}
                onChange={(e) => setBean(b => ({ ...b, name: e.target.value }))}
                style={{ flex: 1, minWidth: 0, margin: 0, minHeight: '44px', fontSize: '15px' }}
              />
            </div>

            {showBeanMeta && (
              <button
                type="button"
                onClick={() => setShowConfigSheet(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: 'var(--r-tile)',
                  border: 0,
                  background: 'var(--fill)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  width: '100%'
                }}
              >
                {previewUrl && (
                  <img src={previewUrl} alt="Bolsa escaneada" style={{ width: '36px', height: '36px', objectFit: 'cover', borderRadius: 'var(--r-xs)', flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0, flex: 1, fontSize: '12px', color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <CheckCircle2 size={12} color="var(--ok)" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} />
                  {[bean.origin, bean.variety, bean.process, bean.roast_level].filter(Boolean).join(' · ') || 'Datos listos'}
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--accent-text)', flexShrink: 0 }}>Editar</span>
              </button>
            )}
          </section>

          {/* Selector directo de Tazas / Shots */}
          <section className="bt-section" style={{ padding: '12px 14px', gap: '8px', marginBottom: '10px' }}>
            {outputMode === 'cups' ? (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${maxCups}, minmax(0, 1fr))`, gap: '6px' }}>
                {Array.from({ length: maxCups }, (_, idx) => idx + 1).map((n) => {
                  const active = safeCups === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => { setCups(n); setDoseOverride(null); }}
                      style={{
                        minHeight: '48px',
                        borderRadius: 'var(--r-control)',
                        border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                        background: active ? 'var(--accent-bg)' : 'var(--raised)',
                        color: active ? 'var(--accent-text)' : 'var(--ink)',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        lineHeight: 1.25
                      }}
                    >
                      <span>{isEspresso ? (n === 1 ? '1 shot' : '2 shots') : `${n} ${n === 1 ? 'taza' : 'tazas'}`}</span>
                      <small style={{ fontSize: '11px', opacity: 0.78, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                        {isEspresso ? `${n * 18}g` : (isMoka ? `${n * 120} ml` : `${n * CUP_ML} ml`)}
                      </small>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-2)' }}>
                  {isEspresso ? 'Yield manual' : 'Agua manual'}: <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{targetWaterMl} {isEspresso ? 'g' : 'ml'}</strong>
                  {doseOverride !== null && <> · <strong>{doseInG}g</strong></>}
                </span>
                <button
                  type="button"
                  onClick={() => { setOutputMode('cups'); setDoseOverride(null); }}
                  style={{ border: 0, background: 'var(--fill)', borderRadius: 'var(--r-pill)', padding: '6px 12px', minHeight: '36px', fontSize: '12px', fontWeight: 600, color: 'var(--accent-text)', cursor: 'pointer' }}
                >
                  Por tazas
                </button>
              </div>
            )}

            {needsBypass && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', borderRadius: 'var(--r-control)', background: 'var(--warn-bg)', color: 'var(--warn-text)', fontSize: '11.5px', fontWeight: 600 }}>
                <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                <span>Cámara {activeMethodObj.chamberMax} ml · +{bypassWaterG} ml bypass</span>
              </div>
            )}
          </section>

          {/* Píldora táctil resumen del equipo */}
          <button
            type="button"
            onClick={() => setShowConfigSheet(true)}
            style={{
              width: '100%',
              minHeight: '52px',
              padding: '10px 14px',
              marginBottom: '12px',
              borderRadius: 'var(--r-tile)',
              border: 0,
              background: 'var(--fill)',
              color: 'var(--ink)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              cursor: 'pointer',
              textAlign: 'left'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
              <MethodIcon method={method} size={17} />
              <span style={{ fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeMethodObj.label} · {grinderMode === 'preground' ? 'Café molido' : activeGrinderMeta.name} · {cupStyle === 'clarity' ? 'Claridad' : (cupStyle === 'body' ? 'Cuerpo' : 'Balance')}{!isEspresso && brewMode === 'iced' ? ' · Hielo' : ''}
              </span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 700, color: 'var(--accent-text)', flexShrink: 0 }}>
              <span>Cambiar</span>
              <ChevronRight size={15} />
            </span>
          </button>

          {/* CTA primario único */}
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => {
              if (aiRecipe && !isRecipeStale) {
                setIsEditingSetup(false);
                return;
              }
              handleGenerateRecipe(false);
            }}
            className="barista-btn-primary"
            style={{ width: '100%', minHeight: '50px', fontSize: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: (aiLoading || aiError) ? '10px' : '0' }}
          >
            {aiLoading ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
            <span>{aiLoading ? 'Calculando receta…' : 'Ver receta'}</span>
          </button>

          {(aiLoading || aiError) && (
            <div style={{ marginTop: '10px' }}>
              <AiBrewLoader
                loading={aiLoading}
                method={method}
                error={aiError}
                onCancel={handleCancelGenerateRecipe}
                onRetry={() => handleGenerateRecipe(true)}
                onUseChampion={() => {
                  if (sortedFamousRecipes[0]) handleApplyFamousRecipe(sortedFamousRecipes[0]);
                  setAiError('');
                }}
              />
            </div>
          )}
        </>
      ) : (
        <>
          {/* Estado 2 · Receta lista (píldora editable arriba + hoja aplanada + sticky CTA) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '8px 12px',
            borderRadius: 'var(--r-tile)',
            background: 'var(--fill)',
            marginBottom: '12px'
          }}>
            <button
              type="button"
              onClick={() => setShowConfigSheet(true)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: '36px',
                border: 0,
                background: 'transparent',
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                color: 'var(--ink)',
                fontSize: '12.5px',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <MethodIcon method={method} size={15} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {outputMode === 'cups' ? `${safeCups} ${isEspresso ? (safeCups === 1 ? 'shot' : 'shots') : (safeCups === 1 ? 'taza' : 'tazas')}` : `${targetWaterMl}${isEspresso ? 'g' : 'ml'}`} · {activeMethodObj.label} · {syntheticRecipe.dose_in_g}g → {syntheticRecipe.water_total_g}ml
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditingSetup(true)}
              style={{
                flexShrink: 0,
                minHeight: '36px',
                padding: '0 10px',
                border: 0,
                borderRadius: 'var(--r-pill)',
                background: 'var(--surface)',
                color: 'var(--accent-text)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Editar
            </button>
          </div>

          {(aiLoading || aiError) && (
            <div style={{ marginBottom: '12px' }}>
              <AiBrewLoader
                loading={aiLoading}
                method={method}
                error={aiError}
                onCancel={handleCancelGenerateRecipe}
                onRetry={() => handleGenerateRecipe(true)}
                onUseChampion={() => {
                  if (sortedFamousRecipes[0]) handleApplyFamousRecipe(sortedFamousRecipes[0]);
                  setAiError('');
                }}
              />
            </div>
          )}

          <section ref={resultRef} className="bt-editorial-sheet soft-fade-in" style={{ opacity: aiLoading ? 0.55 : 1, transition: 'opacity 180ms ease' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <h3 className="bt-section-title" style={{ margin: 0 }}>
                {bean.name ? bean.name : 'Receta Recomendada'}
              </h3>
              {expertMode && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {(aiRecipe._localCache || aiRecipe._cache === 'HIT') && (
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => handleGenerateRecipe(true)}
                      style={{
                        minHeight: '36px',
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono)',
                        padding: '3px 10px',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--fill)',
                        color: 'var(--ink-2)',
                        border: 0,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Recalcular
                    </button>
                  )}
                  <span style={{
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono)',
                    padding: '3px 9px',
                    borderRadius: 'var(--r-pill)',
                    background: aiRecipe._source === 'barista_fallback' ? 'var(--warn-bg)' : 'var(--accent-bg)',
                    color: aiRecipe._source === 'barista_fallback' ? 'var(--warn-text)' : 'var(--accent-text)',
                    fontWeight: 700
                  }}>
                    {aiRecipe._source === 'barista_fallback' ? 'Barista Local' : (aiRecipe._model || 'Barista IA')}
                  </span>
                </div>
              )}
            </div>

            {isRecipeStale && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '8px 10px',
                borderRadius: 'var(--r-control)',
                background: 'var(--warn-bg)',
                color: 'var(--warn-text)',
                fontSize: '12px'
              }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  <span>Parámetros modificados.</span>
                </span>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleGenerateRecipe(true)}
                  style={{
                    minHeight: '36px',
                    padding: '4px 12px',
                    borderRadius: 'var(--r-pill)',
                    border: '1px solid currentColor',
                    background: 'var(--surface)',
                    color: 'var(--warn-text)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {aiLoading ? 'Calculando…' : 'Recalcular'}
                </button>
              </div>
            )}

            {/* Grilla 2x2 tonal */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-muted)', marginBottom: '2px' }}>Dosis café</div>
                <div style={{ fontFamily: (expertMode || isEspresso) ? 'var(--font-mono)' : 'var(--font-body)', fontSize: (expertMode || isEspresso) ? '18px' : '15px', fontWeight: 700, color: 'var(--accent-text)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.25 }}>
                  {(expertMode || isEspresso) ? `${syntheticRecipe.dose_in_g}g` : (gramsToSpoonsLabel(syntheticRecipe.dose_in_g) || `${syntheticRecipe.dose_in_g}g`)}
                </div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-muted)', marginBottom: '2px' }}>
                  {syntheticRecipe.brew_mode === 'iced' && syntheticRecipe.ice_g
                    ? `${syntheticRecipe.ice_g}g hielo + ${syntheticRecipe.hot_water_g}g agua`
                    : (expertMode ? `Agua · ${syntheticRecipe.ratio}` : (isEspresso ? 'Extracción' : 'Agua'))}
                </div>
                <div style={{ fontFamily: (expertMode || isEspresso) ? 'var(--font-mono)' : 'var(--font-body)', fontSize: (expertMode || isEspresso) ? '18px' : '15px', fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.25 }}>
                  {(expertMode || isEspresso) ? `${syntheticRecipe.water_total_g}g` : waterToCupsLabel(syntheticRecipe.water_total_g)}
                </div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-muted)', marginBottom: '2px' }}>Temperatura</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {syntheticRecipe.temperature}°C
                </div>
                {!expertMode && (
                  <div style={{ fontSize: '11px', color: 'var(--ink-muted)', marginTop: '2px', lineHeight: 1.3 }}>
                    {tempToEverydayCue(syntheticRecipe.temperature)}
                  </div>
                )}
              </div>
              <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-muted)', marginBottom: '2px' }}>Tiempo objetivo</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {syntheticRecipe.brew_time}
                </div>
              </div>
            </div>

            <hr className="bt-editorial-divider" />

            {/* Molino en línea plana */}
            {grinderMode === 'preground' ? (
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-2)' }}>
                Café ya molido · Sin ajuste de molino
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  {aiRecipe.active_grinder_dial?.grinder_name || activeGrinderMeta.name}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '14.5px', fontWeight: 700, color: 'var(--accent-text)' }}>
                  {aiRecipe.active_grinder_dial?.dial || syntheticRecipe.grind}
                  {expertMode && cleanMicrons ? ` · ${cleanMicrons}` : ''}
                </span>
              </div>
            )}

            {expertMode && (aiRecipe.notes || aiRecipe.water_profile) && (
              <>
                <hr className="bt-editorial-divider" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.4 }}>
                  {aiRecipe.notes && <div><strong style={{ color: 'var(--ink)' }}>Estrategia: </strong>{aiRecipe.notes}</div>}
                  {aiRecipe.water_profile && <div style={{ color: 'var(--ink-muted)' }}><strong>Agua: </strong>{aiRecipe.water_profile}</div>}
                </div>
              </>
            )}

            {/* Vertidos compactos sin cajas ni párrafos */}
            {Array.isArray(syntheticRecipe.pours) && syntheticRecipe.pours.length > 0 && (
              <>
                <hr className="bt-editorial-divider" />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {syntheticRecipe.pours.map((p, idx) => {
                    const isDry = !p.water_g || Number(p.water_g) <= 0;
                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '8px 0',
                          borderBottom: idx < syntheticRecipe.pours.length - 1 ? '1px solid var(--line)' : '0'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '12px', fontWeight: 700, color: 'var(--accent-text)', minWidth: '38px' }}>
                            {p.time}
                          </span>
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>
                            {p.label || p.title}
                          </span>
                          {p.valve && p.valve !== 'none' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '2px 6px',
                                borderRadius: 'var(--r-pill)',
                                fontSize: '11px',
                                fontWeight: 700,
                                background: p.valve === 'closed'
                                  ? 'var(--valve-closed-bg)'
                                  : (p.valve === 'half' ? 'var(--valve-half-bg)' : 'var(--valve-open-bg)'),
                                color: p.valve === 'closed'
                                  ? 'var(--valve-closed-text)'
                                  : (p.valve === 'half' ? 'var(--valve-half-text)' : 'var(--valve-open-text)')
                              }}
                            >
                              {p.valve === 'closed' ? <Lock size={9} /> : (p.valve === 'half' ? <Zap size={9} /> : <Unlock size={9} />)}
                              <span>{p.valve === 'closed' ? 'Cerrada' : (p.valve === 'half' ? '50%' : 'Abierta')}</span>
                            </span>
                          )}
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '12px', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                          {isDry ? `Acum ${p.total_water_g}g` : <><strong style={{ color: 'var(--ink)' }}>+{p.water_g}g</strong> ({p.total_water_g}g)</>}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <hr className="bt-editorial-divider" />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
              <button
                type="button"
                onClick={handleSaveToBitacora}
                disabled={savingHistory}
                className="barista-btn-secondary"
                style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', margin: 0, padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
              >
                {savingHistory ? <Loader2 size={14} className="spin" /> : savedRecipeId ? <Check size={14} /> : <CheckCircle2 size={14} />}
                <span>{savingHistory ? 'Guardando' : savedRecipeId ? 'Guardada' : 'Historial'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveToInventory}
                disabled={savingBatch}
                className="barista-btn-secondary"
                style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', margin: 0, padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
              >
                {savingBatch ? <Loader2 size={14} className="spin" /> : savedToCava ? <Check size={14} /> : <BookmarkPlus size={14} />}
                <span>{savingBatch ? 'Guardando' : savedToCava ? 'En cafés' : 'Mis cafés'}</span>
              </button>

              <button
                type="button"
                onClick={() => renderExportCard(shareTemplate, stickerTransparent, stickerOrientation, shareIncludeRecipe)}
                className="barista-btn-secondary"
                style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', margin: 0, padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
              >
                <Share2 size={14} />
                <span>Tarjeta</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* CTA sticky inferior en Estado 2 */}
      {typeof document !== 'undefined' && showRecipeView && !brewOpen && !showConfigSheet && !shareImage && createPortal(
        <div className="bt-brewbar">
          <button
            type="button"
            className="bt-brewbar-btn"
            onClick={() => setBrewOpen(true)}
          >
            <Play size={17} fill="currentColor" aria-hidden="true" />
            <span>Empezar preparación</span>
            <span className="bt-brewbar-meta">{syntheticRecipe.brew_time}</span>
          </button>
        </div>,
        document.body
      )}

      {/* Bottom Sheet de Equipo, Estilo y Campeones */}
      {typeof document !== 'undefined' && showConfigSheet && createPortal(
        <div
          className="bt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Equipo y estilo"
          onClick={(e) => { if (e.target === e.currentTarget) setShowConfigSheet(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setShowConfigSheet(false); }}
        >
          <div className="bt-modal-sheet" style={{ alignSelf: 'flex-end' }}>
            <div className="bt-modal-head">
              <div>
                <h3 className="bt-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <SlidersHorizontal size={16} />
                  <span>Equipo y estilo</span>
                </h3>
              </div>
              <button type="button" className="bt-modal-close" aria-label="Cerrar" onClick={() => setShowConfigSheet(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="bt-modal-body">
              {/* Método */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>Método</span>
                  {!expertMode && (
                    <button
                      type="button"
                      onClick={() => setShowAllMethods((v) => !v)}
                      style={{ background: 'none', border: 'none', padding: '4px 6px', fontSize: '12px', fontWeight: 600, color: 'var(--accent-text)', cursor: 'pointer' }}
                    >
                      {showAllMethods ? 'Menos' : 'Ver todos'}
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {visibleMethods.map((m) => {
                    const active = method === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMethod(m.id);
                          setDoseOverride(null);
                          if (m.id === 'Espresso') {
                            setCups(c => Math.min(2, c));
                            setManualWaterMl(36);
                          } else if (m.id === 'Moka Italiana') {
                            setCups(c => Math.min(3, c));
                            setManualWaterMl(180);
                          } else if (manualWaterMl < 100) {
                            setManualWaterMl(200);
                          }
                        }}
                        style={{
                          minHeight: '42px',
                          padding: '6px 12px',
                          borderRadius: 'var(--r-pill)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                          background: active ? 'var(--accent-bg)' : 'var(--fill)',
                          color: active ? 'var(--accent-text)' : 'var(--ink-2)',
                          fontSize: '12px',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        <MethodIcon method={m.id} size={14} />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Molienda / Molino */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>Molienda</div>
                <div className="bt-seg" role="radiogroup" aria-label="Modo de molienda" style={{ marginBottom: grinderMode === 'specialty' ? '8px' : '0' }}>
                  {[{ id: 'specialty', label: 'Moliendo café' }, ...EVERYDAY_GRIND_MODES].map((gm) => (
                    <button
                      key={gm.id}
                      type="button"
                      role="radio"
                      aria-checked={grinderMode === gm.id}
                      className={`bt-seg-btn${grinderMode === gm.id ? ' is-active' : ''}`}
                      onClick={() => setGrinderMode(gm.id)}
                    >
                      {gm.label}
                    </button>
                  ))}
                </div>
                {grinderMode === 'specialty' && (
                  <select
                    className="candy-input"
                    aria-label="Seleccionar molino"
                    value={grinder}
                    onChange={(e) => setGrinder(e.target.value)}
                    style={{ margin: 0, minHeight: '44px', fontSize: '15px', width: '100%' }}
                  >
                    {GRINDERS.map((g) => (
                      <option key={g.id} value={g.id}>{expertMode ? `${g.name} (${g.stepDesc})` : g.name}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Volumen Manual vs Tazas + Dosis */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>Volumen y dosis</div>
                <div className="bt-seg" role="radiogroup" aria-label="Modo de volumen" style={{ marginBottom: '8px' }}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={outputMode === 'cups'}
                    className={`bt-seg-btn${outputMode === 'cups' ? ' is-active' : ''}`}
                    onClick={() => { setOutputMode('cups'); setDoseOverride(null); }}
                  >
                    {isEspresso ? 'Por shots' : 'Por tazas'}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={outputMode === 'manual'}
                    className={`bt-seg-btn${outputMode === 'manual' ? ' is-active' : ''}`}
                    onClick={() => setOutputMode('manual')}
                  >
                    Manual (ml / g)
                  </button>
                </div>

                {outputMode === 'manual' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Droplet size={14} />
                      <span>{isEspresso ? 'Yield' : 'Agua'}: <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{targetWaterMl} {isEspresso ? 'g' : 'ml'}</strong></span>
                    </span>
                    <div className="bt-stepper-pill is-inline">
                      <button type="button" aria-label="Restar agua" onClick={() => setManualWaterMl(v => Math.max(isEspresso ? 20 : 100, v - (isEspresso ? 4 : 20)))}>−</button>
                      <button type="button" aria-label="Sumar agua" onClick={() => setManualWaterMl(v => Math.min(isEspresso ? 90 : 1200, v + (isEspresso ? 4 : 20)))}>+</button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Coffee size={14} />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)' }}>
                      Dosis: <strong style={{ fontFamily: 'var(--font-mono)', color: doseOverride === null ? 'var(--accent-text)' : 'var(--ink)' }}>{doseOverride === null ? 'Auto' : `${doseInG}g`}</strong>
                    </span>
                    {doseOverride !== null && (
                      <button
                        type="button"
                        onClick={() => setDoseOverride(null)}
                        style={{ background: 'none', border: 'none', padding: 0, fontSize: '11px', color: 'var(--accent-text)', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  <div className="bt-stepper-pill is-inline">
                    <button type="button" aria-label="Restar 0.5g" onClick={() => setDoseOverride(Math.max(5, Math.round((doseInG - 0.5) * 10) / 10))}>−</button>
                    <button type="button" aria-label="Sumar 0.5g" onClick={() => setDoseOverride(Math.round((doseInG + 0.5) * 10) / 10)}>+</button>
                  </div>
                </div>
              </div>

              {/* Perfil de taza + Servicio en .bt-seg */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>Perfil de taza</div>
                <div className="bt-seg" role="radiogroup" aria-label="Perfil de taza">
                  {[
                    { id: 'clarity', label: 'Claridad' },
                    { id: 'balanced', label: 'Balance' },
                    { id: 'body', label: 'Cuerpo' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={cupStyle === opt.id}
                      className={`bt-seg-btn${cupStyle === opt.id ? ' is-active' : ''}`}
                      onClick={() => setCupStyle(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {!isEspresso && (
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>Servicio</div>
                  <div className="bt-seg" role="radiogroup" aria-label="Servicio">
                    {[
                      { id: 'hot', label: 'Caliente' },
                      { id: 'iced', label: 'Con hielo', icon: true }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={brewMode === opt.id}
                        className={`bt-seg-btn${brewMode === opt.id ? ' is-active' : ''}`}
                        onClick={() => setBrewMode(opt.id)}
                      >
                        {opt.icon && <Snowflake size={13} />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Grano opcional (Tueste, Origen, Proceso) */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>Tueste y detalles del grano</div>
                <div className="bt-seg" role="radiogroup" aria-label="Nivel de tueste" style={{ marginBottom: '8px' }}>
                  {['Claro', 'Medio', 'Oscuro'].map((lvl) => {
                    const active = (bean.roast_level || 'Medio').toLowerCase().includes(lvl.toLowerCase());
                    return (
                      <button
                        key={lvl}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`bt-seg-btn${active ? ' is-active' : ''}`}
                        onClick={() => setBean(b => ({ ...b, roast_level: lvl }))}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input
                    type="text"
                    className="candy-input"
                    placeholder="Origen (opcional)"
                    value={bean.origin}
                    onChange={(e) => setBean(b => ({ ...b, origin: e.target.value }))}
                    style={{ margin: 0, minHeight: '42px', fontSize: '14px' }}
                  />
                  <input
                    type="text"
                    className="candy-input"
                    placeholder="Proceso (opcional)"
                    value={bean.process}
                    onChange={(e) => setBean(b => ({ ...b, process: e.target.value }))}
                    style={{ margin: 0, minHeight: '42px', fontSize: '14px' }}
                  />
                </div>
              </div>

              {/* Recetas de Campeones */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}>
                  <Trophy size={13} style={{ color: 'var(--accent-text)' }} />
                  <span>Recetas de Campeones</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', scrollbarWidth: 'none' }} className="hide-scrollbar">
                  {sortedFamousRecipes.map((f) => {
                    const isActive = aiRecipe?._model === `Campeón · ${f.name}`;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => handleApplyFamousRecipe(f)}
                        style={{
                          flex: '0 0 auto',
                          minHeight: '44px',
                          padding: '7px 12px',
                          borderRadius: 'var(--r-control)',
                          border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                          background: isActive ? 'var(--accent-bg)' : 'var(--fill)',
                          color: isActive ? 'var(--accent-text)' : 'var(--ink)',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                          maxWidth: '195px'
                        }}
                      >
                        <span style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>
                          {f.name}
                        </span>
                        <span style={{ fontSize: '11px', color: isActive ? 'var(--accent-text)' : 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>
                          {String(f.method || '').replace(/\s*\(.*\)\s*$/, '')} · {f.defaultDose}g · {f.ratio}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="bt-modal-foot">
              <button
                type="button"
                className="barista-btn-primary"
                onClick={() => setShowConfigSheet(false)}
                style={{ width: '100%', minHeight: '46px', margin: 0 }}
              >
                Listo
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Exportar Tarjeta / Sticker Modal */}
      <StickerShareModal
        shareImage={shareImage}
        title={syntheticBatch.name ? `Tarjeta · ${syntheticBatch.name}` : 'Tarjeta de Receta'}
        shareTemplate={shareTemplate}
        onChangeTemplate={(id) => {
          setShareTemplate(id);
          renderExportCard(id, stickerTransparent, stickerOrientation, shareIncludeRecipe);
        }}
        stickerOrientation={stickerOrientation}
        onChangeOrientation={(o) => {
          setStickerOrientation(o);
          renderExportCard(shareTemplate, stickerTransparent, o, shareIncludeRecipe);
        }}
        includeRecipe={shareIncludeRecipe}
        onChangeIncludeRecipe={(inc) => {
          setShareIncludeRecipe(inc);
          renderExportCard(shareTemplate, stickerTransparent, stickerOrientation, inc);
        }}
        stickerTransparent={stickerTransparent}
        onChangeTransparent={(t) => {
          setStickerTransparent(t);
          renderExportCard(shareTemplate, t, stickerOrientation, shareIncludeRecipe);
        }}
        shareStatus={shareStatus}
        setShareStatus={setShareStatus}
        onClose={() => { setShareImage(null); setShareStatus(''); }}
        onShareNative={async () => {
          if (!shareImage) return;
          setShareStatus('Compartiendo...');
          try {
            const how = await shareImageNative(shareImage, {
              filename: 'beantag-receta.png',
              title: syntheticBatch.name || 'BeanTag'
            });
            if (how === 'cancelled') setShareStatus('Compartido cancelado.');
            else if (STICKER_HINTS[how]) setShareStatus(STICKER_HINTS[how]);
          } catch (err) {
            setShareStatus('No se pudo compartir: ' + (err.message || err));
          }
        }}
        onCopyText={async () => {
          const ok = await copyToClipboard(buildShareText());
          setShareStatus(ok ? 'Texto copiado al portapapeles.' : 'No se pudo copiar el texto.');
        }}
      />

      {brewOpen && syntheticRecipe && (
        <Suspense fallback={null}>
          <BrewGuideModal
            isOpen={brewOpen}
            onClose={() => setBrewOpen(false)}
            recipe={syntheticRecipe}
            batch={syntheticBatch}
            expertMode={expertMode}
            onSaveTunedRecipe={handleSaveTunedFromGuide}
          />
        </Suspense>
      )}
    </div>
  );
}
