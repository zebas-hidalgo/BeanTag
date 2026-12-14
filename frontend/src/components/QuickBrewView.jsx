import React, { useState, useRef, useMemo, useEffect, lazy, Suspense } from 'react';
import {
  Camera, Upload, Sparkles, Play, Share2, Loader2,
  Minus, Plus, Coffee, CheckCircle2, AlertTriangle, Lock, Zap, Unlock, Droplet,
  BookmarkPlus, Sliders, Check, Snowflake, Scale, RotateCcw, Trophy
} from 'lucide-react';
import { apiUrl, apiFetchJson } from '../utils/api';
import { buildRecipeCacheKey, getCachedRecipe, setCachedRecipe } from '../utils/aiRecipeCache';
import AiBrewLoader from './AiBrewLoader';
import { useSharedTimemoreScale } from '../context/TimemoreScaleContext';
import { compressImageForOcr } from '../utils/imageCompressor';
import { GRINDERS, EVERYDAY_GRIND_MODES, getGrinderConfig, describeGrindTexture } from '../utils/grinders';
import {
  getUserBrewProfile,
  gramsToSpoonsLabel,
  waterToCupsLabel,
  tempToEverydayCue
} from '../utils/userProfile';
import { getStoredWaterProfile } from '../utils/waterProfiles';
import { computeSensoryCorrection } from '../utils/sensoryTuner';
import { FAMOUS_RECIPES } from '../utils/famousRecipes';
import { MethodIcon } from './icons/CoffeeIcons';
import TagoCompanion from './TagoCompanion';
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

const QUICK_TASTE_PRESETS = [
  { id: 'sour', label: 'Muy ácida', feedback: { taste: 'sour', flow: 'fast', body: 'balanced' } },
  { id: 'bitter', label: 'Muy amarga', feedback: { taste: 'bitter', flow: 'slow', body: 'balanced' } },
  { id: 'thin', label: 'Aguada', feedback: { taste: 'balanced', flow: 'fast', body: 'thin' } },
  { id: 'balanced', label: 'Equilibrada', feedback: { taste: 'balanced', flow: 'on_time', body: 'balanced' } }
];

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
  const uploadInputRef = useRef(null);
  const renderSeqRef = useRef(0);
  const resultRef = useRef(null);
  const scale = useSharedTimemoreScale();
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
  const [tagoTipIdx, setTagoTipIdx] = useState(-1);
  const [grinderMode, setGrinderMode] = useState(() => initialDraft?.grinderMode || initialProfile.grinderMode || 'specialty');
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
    setTagoTipIdx(-1);
  }, [method, grinderMode]);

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
      if (p.grinderMode) setGrinderMode(p.grinderMode);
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

  // Save to inventory / Bitácora & quick post-cup sensory tuner state
  const [savingBatch, setSavingBatch] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [savedBatchId, setSavedBatchId] = useState(null);
  const [savedToCava, setSavedToCava] = useState(false);
  const [savedRecipeId, setSavedRecipeId] = useState(null);
  const [quickTasteId, setQuickTasteId] = useState(null);
  const [tunerPreview, setTunerPreview] = useState(null);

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
    setGrinderMode(p.grinderMode || 'specialty');
    setOutputMode('cups');
    setCups(1);
    setManualWaterMl(250);
    setDoseOverride(null);
    setCupStyle(p.cupStyle || 'balanced');
    setBrewMode('hot');
    setAiRecipe(null);
    setRecipeSpecKey('');
    setSavedBatchId(null);
    setSavedToCava(false);
    setSavedRecipeId(null);
    setQuickTasteId(null);
    setTunerPreview(null);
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

  const handleQuickTaste = (preset) => {
    if (!aiRecipe) return;
    setQuickTasteId(preset.id);
    const currentDial = aiRecipe.active_grinder_dial?.dial || aiRecipe.grind || '';
    const currentTemp = parseFloat(String(aiRecipe.temperature || 93).replace(/[^0-9.]/g, '')) || 93;
    if (grinderMode === 'preground') {
      const pId = preset.id;
      const newTemp = pId === 'sour' ? Math.min(98, Math.round(currentTemp + 2)) : (pId === 'bitter' ? Math.max(85, Math.round(currentTemp - 2)) : currentTemp);
      const tips = {
        sour: 'Café pre-molido: sube ligeramente la temperatura (+2°C) y deja reposar 20 segundos extra antes de servir.',
        bitter: 'Café pre-molido: baja un poco la temperatura (−2°C) o retira antes de los últimos segundos de extracción.',
        thin: 'Para más cuerpo con el mismo café molido: agrega media cucharadita extra o usa 10% menos de agua.',
        balanced: '¡Excelente taza! Tu configuración actual quedó en el punto óptimo.'
      };
      setTunerPreview({
        diagnosis: pId,
        newGrindText: 'Café ya molido',
        newTemp,
        explanation: tips[pId] || tips.balanced
      });
      return;
    }
    const correction = computeSensoryCorrection(grinder, currentDial, currentTemp, preset.feedback, { method });
    setTunerPreview(correction);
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

  const handleApplyTuning = () => {
    if (!tunerPreview) return;
    applyGrindAndTemp(tunerPreview.newGrindText, tunerPreview.newTemp);
    setTunerPreview(null);
    setQuickTasteId(null);
    if (showToast) showToast('Receta recalibrada con el nuevo ajuste de molienda y temperatura.', { type: 'success' });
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
        setSavedRecipeId(null);
        setTunerPreview(null);
        setQuickTasteId(null);
        setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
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
      setSavedRecipeId(null);
      setTunerPreview(null);
      setQuickTasteId(null);
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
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
    setRecipeSpecKey(`${famous.method}|${grinder}|${waterTotal}|${targetDose}|${cupStyle}|hot`);
    setSavedRecipeId(null);
    setTunerPreview(null);
    setQuickTasteId(null);
    showToast?.(`Receta "${famous.name}" aplicada`, { type: 'success', duration: 2400 });
    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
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

  const everydayGrindTexture = useMemo(() => describeGrindTexture(aiRecipe?.grind_microns), [aiRecipe?.grind_microns]);

  const tagoTips = useMemo(() => {
    const thirdTip = grinderMode === 'specialty'
      ? (isEspresso
        ? 'Si el shot sale muy rápido o ácido, cierra 1–2 clicks en tu molino.'
        : 'Si tu taza quedó ácida, cierra 2 clicks; si quedó amarga, abre 2 clicks.')
      : 'Si quedó muy intensa o amarga, agrega un chorrito de agua caliente al servir.';

    if (isMoka) {
      return [
        'Llena la base con agua ya caliente justo debajo de la válvula para evitar sabor quemado.',
        'Llena el filtro al ras sin aplastar el café y cocina siempre a fuego bajo.',
        'Retira la Moka del fuego apenas empiece a burbujear y enfría la base.'
      ];
    }
    if (method === 'Prensa Francesa') {
      return [
        'Usa molienda gruesa (como sal de mar) para lograr una taza dulce y con poco sedimento.',
        'Deja reposar 4 minutos, rompe suavemente la costra superior y baja el émbolo despacio.',
        thirdTip
      ];
    }
    if (isEspresso) {
      return [
        'Precalienta la taza y el portafiltro para mantener estabilidad térmica en la extracción.',
        'Busca un balance clásico 1:2 (ej. 18 g de café para 36 g en taza) en 25–30 segundos.',
        thirdTip
      ];
    }
    if (method === 'Cafetera de Goteo') {
      return [
        'Usa agua limpia y mide cucharadas o gramos de forma constante cada mañana.',
        'Sirve tu café pronto en vez de dejarlo mucho tiempo sobre la placa caliente.',
        thirdTip
      ];
    }
    return [
      'Un primer vertido suave humedece parejo todo el café y despierta los aromas.',
      'Vierte despacio en círculos sin subir demasiado por las paredes del filtro.',
      thirdTip
    ];
  }, [method, isMoka, isEspresso, grinderMode]);

  return (
    <div className="soft-fade-in" style={{ paddingBottom: '24px' }}>
      {/* Editorial Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
        <h2 className="bt-page-title" style={{ margin: 0, fontVariationSettings: '"opsz" 72' }}>Preparar Café</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {!expertMode && typeof onOpenOnboarding === 'function' && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              style={{
                minHeight: '44px',
                padding: '0 12px',
                borderRadius: 'var(--r-pill)',
                border: '1px solid var(--line)',
                background: 'var(--fill)',
                color: 'var(--ink-2)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Cambiar perfil
            </button>
          )}
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-text)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', padding: '4px 10px', borderRadius: 'var(--r-pill)', background: 'var(--accent-bg)' }}>
            {outputMode === 'cups' ? (isEspresso ? 'Ref. 18g/shot' : (isMoka ? 'Ref. 120 ml/taza' : `Ref. ${CUP_ML} ml/taza`)) : 'Modo manual'}
          </span>
        </div>
      </div>
      <p style={{ margin: '0 0 12px 0', fontSize: '13.5px', color: 'var(--ink-muted)' }}>
        {expertMode
          ? 'Escanea una bolsa o elige equipo y volumen para calibrar una receta con IA.'
          : 'Elige tu cafetera, tu molino y cuántas tazas quieres para guiarte paso a paso.'}
      </p>

      {/* Mascota Tago en portada de Preparar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '12px 14px',
          marginBottom: '14px',
          borderRadius: 'var(--r-tile)',
          background: 'var(--accent-bg)',
          border: '1px solid var(--accent-line)'
        }}
      >
        <TagoCompanion
          mood={aiLoading ? 'thinking' : (aiRecipe || tagoTipIdx >= 0 ? 'happy' : 'idle')}
          size={88}
          label="Tago, tu guía de café"
          onClick={() => setTagoTipIdx((idx) => (idx + 1) % tagoTips.length)}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-text)', marginBottom: '2px' }}>
            {aiLoading
              ? `Tago está calibrando ${activeMethodObj.label}…`
              : (aiRecipe
                ? `¡Receta lista para ${activeMethodObj.label}!`
                : (tagoTipIdx >= 0
                  ? `Tip de Tago · ${activeMethodObj.label}`
                  : 'Hola, soy Tago'))}
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--ink-2)', lineHeight: 1.38 }}>
            {aiLoading
              ? 'Calculando temperatura, agua y clicks exactos para tu extracción.'
              : (aiRecipe
                ? 'Toca Empezar preparación abajo y te acompaño segundo a segundo.'
                : (tagoTipIdx >= 0
                  ? `${tagoTips[tagoTipIdx]} (Toca a Tago para otro tip)`
                  : (grinderMode === 'specialty'
                    ? `Listo para ajustar ${activeMethodObj.label} en ${activeGrinderMeta.name}. Tócame si quieres un tip.`
                    : `Elige tu receta para ${activeMethodObj.label} abajo y te guío paso a paso.`)))}
          </div>
        </div>
      </div>

      {/* 1. Foto de Tarjeta / Datos del Café */}
      <section className="bt-section" style={{ marginBottom: '14px' }}>
        <div className="bt-section-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
          <div>
            <h3 className="bt-section-title">1. Tarjeta del Café</h3>
            <p className="bt-section-desc">Escanea la bolsa o tarjeta con cámara, o escribe el nombre manualmente.</p>
          </div>
          <button
            type="button"
            onClick={handleClearDraft}
            title="Limpiar borrador"
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: 'var(--r-pill)',
              border: '1px solid var(--line)',
              background: 'var(--fill)',
              color: 'var(--ink-2)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <RotateCcw size={13} />
            <span>Limpiar</span>
          </button>
        </div>

        <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleSelectPhoto} style={{ display: 'none' }} />
        <input ref={uploadInputRef} type="file" accept="image/*" onChange={handleSelectPhoto} style={{ display: 'none' }} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', marginBottom: '12px' }}>
          <button
            type="button"
            disabled={scanning}
            onClick={() => cameraInputRef.current?.click()}
            className="barista-btn-primary"
            style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '13px' }}
          >
            {scanning ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
            <span>{scanning ? 'Leyendo…' : 'Sacar foto'}</span>
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => uploadInputRef.current?.click()}
            className="barista-btn-secondary"
            style={{ minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '13px', margin: 0 }}
          >
            <Upload size={16} />
            <span>Subir foto</span>
          </button>
        </div>

        {previewUrl && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', padding: '8px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
            <img src={previewUrl} alt="Tarjeta escaneada" style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: 'var(--r-xs)', flexShrink: 0 }} />
            <div style={{ minWidth: 0, fontSize: '12px', color: 'var(--ink-2)' }}>
              <div style={{ fontWeight: 700, color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={13} color="var(--ok)" />
                <span>{bean.name || 'Tarjeta cargada'}</span>
              </div>
              <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink-muted)' }}>
                {[bean.origin, bean.variety, bean.process, bean.roast_level].filter(Boolean).join(' · ') || 'Listo para generar receta'}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <input
            type="text"
            className="candy-input"
            placeholder="Nombre del café (ej. Pink Bourbon)"
            value={bean.name}
            onChange={(e) => setBean(b => ({ ...b, name: e.target.value }))}
            style={{ margin: 0, minHeight: '44px', fontSize: '16px', gridColumn: '1 / -1' }}
          />
          <input
            type="text"
            className="candy-input"
            placeholder="Origen (ej. Huila)"
            value={bean.origin}
            onChange={(e) => setBean(b => ({ ...b, origin: e.target.value }))}
            style={{ margin: 0, minHeight: '44px', fontSize: '16px' }}
          />
          <input
            type="text"
            className="candy-input"
            placeholder="Proceso (ej. Lavado)"
            value={bean.process}
            onChange={(e) => setBean(b => ({ ...b, process: e.target.value }))}
            style={{ margin: 0, minHeight: '44px', fontSize: '16px' }}
          />
        </div>

        {/* Nivel de tueste manual */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>Tueste</span>
          <div style={{ display: 'flex', gap: '6px' }} role="radiogroup" aria-label="Nivel de tueste">
            {['Claro', 'Medio', 'Oscuro'].map((lvl) => {
              const active = (bean.roast_level || 'Medio').toLowerCase().includes(lvl.toLowerCase());
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setBean(b => ({ ...b, roast_level: lvl }))}
                  style={{
                    minHeight: '44px',
                    padding: '4px 14px',
                    borderRadius: 'var(--r-pill)',
                    border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                    background: active ? 'var(--accent-bg)' : 'var(--fill)',
                    color: active ? 'var(--accent-text)' : 'var(--ink-2)',
                    fontSize: '12px',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Molino, Método y Volumen (Por tazas o Manual) */}
      <section className="bt-section" style={{ marginBottom: '14px' }}>
        <div className="bt-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <h3 className="bt-section-title" style={{ margin: 0 }}>2. Equipo y Volumen</h3>
          {expertMode && (scale.connected ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  if (scale.weightG > 0) {
                    setOutputMode('manual');
                    setDoseOverride(Math.round(scale.weightG * 10) / 10);
                    showToast?.(`Dosis capturada: ${(Math.round(scale.weightG * 10) / 10).toFixed(1)} g`, { type: 'success' });
                  }
                }}
                style={{
                  minHeight: '44px',
                  padding: '4px 10px',
                  borderRadius: 'var(--r-pill)',
                  border: '1.5px solid var(--ok)',
                  background: 'var(--ok-bg, var(--fill))',
                  color: 'var(--ok)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer'
                }}
              >
                <Scale size={13} />
                <span>{Number.isFinite(scale.weightG) ? scale.weightG.toFixed(1) : '0.0'}g · Usar dosis</span>
              </button>
              <button
                type="button"
                onClick={() => scale.tare()}
                style={{
                  minHeight: '44px',
                  padding: '4px 10px',
                  borderRadius: 'var(--r-pill)',
                  border: '1px solid var(--line)',
                  background: 'var(--fill)',
                  color: 'var(--ink-2)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Tarar
              </button>
            </div>
          ) : scale.supported !== false ? (
            <button
              type="button"
              disabled={scale.connecting}
              onClick={() => scale.connect().catch((err) => { showToast?.(err?.message || 'No se pudo conectar la báscula Timemore Dot.', { type: 'error' }); })}
              style={{
                minHeight: '44px',
                padding: '4px 10px',
                borderRadius: 'var(--r-pill)',
                border: '1px solid var(--line)',
                background: 'var(--fill)',
                color: 'var(--ink-2)',
                fontSize: '11.5px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer'
              }}
            >
              <Scale size={13} />
              <span>{scale.connecting ? 'Conectando…' : 'Timemore Dot'}</span>
            </button>
          ) : null)}
        </div>

        {/* Método */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>Método</span>
          {!expertMode && (
            <button
              type="button"
              onClick={() => setShowAllMethods((v) => !v)}
              style={{
                background: 'none',
                border: 'none',
                padding: '4px 6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--accent-text)',
                cursor: 'pointer'
              }}
            >
              {showAllMethods ? 'Menos métodos' : 'Más métodos'}
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', scrollbarWidth: 'none' }}>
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
                  flex: '0 0 auto',
                  minHeight: '44px',
                  padding: '6px 12px',
                  borderRadius: 'var(--r-pill)',
                  border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                  background: active ? 'var(--accent-bg)' : 'var(--raised)',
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

        {/* Molino / Tipo de café */}
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', margin: '8px 0 6px' }}>Molienda / Molino</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: grinderMode === 'specialty' ? '8px' : '12px' }}>
          {[{ id: 'specialty', label: 'Molino por clicks' }, ...EVERYDAY_GRIND_MODES].map((gm) => {
            const active = grinderMode === gm.id;
            return (
              <button
                key={gm.id}
                type="button"
                aria-pressed={active}
                onClick={() => setGrinderMode(gm.id)}
                style={{
                  minHeight: '44px',
                  padding: '6px 12px',
                  borderRadius: 'var(--r-pill)',
                  border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                  background: active ? 'var(--accent-bg)' : 'var(--fill)',
                  color: active ? 'var(--accent-text)' : 'var(--ink-2)',
                  fontSize: '12px',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer'
                }}
              >
                {gm.label}
              </button>
            );
          })}
        </div>
        {grinderMode === 'specialty' && (
          <select
            className="candy-input"
            aria-label="Seleccionar molino"
            value={grinder}
            onChange={(e) => setGrinder(e.target.value)}
            style={{ margin: '0 0 12px 0', minHeight: '44px', fontSize: '16px', width: '100%' }}
          >
            {GRINDERS.map((g) => (
              <option key={g.id} value={g.id}>{expertMode ? `${g.name} (${g.stepDesc})` : g.name}</option>
            ))}
          </select>
        )}

        {/* Selector Por Tazas vs Manual */}
        <div className="bt-seg" role="radiogroup" aria-label="Modo de volumen" style={{ marginBottom: '12px' }}>
          <button
            type="button"
            role="radio"
            aria-checked={outputMode === 'cups'}
            className={`bt-seg-btn${outputMode === 'cups' ? ' is-active' : ''}`}
            onClick={() => { setOutputMode('cups'); setDoseOverride(null); }}
          >
            {isEspresso ? 'Por shots' : `Por tazas (${CUP_ML} ml)`}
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

        {outputMode === 'cups' ? (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${maxCups}, minmax(0, 1fr))`, gap: '6px', marginBottom: '12px' }}>
            {Array.from({ length: maxCups }, (_, idx) => idx + 1).map((n) => {
              const active = safeCups === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => { setCups(n); setDoseOverride(null); }}
                  style={{
                    minHeight: '46px',
                    borderRadius: 'var(--r-control)',
                    border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                    background: active ? 'var(--accent-bg)' : 'var(--raised)',
                    color: active ? 'var(--accent-text)' : 'var(--ink)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    lineHeight: 1.25
                  }}
                >
                  <span>{isEspresso ? (n === 1 ? '1 shot (Simple)' : '2 shots (Doble)') : `${n} ${n === 1 ? 'taza' : 'tazas'}`}</span>
                  <small style={{ fontSize: '11.5px', opacity: 0.78, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                    {isEspresso ? `${n * 18}g` : (isMoka ? `${n * 120} ml` : `${n * CUP_ML} ml`)}
                  </small>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)', marginBottom: '10px' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Droplet size={14} />
              <span>{isEspresso ? 'Yield objetivo' : 'Agua objetivo'}</span>
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '15px', fontWeight: 700, textAlign: 'right' }}>
                {targetWaterMl} {isEspresso ? 'g' : 'ml'}
              </span>
              <div className="bt-stepper-pill is-inline">
                <button
                  type="button"
                  aria-label="Restar agua"
                  onClick={() => setManualWaterMl(v => Math.max(isEspresso ? 20 : 100, v - (isEspresso ? 4 : 20)))}
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="Sumar agua"
                  onClick={() => setManualWaterMl(v => Math.min(isEspresso ? 90 : 1200, v + (isEspresso ? 4 : 20)))}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Aviso físico de cámara / bypass */}
        {needsBypass && (
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '9px 11px',
            borderRadius: 'var(--r-control)',
            background: 'var(--warn-bg)',
            color: 'var(--warn-text)',
            fontSize: '12px',
            lineHeight: 1.35,
            marginBottom: '10px'
          }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              <strong>{activeMethodObj.label}</strong> tiene cámara de ~{activeMethodObj.chamberMax} ml. La IA diseñará extracción concentrada + <strong>bypass de +{bypassWaterG} ml</strong> de agua caliente al final.
            </span>
          </div>
        )}

        {/* Dosis: Auto (IA optimiza mínimo consumo) o ajuste manual */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Coffee size={14} />
              <span>{doseOverride === null ? 'Dosis mínima (IA)' : 'Dosis manual'}</span>
            </span>
            {doseOverride !== null && (
              <button
                type="button"
                onClick={() => setDoseOverride(null)}
                style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', fontSize: '11px', color: 'var(--accent-text)', fontWeight: 600, cursor: 'pointer' }}
              >
                Volver a Auto (IA)
              </button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '15px', fontWeight: 700, textAlign: 'right', color: doseOverride === null ? 'var(--accent-text)' : 'var(--ink)' }}>
              {doseOverride === null ? (aiRecipe?.dose_in_g ? `${aiRecipe.dose_in_g}g` : 'Auto') : `${doseInG}g`}
            </span>
            <div className="bt-stepper-pill is-inline">
              <button
                type="button"
                aria-label="Restar 0.5g"
                onClick={() => setDoseOverride(Math.max(5, Math.round((doseInG - 0.5) * 10) / 10))}
              >
                −
              </button>
              <button
                type="button"
                aria-label="Sumar 0.5g"
                onClick={() => setDoseOverride(Math.round((doseInG + 0.5) * 10) / 10)}
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Perfil sensorial objetivo (Claridad · Balance · Cuerpo) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginTop: '10px', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)' }}>Perfil de taza</span>
          <div style={{ display: 'inline-flex', gap: '5px' }} role="radiogroup" aria-label="Perfil de taza para la receta IA">
            {[
              { id: 'clarity', label: 'Claridad' },
              { id: 'balanced', label: 'Balance' },
              { id: 'body', label: 'Cuerpo' }
            ].map((opt) => {
              const active = cupStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCupStyle(opt.id)}
                  style={{
                    minHeight: '44px',
                    padding: '0 14px',
                    borderRadius: 'var(--r-pill)',
                    border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                    background: active ? 'var(--accent-bg)' : 'var(--surface)',
                    color: active ? 'var(--accent-text)' : 'var(--ink-muted)',
                    fontSize: '12px',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Temperatura de servicio: Caliente vs Flash Brew (Hielo) */}
        {!isEspresso && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginTop: '8px', padding: '8px 12px', borderRadius: 'var(--r-control)', background: 'var(--fill)' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-2)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Snowflake size={14} style={{ color: brewMode === 'iced' ? 'var(--cryo-text, var(--accent-text))' : 'var(--ink-muted)' }} aria-hidden="true" />
              <span>Servicio</span>
            </span>
            <div style={{ display: 'inline-flex', gap: '5px' }} role="radiogroup" aria-label="Modo de extracción caliente o con hielo">
              {[
                { id: 'hot', label: 'Caliente' },
                { id: 'iced', label: expertMode ? 'Flash Brew (Hielo)' : 'Con hielo' }
              ].map((opt) => {
                const active = brewMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setBrewMode(opt.id)}
                    style={{
                      minHeight: '44px',
                      padding: '0 12px',
                      borderRadius: 'var(--r-pill)',
                      border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                      background: active ? 'var(--accent-bg)' : 'var(--surface)',
                      color: active ? 'var(--accent-text)' : 'var(--ink-muted)',
                      fontSize: '12px',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Recetas de Campeones (12) */}
      <section className="bt-section" style={{ marginBottom: '12px' }}>
        <div className="bt-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
          <h3 className="bt-section-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Trophy size={15} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <span>Recetas de Campeones</span>
          </h3>
          <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)', fontWeight: 700 }}>
            {FAMOUS_RECIPES.length} plantillas
          </span>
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
                  background: isActive ? 'var(--accent-bg)' : 'var(--raised)',
                  color: isActive ? 'var(--accent-text)' : 'var(--ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  maxWidth: '205px'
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
      </section>

      {/* Generate CTA */}
      <button
        type="button"
        disabled={aiLoading}
        onClick={() => handleGenerateRecipe(false)}
        className="barista-btn-primary"
        style={{ width: '100%', minHeight: '48px', fontSize: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: (aiLoading || aiError) ? '8px' : '16px' }}
      >
        {aiLoading ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
        <span>{aiLoading ? 'Calculando receta con IA…' : 'Generar Receta Recomendada (IA)'}</span>
      </button>

      {(aiLoading || aiError) && (
        <div style={{ marginBottom: '16px' }}>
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

      {/* 3. Resultado IA (Hoja editorial continua, elevación tonal sin ruido de bordes) */}
      {aiRecipe && syntheticRecipe && (
        <section ref={resultRef} className="bt-editorial-sheet soft-fade-in" style={{ opacity: aiLoading ? 0.55 : 1, transition: 'opacity 180ms ease' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
            <h3 className="bt-section-title" style={{ margin: 0 }}>Receta Recomendada</h3>
            {expertMode && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {(aiRecipe._localCache || aiRecipe._cache === 'HIT') && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleGenerateRecipe(true)}
                    style={{
                      minHeight: '44px',
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono)',
                      padding: '3px 12px',
                      borderRadius: 'var(--r-pill)',
                      background: 'var(--fill)',
                      color: 'var(--ink-2)',
                      border: '1px solid var(--line)',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    En caché · Recalcular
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
                  {aiRecipe._source === 'barista_fallback' ? 'Motor Barista Local' : (aiRecipe._model || 'Barista IA')}
                </span>
              </div>
            )}
          </div>

          {isRecipeStale && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              padding: '9px 11px',
              borderRadius: 'var(--r-control)',
              background: 'var(--warn-bg)',
              color: 'var(--warn-text)',
              fontSize: '12px',
              lineHeight: 1.35
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flex: '1 1 180px' }}>
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                <span>Cambiaste equipo, volumen o perfil. Recalcula para actualizar dial y vertidos.</span>
              </span>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => handleGenerateRecipe(true)}
                style={{
                  minHeight: '44px',
                  padding: '6px 14px',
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

          {/* Grilla 2x2 tonal sin bordes pesados */}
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
                  : (expertMode ? `Agua · Ratio ${syntheticRecipe.ratio}` : (isEspresso ? 'Extracción (yield)' : 'Agua total'))}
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

          {/* Bloque de Molino (Clicks para Pro, textura visual o pre-molido para cotidiano) */}
          <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
            {grinderMode === 'preground' ? (
              <>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>Café ya molido</div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)', marginTop: '2px' }}>
                  No necesitas ajustar molino · Ideal textura {everydayGrindTexture.label.toLowerCase()} ({everydayGrindTexture.visual})
                </div>
              </>
            ) : grinderMode === 'visual' ? (
              <>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>Molienda recomendada (referencia visual)</div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--accent-text)', marginTop: '2px' }}>
                  {everydayGrindTexture.label} · {everydayGrindTexture.visual}
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    {aiRecipe.active_grinder_dial?.grinder_name || activeGrinderMeta.name}
                  </span>
                  {expertMode && cleanMicrons && (
                    <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-muted)' }}>{cleanMicrons}</span>
                  )}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '15px', fontWeight: 700, color: 'var(--accent-text)', marginTop: '2px' }}>
                  {aiRecipe.active_grinder_dial?.dial || syntheticRecipe.grind}
                </div>
                {!expertMode && (
                  <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)', marginTop: '3px' }}>
                    Textura: {everydayGrindTexture.label} ({everydayGrindTexture.visual})
                  </div>
                )}
              </>
            )}
          </div>

          {/* Estrategia del Barista IA + Perfil de Agua (solo Modo Barista Experto) */}
          {expertMode && (aiRecipe.notes || aiRecipe.water_profile) && (
            <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {aiRecipe.notes && (
                <div style={{ fontSize: '12.5px', color: 'var(--ink-2)', lineHeight: 1.45 }}>
                  <strong style={{ color: 'var(--ink)', fontWeight: 700 }}>Estrategia: </strong>
                  {aiRecipe.notes}
                </div>
              )}
              {expertMode && aiRecipe.water_profile && (
                <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)', lineHeight: 1.35 }}>
                  <strong style={{ color: 'var(--ink-2)', fontWeight: 600 }}>Agua: </strong>
                  {aiRecipe.water_profile}
                </div>
              )}
            </div>
          )}

          {/* Preparación previa (antes de 0:00) */}
          <div style={{ padding: '10px 12px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)', marginBottom: '3px' }}>
              Antes de 0:00 · Preparación ({activeMethodObj.label})
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.4 }}>
              {activeMethodObj.prep}
            </div>
          </div>

          {/* Pasos cronometrados detallados */}
          {Array.isArray(syntheticRecipe.pours) && syntheticRecipe.pours.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {syntheticRecipe.pours.map((p, idx) => {
                const isDry = !p.water_g || Number(p.water_g) <= 0;
                return (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--r-tile)',
                      background: 'var(--fill)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                          {idx + 1}. {p.label || p.title}
                        </span>
                        {p.valve && p.valve !== 'none' && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              padding: '2px 7px',
                              borderRadius: 'var(--r-pill)',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              background: p.valve === 'closed'
                                ? 'var(--valve-closed-bg)'
                                : (p.valve === 'half' ? 'var(--valve-half-bg)' : 'var(--valve-open-bg)'),
                              color: p.valve === 'closed'
                                ? 'var(--valve-closed-text)'
                                : (p.valve === 'half' ? 'var(--valve-half-text)' : 'var(--valve-open-text)')
                            }}
                          >
                            {p.valve === 'closed' ? <Lock size={10} /> : (p.valve === 'half' ? <Zap size={10} /> : <Unlock size={10} />)}
                            <span>{p.valve === 'closed' ? 'Cerrada' : (p.valve === 'half' ? 'Válvula 50%' : 'Abierta')}</span>
                          </span>
                        )}
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '12px', fontWeight: 700, color: 'var(--accent-text)', whiteSpace: 'nowrap' }}>
                        {p.time}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-muted)' }}>
                      {isDry ? (
                        <span>Sin vertido · Acum: {p.total_water_g}g</span>
                      ) : (
                        <span>
                          <strong style={{ color: 'var(--ink)' }}>+{p.water_g}g</strong> → Acum: {p.total_water_g}g
                        </span>
                      )}
                    </div>

                    {p.description && (
                      <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.4, marginTop: '2px' }}>
                        {p.description}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Acción principal clara + secundarias */}
          <button
            type="button"
            onClick={() => setBrewOpen(true)}
            className="barista-btn-primary"
            style={{ width: '100%', minHeight: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '14.5px', fontWeight: 700 }}
          >
            <Play size={17} fill="currentColor" aria-hidden="true" />
            <span>Empezar preparación</span>
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
            <button
              type="button"
              onClick={handleSaveToBitacora}
              disabled={savingHistory}
              className="barista-btn-secondary"
              style={{
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                margin: 0,
                padding: '0 8px',
                fontSize: '12px',
                fontWeight: 600
              }}
            >
              {savingHistory ? <Loader2 size={14} className="spin" /> : savedRecipeId ? <Check size={14} /> : <CheckCircle2 size={14} />}
              <span>{savingHistory ? 'Guardando' : savedRecipeId ? 'Guardada' : 'Historial'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToInventory}
              disabled={savingBatch}
              className="barista-btn-secondary"
              style={{
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                margin: 0,
                padding: '0 8px',
                fontSize: '12px',
                fontWeight: 600
              }}
            >
              {savingBatch ? <Loader2 size={14} className="spin" /> : savedToCava ? <Check size={14} /> : <BookmarkPlus size={14} />}
              <span>{savingBatch ? 'Guardando' : savedToCava ? 'En cafés' : 'Mis cafés'}</span>
            </button>

            <button
              type="button"
              onClick={() => renderExportCard(shareTemplate, stickerTransparent, stickerOrientation, shareIncludeRecipe)}
              className="barista-btn-secondary"
              style={{
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                margin: 0,
                padding: '0 8px',
                fontSize: '12px',
                fontWeight: 600
              }}
            >
              <Share2 size={14} />
              <span>Tarjeta</span>
            </button>
          </div>

          {/* Ajuste rápido post-taza (sensoryTuner — después de probar) */}
          <div style={{
            padding: '12px',
            borderRadius: 'var(--r-tile)',
            background: 'var(--fill)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)' }}>
              <Sliders size={13} aria-hidden="true" />
              <span>¿Cómo quedó la taza? Ajuste rápido</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
              {QUICK_TASTE_PRESETS.map((preset) => {
                const active = quickTasteId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleQuickTaste(preset)}
                    style={{
                      minHeight: '44px',
                      padding: '6px 10px',
                      borderRadius: 'var(--r-pill)',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                      background: active ? 'color-mix(in oklab, var(--accent) 14%, var(--surface))' : 'var(--surface)',
                      color: active ? 'var(--accent-text, var(--ink))' : 'var(--ink)',
                      fontSize: '12px',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            {tunerPreview && (
              <div style={{
                padding: '10px',
                borderRadius: 'var(--r-tile)',
                background: 'var(--surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                    {tunerPreview.newGrindText} · {tunerPreview.newTemp}°C
                  </span>
                  {tunerPreview.diagnosis !== 'balanced' && (
                    <button
                      type="button"
                      className="barista-btn-primary"
                      onClick={handleApplyTuning}
                      style={{ minHeight: '44px', padding: '8px 14px', fontSize: '12px', margin: 0 }}
                    >
                      Aplicar ajuste
                    </button>
                  )}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.4 }}>
                  {tunerPreview.explanation}
                </div>
              </div>
            )}
          </div>
        </section>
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
