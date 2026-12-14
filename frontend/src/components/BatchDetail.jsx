import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { formatLocalDateStr } from '../utils/date';
import { getScaIcon, stripEmojis, getScaColorForNote } from '../utils/scaIcons';
import { Calculator, Scale, Droplet, Thermometer, Gauge, Timer, Coffee, Save, Edit2, Trash2, ArrowLeft, Settings2, X, Edit3, Nfc, Filter, Zap, BookOpen, ListOrdered, Mountain, Play, Share2, Image as ImageIcon, Award, Sparkles, ClipboardCopy, Layers, SlidersHorizontal, Cylinder, Compass, Target, Trophy, Sliders, Lightbulb, Check, Eye, FlaskConical, Snowflake, Star, Link2 } from 'lucide-react';
import { copyToClipboard, copyOrShareImage, shareImageNative, STICKER_HINTS } from '../utils/clipboard';
import { apiUrl, apiFetchJson } from '../utils/api';
import { buildRecipeCacheKey, getCachedRecipe, setCachedRecipe, invalidateBatchRecipes } from '../utils/aiRecipeCache';
import AiBrewLoader from './AiBrewLoader';
import { generateRecipeCardImage, generateCoffeeMenuCardImage, generateCoffeeMenuText, generateCoffeeStickerImage, getPreferredCardFormat, setPreferredCardFormat, normalizeCardStyle, DEFAULT_CARD_STYLE } from '../utils/cardGenerator';
import { FAMOUS_RECIPES } from '../utils/famousRecipes';
import { GRINDERS, getGrinderConfig, scaleGrinderSettingForDose, calculateDoseDeltaMicrons } from '../utils/grinders';
import { getStoredWaterProfile } from '../utils/waterProfiles';
import { groupRackSlots, formatRackPositions, pickNextPullSlot } from '../utils/rackLocation';
import { useSharedTimemoreScale } from '../context/TimemoreScaleContext';
import { getUserBrewProfile } from '../utils/userProfile';

import BatchHeaderCard from './batch/BatchHeaderCard';
import StickerShareModal from './StickerShareModal';
import RecipeParamsGrid from './batch/RecipeParamsGrid';
import GrinderSyncMatrix from './batch/GrinderSyncMatrix';

const BrewGuideModal = lazy(() => import('./BrewGuideModal'));
const BatchRackAssignModal = lazy(() => import('./BatchRackAssignModal'));

const getRoastDotColor = (roast) => {
  const r = String(roast || '').toLowerCase();
  if (r.includes('oscuro') || r.includes('dark') || r.includes('frances') || r.includes('italiano')) {
    return 'var(--ink-muted)';
  }
  if (r.includes('medio') || r.includes('medium')) {
    return 'var(--accent-strong)';
  }
  return 'var(--accent)';
};

const calculateMicrons = (rot, num, click) => {
  const r = parseInt(rot) || 0;
  const n = parseInt(num) || 0;
  const c = parseInt(click) || 0;
  const totalClicks = (r * 90) + (n * 10) + c;
  return Math.round(totalClicks * 8.8);
};


function methodFamilyKey(name) {
  const m = String(name || '').toLowerCase();
  if (m.includes('pulsar')) return 'pulsar';
  if (m.includes('switch')) return 'switch';
  if (m.includes('kalita')) return 'kalita';
  if (m.includes('origami')) return 'origami';
  if (m.includes('aeropress go') || (m.includes('aero') && m.includes('go'))) return 'aeropress_go';
  if (m.includes('aero')) return 'aeropress';
  if (m.includes('chemex')) return 'chemex';
  if (m.includes('prensa') || m.includes('french')) return 'french_press';
  if (m.includes('espresso') || m.includes('expresso')) return 'espresso';
  if (m.includes('v60')) return 'v60';
  return m.trim();
}

export default function BatchDetail({ batchId, batches = [], currentUser, expertMode = false, onRequireAuth, prefillRecipe, initialRecipeId = null, autoStartBrew = false, onAutoStartHandled, consumedFromRack = null, onConsumeHandled, onUndoRecipe, onBack, onSubtractDose, onSaveRecipe, onDeleteBatch, onEditBatch, onRefreshBatches, showToast }) {
  const [batch, setBatch] = useState(null);
  const [doseAlreadyConsumed, setDoseAlreadyConsumed] = useState(() => Boolean(consumedFromRack));
  const [showRackAssignModal, setShowRackAssignModal] = useState(false);
  const [selectedPullRackId, setSelectedPullRackId] = useState(null);
  const [showProGrinder, setShowProGrinder] = useState(false);
  const brewFormRef = useRef(null);
  const scale = useSharedTimemoreScale();

  useEffect(() => {
    if (consumedFromRack) {
      setDoseAlreadyConsumed(true);
    }
  }, [consumedFromRack]);

  const isAdminOwner = Boolean(currentUser && currentUser.is_owner);

  const isOwner = Boolean(
    currentUser && (
      isAdminOwner ||
      (batch?.user_id != null && batch?.user_id !== '' && currentUser.id === batch.user_id)
    )
  );

  useEffect(() => {
    if (!batch || batch.error || !isOwner) return;
    const isNewBrew = window.location.search.includes('action=new_brew');
    if (isNewBrew && brewFormRef.current) {
      setTimeout(() => {
        if (brewFormRef.current) {
          brewFormRef.current.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
        }
        if (window.location.search.includes('action=new_brew')) {
          const cleanUrl = `${window.location.pathname}?batch=${encodeURIComponent(batch.id)}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      }, 250);
    }
  }, [batchId, batch?.id, isOwner]);

  // iOS Safari -> Sideloaded Capacitor App deep link (beantag://batch/<id>)
  const isIosBrowser = typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
  const [autoOpenApp, setAutoOpenApp] = useState(() => {
    try { return localStorage.getItem('beantag-auto-open-app') === '1'; } catch { return false; }
  });
  const [showManualLog, setShowManualLog] = useState(false);
  const [showNfcPanel, setShowNfcPanel] = useState(false);
  const [appliedAiPours, setAppliedAiPours] = useState(null);
  const [dialInBadge, setDialInBadge] = useState(() => {
    try {
      const raw = localStorage.getItem(`beantag-dialin-badge-${batchId}`);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });

  const applyGrindTextToActive = (gText) => {
    if (!gText) return;
    const str = String(gText);
    const jmaxMatch = str.match(/(\d+)\.(\d+)\.(\d+)/);
    if (grinderType === 'jmax' && jmaxMatch) {
      const rot = parseInt(jmaxMatch[1], 10);
      const num = parseInt(jmaxMatch[2], 10);
      const click = parseInt(jmaxMatch[3], 10);
      setJmaxRot(rot); setJmaxNum(num); setJmaxClick(click);
      updateManualGrinder('jmax', { rot, num, click });
      return;
    }
    if (grinderType === 'k_ultra') {
      const kClean = str.replace(/^.*?(?:1Zpresso\s*)?K-Ultra:?\s*/i, '');
      const kDot = kClean.match(/(\d+\.\d+)/);
      const kClicks = kClean.match(/(\d+(?:\.\d+)?)\s*clics?/i);
      const kInt = kClean.match(/(\d+)/);
      const kVal = kDot ? parseFloat(kDot[1]) : (kClicks ? parseFloat(kClicks[1]) / 10 : (kInt ? (parseInt(kInt[1], 10) > 15 ? parseInt(kInt[1], 10) / 10 : parseInt(kInt[1], 10)) : NaN));
      if (Number.isFinite(kVal)) { setKUltraDial(kVal); updateManualGrinder('k_ultra', kVal); }
      return;
    }
    if (grinderType === 'ode_gen2') {
      const odeClean = str.replace(/^.*?(?:(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:?\s*(?:Ajuste\s*)?|Ajuste\s*)/i, '');
      const odeMatch = odeClean.match(/(\d+(?:\.\d+)?)/);
      const odeVal = odeMatch ? parseFloat(odeMatch[1]) : NaN;
      if (Number.isFinite(odeVal)) { setOdeDial(odeVal); updateManualGrinder('ode_gen2', odeVal); }
      return;
    }
    if (grinderType === 'baratza') {
      const barClean = str.replace(/^.*?(?:Baratza(?:\s*(?:Encore|ESP))?:?\s*)?(?:ESP\s*)?(?:Ajuste\s*)?/i, '');
      const barMatch = barClean.match(/(\d+)/) || str.match(/(\d+)/);
      if (barMatch) { const c = Math.round(parseFloat(barMatch[1])); setBaratzaStep(c); updateManualGrinder('baratza', c); }
      return;
    }
    const numMatch = str.match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return;
    const val = parseFloat(numMatch[1]);
    if (grinderType === 'comandante') { const c = Math.round(val); setComandanteClicks(c); updateManualGrinder('comandante', c); }
    else if (grinderType === 'femobook') { const c = Math.round(val); setFemobookClicks(c); updateManualGrinder('femobook', c); }
    else if (grinderType === 'kingrinder') { const c = Math.round(val); setKingrinderClicks(c); updateManualGrinder('kingrinder', c); }
    else if (grinderType === 'timemore') { const c = Math.round(val); setTimemoreClicks(c); updateManualGrinder('timemore', c); }
  };

  const dismissDialInBadge = () => {
    setDialInBadge(null);
    try { localStorage.removeItem(`beantag-dialin-badge-${batch?.id || batchId}`); } catch {}
  };

  const revertDialInBadge = () => {
    if (!dialInBadge) return;
    if (dialInBadge.prevTemp) setWaterTemp(parseInt(dialInBadge.prevTemp, 10) || 93);
    if (dialInBadge.prevGrind) applyGrindTextToActive(dialInBadge.prevGrind);
    dismissDialInBadge();
    if (showToast) showToast('Se restauraron los parámetros anteriores.', { type: 'info' });
  };

  const activeBatchIdForDeepLink = batch?.id || batchId;
  const appDeepLinkUrl = activeBatchIdForDeepLink
    ? `beantag://batch/${encodeURIComponent(activeBatchIdForDeepLink)}`
    : '';

  const handleCopyDeepLink = async () => {
    if (!appDeepLinkUrl) return;
    const ok = await copyToClipboard(appDeepLinkUrl);
    if (showToast) {
      showToast(
        ok
          ? 'Enlace directo beantag:// copiado. Pégalo en Apple Atajos → Automatización → NFC.'
          : appDeepLinkUrl,
        { type: ok ? 'success' : 'info', duration: 4000 }
      );
    }
  };

  const toggleAutoOpenApp = (checked) => {
    setAutoOpenApp(checked);
    try {
      if (checked) localStorage.setItem('beantag-auto-open-app', '1');
      else localStorage.removeItem('beantag-auto-open-app');
    } catch { /* ignore storage errors */ }
  };

  useEffect(() => {
    if (!currentUser || !isIosBrowser || !autoOpenApp || !activeBatchIdForDeepLink) return;
    const key = `beantag-auto-opened-${activeBatchIdForDeepLink}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* ignore */ }
    window.location.href = `beantag://batch/${encodeURIComponent(activeBatchIdForDeepLink)}`;
  }, [isIosBrowser, autoOpenApp, activeBatchIdForDeepLink]);
  
  // Form fields (Default from user brew profile or V60)
  const [method, setMethod] = useState(() => getUserBrewProfile().method || 'V60 (Filtrado)');
  
  // Grinder Selector State (8 Supported Grinders)
  const [grinderType, setGrinderType] = useState(() => localStorage.getItem('default-grinder') || 'jmax');
  
  // 1Zpresso J-Max Steppers (Default: 2.2.5)
  const [jmaxRot, setJmaxRot] = useState(2);
  const [jmaxNum, setJmaxNum] = useState(2);
  const [jmaxClick, setJmaxClick] = useState(5);

  // 1Zpresso K-Ultra Dial (1.0 - 15.0, default 9.0)
  const [kUltraDial, setKUltraDial] = useState(9.0);

  // Fellow Ode Gen 2 Setting (1.0 - 11.0, default 5.0)
  const [odeDial, setOdeDial] = useState(5.0);

  // Femobook A2 State (0 - 120 clicks, default 60 = 1.5 Rot.)
  const [femobookClicks, setFemobookClicks] = useState(60);

  // Comandante C40 State (0 - 45 clicks, default 24)
  const [comandanteClicks, setComandanteClicks] = useState(24);

  // Kingrinder K6 State (0 - 180 clicks, default 90 = 1.5 Rot.)
  const [kingrinderClicks, setKingrinderClicks] = useState(90);

  // Timemore C2/C3 State (6 - 36 clicks, default 18)
  const [timemoreClicks, setTimemoreClicks] = useState(18);

  // Baratza Encore/ESP State (1 - 40 steps, default 15)
  const [baratzaStep, setBaratzaStep] = useState(15);
  
  // Smart Ratio (Default: 16.67 for ~300g water with 18g dose)
  const [ratioVal, setRatioVal] = useState(16.67);

  // Advanced Coffee Fields (Default: 18.0g for Pulsar Mini)
  const [doseInG, setDoseInG] = useState(18.0);
  const baseDoseRef = useRef(18.0);
  const baseGrinderRef = useRef({
    jmax: { rot: 2, num: 2, click: 5 },
    k_ultra: 9.0,
    ode_gen2: 5.0,
    femobook: 60,
    comandante: 24,
    kingrinder: 90,
    timemore: 18,
    baratza: 15
  });
  const [doseAdjustmentFeedback, setDoseAdjustmentFeedback] = useState(null);
  const [doseOutG, setDoseOutG] = useState(36.0);
  const [waterTemp, setWaterTemp] = useState(93);
  const [espressoPressure, setEspressoPressure] = useState(9);
  const [espressoPreinfusion, setEspressoPreinfusion] = useState(5);

  // Form input state for brew time
  const [brewTime, setBrewTime] = useState('2:30 min');

  // Sensory Evaluation States (Improvement 5)
  const [sensoryBalance, setSensoryBalance] = useState('Dulce');
  const [sensoryBody, setSensoryBody] = useState('Medio');
  const [sensoryExtraction, setSensoryExtraction] = useState('En Punto');
  const [notes, setNotes] = useState('');

  // Interactive Barista Brew Guide Modal States
  const [isBrewGuideOpen, setIsBrewGuideOpen] = useState(false);
  const [activeBrewRecipe, setActiveBrewRecipe] = useState(null);

  // Main Tab Navigation State ('brew' | 'history' | 'tools')
  

  // Recipe History View Mode ('timeline' | 'cards')


  // Share / Export Card States
  const [shareImage, setShareImage] = useState(null);
  const [shareScope, setShareScope] = useState('sticker'); // sticker over a photo (default) | 'single' | 'menu'
  const [stickerTransparent, setStickerTransparent] = useState(false);
  const [stickerOrientation, setStickerOrientation] = useState('horizontal'); // 'horizontal' | 'vertical'
  const [shareIncludeRecipe, setShareIncludeRecipe] = useState(false); // Default to bean-only for batch detail
  const [shareTemplate, setShareTemplate] = useState(() => {
    try {
      const pref = localStorage.getItem('beantag-share-style');
      return normalizeCardStyle(pref);
    } catch (e) {
      return DEFAULT_CARD_STYLE;
    }
  });
  const [shareStatus, setShareStatus] = useState('');
  const shareSeqRef = useRef(0);

  const handleShareBatchCard = async (incRecipe = shareIncludeRecipe, templ = shareTemplate, scope = shareScope, transparent = stickerTransparent, orientation = stickerOrientation) => {
    if (!batch) return;
    const seq = ++shareSeqRef.current;
    setShareScope(scope);
    setShareStatus('Generando imagen...');

    // Construct recipe/batch object with full telemetry & terroir
    const activePours = (aiRecommendation && aiRecommendation.pours && aiRecommendation.pours.length > 0)
      ? aiRecommendation.pours
      : (batch?.recipes && batch.recipes.length > 0 && batch.recipes[0].pours ? batch.recipes[0].pours : undefined);

    const parsedDose = parseFloat(doseInG) || 15;
    const parsedRatio = parseFloat(ratioVal) || 16;

    const syntheticRecipe = {
      ...batch,
      id: batch.id,
      batch_name: batch.name,
      batch_roaster: batch.roaster,
      batch_producer: batch.producer,
      batch_origin: batch.origin,
      batch_altitude: batch.altitude,
      batch_variety: batch.variety,
      batch_process: batch.process,
      batch_roast_date: batch.roast_date,
      batch_roaster_notes: batch.roaster_notes,
      method: method || 'V60 (Filtrado)',
      dose_in_g: doseInG,
      water_total_g: Math.round(parsedDose * parsedRatio),
      ratio: `1:${ratioVal}`,
      grinder_id: grinderType,
      grind: getGrindString(),
      temperature: `${waterTemp}°C`,
      brew_time: brewTime || '2:30 min',
      sensory_balance: incRecipe ? sensoryBalance : batch.sensory_balance,
      sensory_body: incRecipe ? sensoryBody : batch.sensory_body,
      sensory_extraction: incRecipe ? sensoryExtraction : batch.sensory_extraction,
      notes: notes,
      pours: activePours,
      created_at: new Date().toISOString()
    };

    if (scope === 'sticker') {
      try {
        const dataUrl = await generateCoffeeStickerImage(syntheticRecipe, { template: templ, transparent, orientation, includeRecipe: incRecipe });
        if (seq !== shareSeqRef.current) return;
        setShareImage(dataUrl);
        setShareTemplate(templ);
        setShareIncludeRecipe(incRecipe);
        setShareStatus('Sticker Story generado con éxito');
      } catch (err) {
        if (seq !== shareSeqRef.current) return;
        console.error("Sticker generation error:", err);
        setShareStatus('Error: ' + err.message);
      }
      return;
    }

    if (scope === 'menu') {
      const targetList = Array.isArray(batches) && batches.length > 0 ? batches : [batch];
      try {
        const dataUrl = await generateCoffeeMenuCardImage(targetList, templ);
        if (seq !== shareSeqRef.current) return;
        setShareImage(dataUrl);
        setShareTemplate(templ);
        setShareStatus('Carta de cafés generada con éxito');
      } catch (err) {
        if (seq !== shareSeqRef.current) return;
        console.error("Menu card generation error:", err);
        setShareStatus('Error: ' + err.message);
      }
      return;
    }

    try {
      const dataUrl = await generateRecipeCardImage(syntheticRecipe, templ, incRecipe);
      if (seq !== shareSeqRef.current) return;
      setShareImage(dataUrl);
      setShareTemplate(templ);
      setShareIncludeRecipe(incRecipe);
      setShareStatus('Ticket generado con éxito');
    } catch (err) {
      if (seq !== shareSeqRef.current) return;
      console.error("Card generation error:", err);
      setShareStatus('Error: ' + err.message);
    }
  };

  const handleCopyShareText = async () => {
    if (shareScope === 'menu') {
      const targetList = Array.isArray(batches) && batches.length > 0 ? batches : [batch];
      const text = generateCoffeeMenuText(targetList);
      const success = await copyToClipboard(text);
      if (success) {
        setShareStatus('¡Carta de cafés copiada al portapapeles!');
        if (showToast) showToast('Carta de cafés copiada en formato texto.', { type: 'success' });
      }
    } else {
      const text = `☕ *${batch.name}* (${batch.roaster || 'Specialty'})\n` +
        `🌍 ${batch.origin || 'Origen'} • ${batch.altitude || ''}\n` +
        `🌾 ${batch.variety || ''} • Proceso: ${batch.process || 'Lavado'}\n` +
        `✨ Notas: ${batch.roaster_notes || 'Café de Especialidad'}\n` +
        (shareIncludeRecipe ? `\n🧾 *Receta:* ${method} • Dosis: ${doseInG}g • Ratio 1:${ratioVal} • Molienda: ${getGrindString()} • Temp: ${waterTemp}°C` : '');
      const success = await copyToClipboard(text);
      if (success) {
        setShareStatus('Ficha copiada al portapapeles');
        if (showToast) showToast('Ficha copiada.', { type: 'success' });
      }
    }
  };

  const handleNativeShare = async () => {
    if (!shareImage || !batch) return;
    setShareStatus('Compartiendo...');

    const safeName = (batch.name || 'cafe').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = shareScope === 'menu'
      ? `Carta_Cafes_BeanTag_${Date.now()}.png`
      : `${safeName}_ficha.png`;
    const title = shareScope === 'menu' ? 'Carta de Cafés • BeanTag' : `Ficha de ${batch.name || 'BeanTag'}`;

    try {
      const how = await shareImageNative(shareImage, { filename, title });
      if (how === 'cancelled') {
        setShareStatus('Compartido cancelado.');
      } else if (how === 'shared') {
        setShareStatus(STICKER_HINTS.shared);
      } else {
        setShareStatus(STICKER_HINTS.downloaded);
      }
    } catch (err) {
      setShareStatus('No se pudo compartir: ' + (err.message || err));
    }
  };

  // AI Recommendation States
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiRecommendation, setAiRecommendation] = useState(null);
  const [cupStyle, setCupStyle] = useState('balanced'); // 'clarity' | 'balanced' | 'body'
  const [brewMode, setBrewMode] = useState('hot'); // 'hot' | 'iced'
  const [showRecipeList, setShowRecipeList] = useState(false);
  const [favBusyId, setFavBusyId] = useState(null);
  const aiAbortRef = useRef(null);

  useEffect(() => () => {
    if (aiAbortRef.current) aiAbortRef.current.abort();
  }, [batchId]);

  const handleToggleFavoriteRecipe = async (recipeId) => {
    if (!isOwner || !recipeId) return;
    const token = localStorage.getItem('beantag-token');
    if (!token) return;
    setFavBusyId(recipeId);
    try {
      const res = await fetch(apiUrl(`api/recipes/${recipeId}/favorite`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo marcar la receta oficial');
      setBatch(prev => {
        if (!prev || !Array.isArray(prev.recipes)) return prev;
        const updated = prev.recipes.map(r => ({
          ...r,
          is_favorite: data.is_favorite ? (r.id === recipeId ? 1 : 0) : (r.id === recipeId ? 0 : r.is_favorite)
        }));
        updated.sort((a, b) => (b.is_favorite ? 1 : 0) - (a.is_favorite ? 1 : 0) || new Date(b.created_at) - new Date(a.created_at));
        return { ...prev, recipes: updated };
      });
      if (onRefreshBatches) onRefreshBatches();
      if (showToast) {
        showToast(data.is_favorite ? 'Receta fijada como Oficial del lote.' : 'Receta quitada de Oficial.', { type: 'success', duration: 2200 });
      }
    } catch (err) {
      if (showToast) showToast(err.message || 'Error al actualizar favorita', { type: 'error' });
    } finally {
      setFavBusyId(null);
    }
  };

  const handleCancelAiRecommend = () => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    setAiLoading(false);
  };

  const handleAiRecommend = async (overrideStyle = null, overrideMode = null, forceRefresh = false) => {
    if (!batch) return;
    const styleToUse = typeof overrideStyle === 'string' ? overrideStyle : cupStyle;
    const modeToUse = typeof overrideMode === 'string' ? overrideMode : brewMode;
    const effectiveMode = method === 'Espresso' ? 'hot' : modeToUse;
    const activeGrinder = grinderType || localStorage.getItem('default-grinder') || 'jmax';
    const waterProfileId = getStoredWaterProfile();

    const cacheKey = buildRecipeCacheKey({
      batchId: batch.id,
      beanName: batch.name,
      origin: batch.origin,
      roast: batch.roast_level,
      process: batch.process,
      method,
      grinder: activeGrinder,
      dose: doseInG,
      cupStyle: styleToUse,
      brewMode: effectiveMode,
      waterProfile: waterProfileId
    });

    if (!forceRefresh) {
      const cached = getCachedRecipe(cacheKey);
      if (cached) {
        setAiError('');
        setAiRecommendation(cached);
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

    const headers = {
      'Content-Type': 'application/json',
      ...(rawGroqModel ? { 'x-groq-model': rawGroqModel } : {}),
      ...(groqKey ? { 'x-groq-key': groqKey } : {}),
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };

    try {
      const data = await apiFetchJson('api/recommend-recipe', {
        method: 'POST',
        headers,
        signal: controller.signal,
        timeoutMs: 16000,
        retries: 1,
        body: {
          batch_id: batch.id,
          batch_name: batch.name,
          origin: batch.origin,
          producer: batch.producer,
          variety: batch.variety,
          process: batch.process,
          altitude: batch.altitude,
          roast_level: batch.roast_level,
          roaster_notes: batch.roaster_notes || batch.notes || '',
          roast_date: batch.roast_date,
          freeze_date: batch.freeze_date,
          sca_score: batch.sca_score,
          method,
          dose_in_g: doseInG,
          cup_style: styleToUse,
          brew_mode: effectiveMode,
          water_profile_id: waterProfileId,
          grinder: activeGrinder,
          force_refresh: Boolean(forceRefresh)
        }
      });
      if (controller.signal.aborted) return;
      setCachedRecipe(cacheKey, data, batch.id);
      setAiRecommendation(data);
    } catch (err) {
      if (err?.isAbort) return;
      const msg = err?.message || 'No se pudo obtener la recomendación IA.';
      setAiError(msg);
      if (showToast) showToast('Error al obtener receta de IA: ' + msg, { type: 'error', duration: 3500 });
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const handleApplyAiRecipe = () => {
    if (!aiRecommendation) return;
    
    const recMethod = aiRecommendation.method.toLowerCase();
    if (recMethod.includes('switch')) {
      setMethod('Hario Switch');
    } else if (recMethod.includes('kalita')) {
      setMethod('Kalita Wave');
    } else if (recMethod.includes('origami')) {
      setMethod('Origami');
    } else if (recMethod.includes('chemex')) {
      setMethod('Chemex');
    } else if (recMethod.includes('moka')) {
      setMethod('Moka Italiana');
    } else if (recMethod.includes('goteo') || recMethod.includes('drip')) {
      setMethod('Cafetera de Goteo');
    } else if (recMethod.includes('v60') || recMethod.includes('filtrado')) {
      setMethod('V60 (Filtrado)');
    } else if (recMethod.includes('espresso') || recMethod.includes('expresso')) {
      setMethod('Espresso');
    } else if (recMethod.includes('go')) {
      setMethod('AeroPress Go');
    } else if (recMethod.includes('aero') || recMethod.includes('press')) {
      setMethod('AeroPress');
    } else if (recMethod.includes('prensa') || recMethod.includes('francesa')) {
      setMethod('Prensa Francesa');
    } else if (recMethod.includes('pulsar')) {
      setMethod('NextLevel Pulsar Mini');
    }

    if (aiRecommendation.ratio && aiRecommendation.ratio.includes('1:')) {
      const ratioMatch = aiRecommendation.ratio.match(/1:([0-9.]+)/);
      if (ratioMatch) {
        setRatioVal(parseFloat(ratioMatch[1]) || 15.0);
      }
    }

    if (aiRecommendation.temperature) {
      setWaterTemp(parseInt(aiRecommendation.temperature) || 93);
    }

    if (aiRecommendation.brew_time) {
      setBrewTime(aiRecommendation.brew_time);
    }

    // Extract J-Max
    if (aiRecommendation.jmax_rot !== undefined && aiRecommendation.jmax_rot !== null) {
      setJmaxRot(parseInt(aiRecommendation.jmax_rot) || 0);
    }
    if (aiRecommendation.jmax_num !== undefined && aiRecommendation.jmax_num !== null) {
      setJmaxNum(parseInt(aiRecommendation.jmax_num) || 0);
    }
    if (aiRecommendation.jmax_click !== undefined && aiRecommendation.jmax_click !== null) {
      setJmaxClick(parseInt(aiRecommendation.jmax_click) || 0);
    }

    // Extract K-Ultra dial
    if (aiRecommendation.grinders?.k_ultra) {
      const match = String(aiRecommendation.grinders.k_ultra).match(/(\d+(?:\.\d+)?)/);
      if (match) setKUltraDial(parseFloat(match[1]) || 9.0);
    }

    // Extract Ode Gen 2 dial
    if (aiRecommendation.grinders?.ode_gen2) {
      const odeClean = String(aiRecommendation.grinders.ode_gen2).replace(/^.*?(?:(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:?\s*(?:Ajuste\s*)?|Ajuste\s*)/i, '');
      const match = odeClean.match(/(\d+(?:\.\d+)?)/);
      if (match) setOdeDial(parseFloat(match[1]) || 5.0);
    }

    // Extract Femobook A2 clicks
    const femoVal = aiRecommendation.grinders?.femobook_a2 || aiRecommendation.grinders?.femobook;
    if (femoVal) {
      const match = String(femoVal).match(/(\d+)\s*clic/i) || String(femoVal).match(/(\d+)/);
      if (match) setFemobookClicks(parseInt(match[1]) || 60);
    }

    // Extract Comandante clicks
    if (aiRecommendation.grinders?.comandante) {
      const match = String(aiRecommendation.grinders.comandante).match(/(\d+)/);
      if (match) setComandanteClicks(parseInt(match[1]) || 24);
    }

    // Extract Kingrinder K6 clicks
    const kingVal = aiRecommendation.grinders?.kingrinder_k6 || aiRecommendation.grinders?.kingrinder;
    if (kingVal) {
      const match = String(kingVal).match(/(\d+)\s*clic/i) || String(kingVal).match(/(\d+)/);
      if (match) setKingrinderClicks(parseInt(match[1]) || 90);
    }

    // Extract Timemore clicks
    if (aiRecommendation.grinders?.timemore) {
      const match = String(aiRecommendation.grinders.timemore).match(/(\d+)\s*clic/i) || String(aiRecommendation.grinders.timemore).match(/(\d+)/);
      if (match) setTimemoreClicks(parseInt(match[1]) || 18);
    }

    // Extract Baratza step
    if (aiRecommendation.grinders?.baratza) {
      const barClean = String(aiRecommendation.grinders.baratza).replace(/^.*?(?:Baratza(?:\s*(?:Encore|ESP))?:?\s*)?(?:ESP\s*)?(?:Ajuste\s*)?/i, '');
      const match = barClean.match(/(\d+)/) || String(aiRecommendation.grinders.baratza).match(/(\d+)/);
      if (match) setBaratzaStep(parseInt(match[1], 10) || 15);
    }

    // Switch active grinder view if recommended
    if (aiRecommendation.active_grinder_dial?.grinder_id) {
      const gId = aiRecommendation.active_grinder_dial.grinder_id;
      if (gId === 'femobook_a2' || gId === 'femobook') setGrinderType('femobook');
      else if (gId === 'kingrinder_k6' || gId === 'kingrinder') setGrinderType('kingrinder');
      else if (GRINDERS.some(g => g.id === gId)) setGrinderType(gId);
    }

    if (aiRecommendation.notes) {
      setNotes(prev => {
        const cleanPrev = prev.replace(/\[Receta IA:.*?\]/g, '').trim();
        let runningW = 0;
        const pourSummary = aiRecommendation.pours && aiRecommendation.pours.length > 0 
          ? ` | Vertidos: ${aiRecommendation.pours.map(p => {
              const stepW = parseFloat(p.water_g || p.water) || 0;
              const totalW = p.total_water_g !== undefined ? parseFloat(p.total_water_g) : (runningW + stepW);
              runningW = totalW;
              return `${p.label} (+${stepW}g → Acum: ${totalW}g)`;
            }).join(' → ')}`
          : '';
        return `[Receta IA: ${aiRecommendation.notes}${pourSummary}] ${cleanPrev}`.trim();
      });
    }

    baseDoseRef.current = doseInG;
    baseGrinderRef.current = {
      jmax: {
        rot: aiRecommendation.jmax_rot !== undefined ? (parseInt(aiRecommendation.jmax_rot) || 0) : jmaxRot,
        num: aiRecommendation.jmax_num !== undefined ? (parseInt(aiRecommendation.jmax_num) || 0) : jmaxNum,
        click: aiRecommendation.jmax_click !== undefined ? (parseInt(aiRecommendation.jmax_click) || 0) : jmaxClick
      },
      k_ultra: aiRecommendation.grinders?.k_ultra ? (parseFloat(String(aiRecommendation.grinders.k_ultra).replace(/^.*?(?:1Zpresso\s*)?K-Ultra:?\s*/i, '').match(/(\d+(?:\.\d+)?)/)?.[1]) || kUltraDial) : kUltraDial,
      ode_gen2: aiRecommendation.grinders?.ode_gen2 ? (parseFloat(String(aiRecommendation.grinders.ode_gen2).replace(/^.*?(?:(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:?\s*(?:Ajuste\s*)?|Ajuste\s*)/i, '').match(/(\d+(?:\.\d+)?)/)?.[1]) || odeDial) : odeDial,
      femobook: femoVal ? (parseInt(String(femoVal).match(/(\d+)/)?.[1]) || femobookClicks) : femobookClicks,
      comandante: aiRecommendation.grinders?.comandante ? (parseInt(String(aiRecommendation.grinders.comandante).match(/(\d+)/)?.[1]) || comandanteClicks) : comandanteClicks,
      kingrinder: kingVal ? (parseInt(String(kingVal).match(/(\d+)/)?.[1]) || kingrinderClicks) : kingrinderClicks,
      timemore: aiRecommendation.grinders?.timemore ? (parseInt(String(aiRecommendation.grinders.timemore).match(/(\d+)/)?.[1]) || timemoreClicks) : timemoreClicks,
      baratza: aiRecommendation.grinders?.baratza ? (parseInt(String(aiRecommendation.grinders.baratza).replace(/^.*?(?:Baratza(?:\s*(?:Encore|ESP))?:?\s*)?(?:ESP\s*)?(?:Ajuste\s*)?/i, '').match(/(\d+)/)?.[1]) || baratzaStep) : baratzaStep
    };
    setDoseAdjustmentFeedback(null);

    if (Array.isArray(aiRecommendation.pours) && aiRecommendation.pours.length > 0) {
      setAppliedAiPours({ method: aiRecommendation.method || method, pours: aiRecommendation.pours });
    }
    setAiRecommendation(null);
    if (showToast) showToast('Receta IA aplicada al formulario (pasos guardados para el cronómetro).', { type: 'success', duration: 2800 });
  };

  const [selectedFamousRecipe, setSelectedFamousRecipe] = useState(null);

  const handleApplyFamousRecipe = (famous) => {
    setMethod(famous.method);
    const effectiveDose = famous.defaultDose || (famous.method === 'NextLevel Pulsar Mini' ? 18 : doseInG);
    if (famous.defaultDose || famous.method === 'NextLevel Pulsar Mini') {
      setDoseInG(effectiveDose);
    }
    baseDoseRef.current = effectiveDose;

    const famousFemo = famous.grinderSettings?.femobook?.clicks ?? famous.grinderSettings?.femobook_a2?.clicks ?? femobookClicks;
    const famousComandante = famous.grinderSettings?.comandante?.clicks ?? comandanteClicks;
    const famousKUltra = famous.grinderSettings?.k_ultra?.dial ?? famous.grinderSettings?.k_ultra?.clicks ?? kUltraDial;
    const famousOde = famous.grinderSettings?.ode_gen2?.dial ?? odeDial;
    const famousKing = famous.grinderSettings?.kingrinder?.clicks ?? famous.grinderSettings?.kingrinder_k6?.clicks ?? kingrinderClicks;
    const famousTimemore = famous.grinderSettings?.timemore?.clicks ?? timemoreClicks;
    const famousBaratza = famous.grinderSettings?.baratza?.step ?? famous.grinderSettings?.baratza?.clicks ?? baratzaStep;

    baseGrinderRef.current = {
      jmax: famous.grinderSettings?.jmax ? { ...famous.grinderSettings.jmax } : { rot: jmaxRot, num: jmaxNum, click: jmaxClick },
      femobook: famousFemo,
      comandante: famousComandante,
      k_ultra: famousKUltra,
      ode_gen2: famousOde,
      kingrinder: famousKing,
      timemore: famousTimemore,
      baratza: famousBaratza
    };
    setDoseAdjustmentFeedback(null);
    if (famous.ratioVal) setRatioVal(famous.ratioVal);
    else if (famous.method === 'NextLevel Pulsar Mini') setRatioVal(16.67);
    if (famous.temperature) setWaterTemp(famous.temperature);
    if (famous.brewTime) setBrewTime(famous.brewTime);

    if (famous.grinderSettings?.jmax) {
      setJmaxRot(famous.grinderSettings.jmax.rot ?? 0);
      setJmaxNum(famous.grinderSettings.jmax.num ?? 0);
      setJmaxClick(famous.grinderSettings.jmax.click ?? 0);
    }
    if (famous.grinderSettings?.femobook || famous.grinderSettings?.femobook_a2) {
      setFemobookClicks(famousFemo);
    }
    if (famous.grinderSettings?.comandante) {
      setComandanteClicks(famousComandante);
    }
    if (famous.grinderSettings?.k_ultra) {
      setKUltraDial(famousKUltra);
    }
    if (famous.grinderSettings?.ode_gen2) {
      setOdeDial(famousOde);
    }
    if (famous.grinderSettings?.kingrinder || famous.grinderSettings?.kingrinder_k6) {
      setKingrinderClicks(famousKing);
    }
    if (famous.grinderSettings?.timemore) {
      setTimemoreClicks(famousTimemore);
    }
    if (famous.grinderSettings?.baratza) {
      setBaratzaStep(famousBaratza);
    }

    const calculatedPours = famous.calculatePours ? famous.calculatePours(effectiveDose) : [];
    let runningFamousW = 0;
    const pourSummary = calculatedPours.length > 0 
      ? ` | Vertidos: ${calculatedPours.map(p => {
          const stepW = parseFloat(p.water_g) || 0;
          const totalW = p.total_water_g !== undefined ? parseFloat(p.total_water_g) : (runningFamousW + stepW);
          runningFamousW = totalW;
          return `${p.label} (+${stepW}g → Acum: ${totalW}g)`;
        }).join(' → ')}`
      : '';
    
    setNotes(prev => {
      const clean = prev.replace(/\[Receta.*?:.*?\]/g, '').trim();
      return `[${famous.name} (${famous.author}): ${famous.notes}${pourSummary}] ${clean}`.trim();
    });

    // Populate interactive assistance card so barista can follow live timings, pours and grind
    setAiRecommendation({
      method: famous.method,
      ratio: famous.ratio,
      water_total_g: Math.round(effectiveDose * (famous.ratioVal || 15)),
      temperature: famous.temperature,
      brew_time: famous.brewTime,
      grind: famous.grind,
      grind_microns: `${famous.grindMicrons} µm`,
      jmax_rot: famous.grinderSettings?.jmax?.rot,
      jmax_num: famous.grinderSettings?.jmax?.num,
      jmax_click: famous.grinderSettings?.jmax?.click,
      grinders: {
        jmax: famous.grinderSettings?.jmax?.text || (famous.grinderSettings?.jmax ? `${famous.grinderSettings.jmax.rot}.${famous.grinderSettings.jmax.num}.${famous.grinderSettings.jmax.click}` : undefined),
        k_ultra: famous.grinderSettings?.k_ultra?.text,
        ode_gen2: famous.grinderSettings?.ode_gen2?.text,
        comandante: famous.grinderSettings?.comandante?.text,
        femobook_a2: famous.grinderSettings?.femobook_a2?.text || famous.grinderSettings?.femobook?.text,
        kingrinder_k6: famous.grinderSettings?.kingrinder_k6?.text || famous.grinderSettings?.kingrinder?.text,
        timemore: famous.grinderSettings?.timemore?.text,
        baratza: famous.grinderSettings?.baratza?.text
      },
      pours: calculatedPours,
      steps: famous.steps,
      notes: famous.notes
    });

    setSelectedFamousRecipe(famous.id);
  };

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('beantag-token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    fetch(apiUrl(`api/batches/${batchId}`), { headers })
      .then(res => res.json())
      .then(data => {
        if (!active) return;
        if (data && !data.error) {
          setBatch(data);
          // If initialRecipeId, prefillRecipe, or last recipe is available, pre-populate parameters
          const deepLinkRecipe = initialRecipeId && Array.isArray(data.recipes)
            ? data.recipes.find(r => String(r.id) === String(initialRecipeId))
            : null;
          const targetRecipe = deepLinkRecipe || prefillRecipe || (data.recipes && data.recipes.length > 0 ? data.recipes[0] : null);
          if (deepLinkRecipe && showToast) {
            showToast('Receta cargada desde enlace directo', { type: 'info', duration: 2500 });
          }
          if (targetRecipe) {
            const loadedMethod = targetRecipe.method || 'V60 (Filtrado)';
            setMethod(loadedMethod);
            
            // Try parsing ratio
            if (targetRecipe.ratio && targetRecipe.ratio.includes('1:')) {
              const ratioMatch = targetRecipe.ratio.match(/1:([0-9.]+)/);
              if (ratioMatch) {
                setRatioVal(parseFloat(ratioMatch[1]) || (loadedMethod === 'NextLevel Pulsar Mini' ? 16.67 : 15.0));
              }
            } else if (loadedMethod === 'NextLevel Pulsar Mini') {
              setRatioVal(16.67);
            }
            
            // Parse grind settings and synchronize initial baseline
            let loadedJmax = { rot: 1, num: 5, click: 0 };
            let loadedFemobook = femobookClicks;
            let loadedKUltra = kUltraDial;
            let loadedOde = odeDial;
            let loadedComandante = comandanteClicks;
            let loadedKingrinder = kingrinderClicks;
            let loadedTimemore = timemoreClicks;
            let loadedBaratza = baratzaStep;

            if (targetRecipe.grind) {
              const gStr = targetRecipe.grind;
              const jmaxMatch = gStr.match(/(?:J-Max:\s*)?(\d+)\.(\d+)\.(\d+)/i);
              if (jmaxMatch) {
                loadedJmax = {
                  rot: parseInt(jmaxMatch[1]) || 1,
                  num: parseInt(jmaxMatch[2]) || 5,
                  click: parseInt(jmaxMatch[3]) || 0
                };
                setJmaxRot(loadedJmax.rot);
                setJmaxNum(loadedJmax.num);
                setJmaxClick(loadedJmax.click);
              }
              const femoMatch = gStr.match(/Femobook(?:\s*A2)?:\s*(\d+)/i);
              if (femoMatch) {
                loadedFemobook = parseInt(femoMatch[1]) || 60;
                setFemobookClicks(loadedFemobook);
              }
              const comMatch = gStr.match(/Comandante(?:\s*C40)?:\s*(\d+)/i);
              if (comMatch) {
                loadedComandante = parseInt(comMatch[1]) || 24;
                setComandanteClicks(loadedComandante);
              }
              const kMatch = gStr.match(/1Zpresso K-Ultra:\s*(\d+(?:\.\d+)?)/i);
              if (kMatch) {
                loadedKUltra = parseFloat(kMatch[1]) || 9.0;
                setKUltraDial(loadedKUltra);
              }
              const odeMatch = gStr.match(/(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:\s*(?:Ajuste\s*)?(\d+(?:\.\d+)?)/i);
              if (odeMatch) {
                loadedOde = parseFloat(odeMatch[1]) || 5.0;
                setOdeDial(loadedOde);
              }
              const kinMatch = gStr.match(/Kingrinder(?:\s*K6)?:\s*(\d+)/i);
              if (kinMatch) {
                loadedKingrinder = parseInt(kinMatch[1]) || 90;
                setKingrinderClicks(loadedKingrinder);
              }
              const timeMatch = gStr.match(/Timemore(?:\s*C[23])?:\s*(\d+)/i);
              if (timeMatch) {
                loadedTimemore = parseInt(timeMatch[1]) || 18;
                setTimemoreClicks(loadedTimemore);
              }
              const barMatch = gStr.match(/(?:Baratza(?:\s*(?:Encore|ESP))?:\s*)?(?:ESP\s*)?Ajuste\s*(\d+)|Baratza:\s*(\d+)/i);
              if (barMatch && !/Ode/i.test(gStr)) {
                loadedBaratza = parseInt(barMatch[1] || barMatch[2], 10) || 15;
                setBaratzaStep(loadedBaratza);
              }
            }

            baseGrinderRef.current = {
              jmax: loadedJmax,
              k_ultra: loadedKUltra,
              ode_gen2: loadedOde,
              femobook: loadedFemobook,
              comandante: loadedComandante,
              kingrinder: loadedKingrinder,
              timemore: loadedTimemore,
              baratza: loadedBaratza
            };

            // Pre-populate new fields
            const defaultDoseForMethod = loadedMethod === 'NextLevel Pulsar Mini' ? 18.0 : (parseFloat(data.dose_weight) || 20.0);
            const initDose = targetRecipe.dose_in_g !== null && targetRecipe.dose_in_g !== undefined ? (parseFloat(targetRecipe.dose_in_g) || defaultDoseForMethod) : defaultDoseForMethod;
            setDoseInG(initDose);
            baseDoseRef.current = initDose;
            setDoseAdjustmentFeedback(null);
            setDoseOutG(targetRecipe.dose_out_g !== null && targetRecipe.dose_out_g !== undefined ? targetRecipe.dose_out_g : 36.0);
            setWaterTemp(targetRecipe.temperature ? parseInt(targetRecipe.temperature) || 93 : 93);
            setEspressoPressure(targetRecipe.espresso_pressure !== null && targetRecipe.espresso_pressure !== undefined ? targetRecipe.espresso_pressure : 9);
            setEspressoPreinfusion(targetRecipe.espresso_preinfusion !== null && targetRecipe.espresso_preinfusion !== undefined ? targetRecipe.espresso_preinfusion : 5);
            setSensoryBalance(targetRecipe.sensory_balance || 'Dulce');
            setSensoryBody(targetRecipe.sensory_body || 'Medio');
            setSensoryExtraction(targetRecipe.sensory_extraction || 'En Punto');
            if (targetRecipe.brew_time) setBrewTime(targetRecipe.brew_time);
            if (targetRecipe.notes) setNotes(targetRecipe.notes);
          } else {
            // Defaults
            const defDose = parseFloat(data.dose_weight) || 20.0;
            setDoseInG(defDose);
            baseDoseRef.current = defDose;
            baseGrinderRef.current = {
              jmax: { rot: 1, num: 5, click: 0 },
              k_ultra: 9.0,
              ode_gen2: 5.0,
              femobook: 60,
              comandante: 24,
              kingrinder: 90,
              timemore: 18,
              baratza: 15
            };
            setDoseAdjustmentFeedback(null);
            setDoseOutG(36.0);
            setWaterTemp(93);
            setEspressoPressure(9);
            setEspressoPreinfusion(5);
          }
        } else {
          setBatch({ error: data?.error || 'Lote no encontrado' });
        }
      })
      .catch(err => {
        if (active) setBatch({ error: err.message || 'Error de conexión al cargar lote' });
      });
    return () => { active = false; };
  }, [batchId, prefillRecipe]);



  const handleDoseDeduction = () => {
    onSubtractDose(batch.id, (data) => {
      setDoseAlreadyConsumed(true);
      setBatch(prev => ({
        ...prev,
        remaining_doses: data && data.remaining_doses !== undefined ? data.remaining_doses : Math.max(0, prev.remaining_doses - 1),
        remaining_weight_g: data && data.remaining_weight_g !== undefined ? data.remaining_weight_g : prev.remaining_weight_g,
        rack_slots: Array.isArray(data?.rack_slots) ? data.rack_slots : prev.rack_slots
      }));
    }, { preferredRackId: selectedPullRackId });
  };

  const handleCopyRecipeLink = async (rec) => {
    if (!batch?.id || !rec?.id) return;
    const url = `${window.location.origin}/beantag/?batch=${encodeURIComponent(batch.id)}&recipe=${encodeURIComponent(rec.id)}`;
    const ok = await copyToClipboard(url);
    if (ok && showToast) {
      showToast('Enlace de receta copiado', { type: 'success', duration: 2400 });
    } else if (showToast) {
      showToast(url, { type: 'info', duration: 4000 });
    }
  };

  const handleLoadRecipeToForm = (rec) => {
    if (!rec) return;
    const loadedMethod = rec.method || method;
    if (rec.method) setMethod(rec.method);
    if (rec.dose_in_g) {
      const parsed = parseFloat(rec.dose_in_g);
      if (Number.isFinite(parsed) && parsed > 0) {
        setDoseInG(parsed);
        baseDoseRef.current = parsed;
      }
    }
    if (rec.dose_out_g) setDoseOutG(rec.dose_out_g);
    if (rec.temperature) {
      const t = parseInt(rec.temperature);
      if (!isNaN(t)) setWaterTemp(t);
    }
    if (rec.brew_time) setBrewTime(rec.brew_time);
    if (rec.notes) setNotes(rec.notes);

    // Parse and set ratio
    if (rec.ratio && String(rec.ratio).includes('1:')) {
      const ratioMatch = String(rec.ratio).match(/1:([0-9.]+)/);
      if (ratioMatch) {
        setRatioVal(parseFloat(ratioMatch[1]) || (loadedMethod === 'NextLevel Pulsar Mini' ? 16.67 : 15.0));
      }
    } else if (loadedMethod === 'NextLevel Pulsar Mini') {
      setRatioVal(16.67);
    }

    // Parse grind settings and synchronize all 8 grinders
    let loadedJmax = { rot: jmaxRot, num: jmaxNum, click: jmaxClick };
    let loadedFemobook = femobookClicks;
    let loadedKUltra = kUltraDial;
    let loadedOde = odeDial;
    let loadedComandante = comandanteClicks;
    let loadedKingrinder = kingrinderClicks;
    let loadedTimemore = timemoreClicks;
    let loadedBaratza = baratzaStep;

    if (rec.grind) {
      const gStr = String(rec.grind);
      if (gStr.includes('J-Max:')) {
        setGrinderType('jmax');
        const grindParts = gStr.replace('J-Max:', '').trim().split('.');
        if (grindParts.length === 3) {
          loadedJmax = {
            rot: parseInt(grindParts[0]) || 1,
            num: parseInt(grindParts[1]) || 5,
            click: parseInt(grindParts[2]) || 0
          };
          setJmaxRot(loadedJmax.rot);
          setJmaxNum(loadedJmax.num);
          setJmaxClick(loadedJmax.click);
        }
      } else if (/Femobook/i.test(gStr)) {
        setGrinderType('femobook');
      } else if (/Comandante/i.test(gStr)) {
        setGrinderType('comandante');
      } else if (/K-Ultra/i.test(gStr)) {
        setGrinderType('k_ultra');
      } else if (/Ode/i.test(gStr)) {
        setGrinderType('ode_gen2');
      } else if (/Kingrinder/i.test(gStr)) {
        setGrinderType('kingrinder');
      } else if (/Timemore/i.test(gStr)) {
        setGrinderType('timemore');
      } else if (/Baratza|ESP\s*Ajuste|\(ESP:/i.test(gStr)) {
        setGrinderType('baratza');
      }

      const femoMatch = gStr.match(/Femobook(?:\s*A2)?:\s*(\d+)/i);
      if (femoMatch) {
        loadedFemobook = parseInt(femoMatch[1]) || 60;
        setFemobookClicks(loadedFemobook);
      }
      const comMatch = gStr.match(/Comandante:\s*(\d+)/i);
      if (comMatch) {
        loadedComandante = parseInt(comMatch[1]) || 24;
        setComandanteClicks(loadedComandante);
      }
      const kMatch = gStr.match(/1Zpresso K-Ultra:\s*(\d+(?:\.\d+)?)/i);
      if (kMatch) {
        loadedKUltra = parseFloat(kMatch[1]) || 9.0;
        setKUltraDial(loadedKUltra);
      }
      const odeMatch = gStr.match(/(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:\s*(?:Ajuste\s*)?(\d+(?:\.\d+)?)/i);
      if (odeMatch) {
        loadedOde = parseFloat(odeMatch[1]) || 5.0;
        setOdeDial(loadedOde);
      }
      const kinMatch = gStr.match(/Kingrinder(?:\s*K6)?:\s*(\d+)/i);
      if (kinMatch) {
        loadedKingrinder = parseInt(kinMatch[1]) || 90;
        setKingrinderClicks(loadedKingrinder);
      }
      const timeMatch = gStr.match(/Timemore:\s*(\d+)/i);
      if (timeMatch) {
        loadedTimemore = parseInt(timeMatch[1]) || 18;
        setTimemoreClicks(loadedTimemore);
      }
      const barMatch = gStr.match(/(?:Baratza(?:\s*(?:Encore|ESP))?:\s*)?(?:ESP\s*)?Ajuste\s*(\d+)|Baratza:\s*(\d+)/i);
      if (barMatch && !/Ode/i.test(gStr)) {
        loadedBaratza = parseInt(barMatch[1] || barMatch[2], 10) || 15;
        setBaratzaStep(loadedBaratza);
      }
    }

    baseGrinderRef.current = {
      jmax: loadedJmax,
      k_ultra: loadedKUltra,
      ode_gen2: loadedOde,
      femobook: loadedFemobook,
      comandante: loadedComandante,
      kingrinder: loadedKingrinder,
      timemore: loadedTimemore,
      baratza: loadedBaratza
    };
    setDoseAdjustmentFeedback(null);
    // (KISS) el formulario siempre está visible
    if (showToast) showToast('Parámetros cargados en el preparador.', { type: 'info', duration: 2000 });
  };

  const handleWriteNfc = async () => {
    if (!batch || !batch.id) return;
    const batchUrl = `${window.location.origin}/beantag/?batch=${encodeURIComponent(batch.id)}&action=new_brew`;
    
    // Always copy URL to clipboard first
    const copied = await copyToClipboard(batchUrl);
    
    if ('NDEFReader' in window && window.isSecureContext) {
      try {
        const ndef = new window.NDEFReader();
        await ndef.write({
          records: [{
            recordType: "url",
            data: batchUrl
          }]
        });
        showToast('Etiqueta NFC vinculada y URL copiada al portapapeles.', { type: 'success', duration: 3500 });
        return;
      } catch (error) {
        // Fallback handled below
      }
    }

    if (copied) {
      showToast(`URL del lote copiada al portapapeles: ${batchUrl}`, { type: 'success', duration: 4000 });
    } else {
      showToast(`URL del lote: ${batchUrl}`, { type: 'info', duration: 4000 });
    }
  };

  const getGrindString = () => {
    const safeKUltra = Number.isFinite(parseFloat(kUltraDial)) ? parseFloat(kUltraDial) : 6.0;
    const safeOde = Number.isFinite(parseFloat(odeDial)) ? parseFloat(odeDial) : 4.0;
    const safeFemobook = Number.isFinite(Number(femobookClicks)) ? Number(femobookClicks) : 30;
    const safeKingrinder = Number.isFinite(Number(kingrinderClicks)) ? Number(kingrinderClicks) : 90;
    const safeTimemore = Number.isFinite(Number(timemoreClicks)) ? Number(timemoreClicks) : 18;
    const safeBaratza = Number.isFinite(Number(baratzaStep)) ? Number(baratzaStep) : 15;
    switch (grinderType) {
      case 'k_ultra':
        return `1Zpresso K-Ultra: ${safeKUltra.toFixed(1)} (${Math.round(safeKUltra * 10)} clics)`;
      case 'ode_gen2':
        return `Fellow Ode Gen 2: Ajuste ${safeOde.toFixed(1)}`;
      case 'comandante':
        return `Comandante: ${comandanteClicks} clics`;
      case 'femobook': {
        const rot = (safeFemobook / 40).toFixed(2);
        return `Femobook A2: ${safeFemobook} clics (${rot} Rot.)`;
      }
      case 'kingrinder': {
        const rot = Math.floor(safeKingrinder / 60);
        const sub = safeKingrinder % 60;
        return `Kingrinder K6: ${safeKingrinder} clics (~${rot}.${String(sub).padStart(2, '0')})`;
      }
      case 'timemore':
        return `Timemore: ${safeTimemore} clics`;
      case 'baratza':
        return `Baratza: Ajuste ${safeBaratza}`;
      case 'jmax':
      default:
        return `J-Max: ${jmaxRot}.${jmaxNum}.${jmaxClick}`;
    }
  };

  const handleRecipeSubmit = (e) => {
    e.preventDefault();
    const rawDose = parseFloat(doseInG);
    const rawRatio = parseFloat(ratioVal);
    const rawOut = parseFloat(doseOutG);
    const safeDose = Number.isFinite(rawDose) && rawDose > 0 ? rawDose : 18;
    const safeRatio = Number.isFinite(rawRatio) && rawRatio > 0 ? rawRatio : 16;
    const safeOut = Number.isFinite(rawOut) && rawOut > 0 ? rawOut : 36;
    const ratioText = method === 'Espresso' 
      ? `1:${(safeOut / safeDose).toFixed(1)}` 
      : `1:${safeRatio.toFixed(1)} (${(safeDose * safeRatio).toFixed(0)}g)`;
    const skipDeduct = Boolean(doseAlreadyConsumed);

    onSaveRecipe({
      batch_id: batch.id,
      method,
      ratio: ratioText,
      grind: getGrindString(),
      temperature: `${waterTemp}°C`,
      brew_time: brewTime,
      notes: notes.trim(),
      sensory_balance: sensoryBalance,
      sensory_body: sensoryBody,
      sensory_extraction: sensoryExtraction,
      dose_in_g: safeDose,
      dose_out_g: method === 'Espresso' ? safeOut : null,
      espresso_pressure: method === 'Espresso' ? (parseFloat(espressoPressure) || 9) : null,
      espresso_preinfusion: method === 'Espresso' ? (parseInt(espressoPreinfusion, 10) || 0) : null,
      skip_deduction: skipDeduct,
      preferred_rack_id: selectedPullRackId || null
    });
    invalidateBatchRecipes(batch.id);

    if (skipDeduct) {
      setDoseAlreadyConsumed(false);
      if (typeof onConsumeHandled === 'function') onConsumeHandled();
    } else {
      // Update remaining weight and doses locally
      const isBag = batch.storage_type === 'bag';
      const defaultDose = parseFloat(batch.dose_weight) || (isBag ? 18.0 : 20.0);
      setBatch(prev => {
        const nextWeight = Math.max(0.0, (prev.remaining_weight_g || 0) - safeDose);
        const nextDoses = isBag
          ? Math.max(0, Math.round(nextWeight / defaultDose))
          : Math.max(0, (prev.remaining_doses || 0) - 1);
        return {
          ...prev,
          remaining_doses: nextDoses,
          remaining_weight_g: nextWeight
        };
      });
    }

    setNotes('');
  };

  const handleSaveTunedRecipe = async (tunedData) => {
    try {
      const waterTotalG = method === 'Espresso' ? doseOutG : Math.round(doseInG * ratioVal);
      const setTemperature = (t) => {
        const parsed = typeof t === 'number' ? t : parseInt(t, 10);
        if (!isNaN(parsed)) setWaterTemp(parsed);
      };
      const skipDeduct = Boolean(doseAlreadyConsumed);

      const payload = {
        batch_id: batch?.id,
        method: tunedData.method || method,
        ratio: tunedData.ratio || `1:${ratioVal}`,
        grind: tunedData.grind,
        temperature: typeof tunedData.temperature === 'number' ? `${tunedData.temperature}°C` : tunedData.temperature,
        brew_time: tunedData.brew_time,
        notes: tunedData.notes,
        sensory_extraction: tunedData.sensory_extraction,
        rating: tunedData.rating || 5,
        dose_in_g: tunedData.dose_in_g || doseInG,
        dose_out_g: tunedData.water_total_g || waterTotalG,
        skip_deduction: skipDeduct,
        preferred_rack_id: selectedPullRackId || null
      };

      let result = null;
      if (typeof onSaveRecipe === 'function') {
        result = await onSaveRecipe(payload, { stay: true });
      } else {
        const token = localStorage.getItem('beantag-token');
        const res = await fetch(apiUrl('/api/recipes'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify(payload)
        });
        result = await res.json();
      }
      if (!result || !result.success) throw new Error((result && result.error) || 'No se pudo guardar');

      if (skipDeduct) {
        setDoseAlreadyConsumed(false);
        if (typeof onConsumeHandled === 'function') onConsumeHandled();
      }

      const authToken = localStorage.getItem('beantag-token');
      const authHeaders = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
      const prevGrindSnapshot = getGrindString();
      const prevTempSnapshot = waterTemp;
      if (tunedData.temperature) setTemperature(typeof tunedData.temperature === 'number' ? tunedData.temperature : parseInt(tunedData.temperature, 10));
      if (tunedData.grind) applyGrindTextToActive(tunedData.grind);

      // Persist "Next calibrated brew" badge when sensory correction changed grind/temp
      const corr = tunedData.correction;
      if (batch?.id && corr && corr.diagnosis && corr.diagnosis !== 'balanced') {
        const badgeData = {
          grind: corr.newGrindText || tunedData.grind,
          temperature: corr.newTemp || tunedData.temperature,
          prevGrind: prevGrindSnapshot,
          prevTemp: prevTempSnapshot,
          diagnosis: corr.diagnosis,
          savedAt: Date.now()
        };
        setDialInBadge(badgeData);
        try { localStorage.setItem(`beantag-dialin-badge-${batch.id}`, JSON.stringify(badgeData)); } catch {}
      } else if (batch?.id && corr?.diagnosis === 'balanced') {
        dismissDialInBadge();
      }
      fetch(apiUrl(`api/batches/${batch?.id}`), { headers: authHeaders })
        .then(r => r.json())
        .then(fresh => { if (fresh && !fresh.error) setBatch(fresh); })
        .catch(() => {});
      // The guide stays open: it shows the confirmation, the sticker and undo
      return {
        ...result,
        payload,
        undo: typeof onUndoRecipe === 'function'
          ? async () => {
              await onUndoRecipe({ recipeId: result.recipe_id, batchId: batch?.id, doseG: payload.dose_in_g, isBag: batch?.storage_type === 'bag', skipDeduction: skipDeduct });
              if (skipDeduct) {
                setDoseAlreadyConsumed(true);
              }
              try {
                const fresh = await fetch(apiUrl(`api/batches/${batch?.id}`), { headers: authHeaders }).then(r => r.json());
                if (fresh && !fresh.error) setBatch(fresh);
              } catch (e) { /* the list refresh in App still runs */ }
            }
          : null
      };
    } catch (err) {
      console.error('Error saving tuned recipe:', err);
      if (showToast) showToast('Error al guardar en la bitácora', { type: 'error' });
      throw err;
    }
  };

  // One source for "brew what the form says" (form button, sticky bar, one-tap repeat)
  const startBrewFromForm = () => {
    const safeDose = Number.isFinite(parseFloat(doseInG)) && parseFloat(doseInG) > 0 ? parseFloat(doseInG) : 18;
    const safeOut = Number.isFinite(parseFloat(doseOutG)) && parseFloat(doseOutG) > 0 ? parseFloat(doseOutG) : 36;
    const safeRatio = Number.isFinite(parseFloat(ratioVal)) && parseFloat(ratioVal) > 0 ? parseFloat(ratioVal) : 16;
    handleStartBrewGuide({
      method,
      dose_in_g: safeDose,
      water_total_g: method === 'Espresso' ? safeOut : Math.round(safeDose * safeRatio),
      ratio: method === 'Espresso' ? `1:${(safeOut / safeDose).toFixed(1)}` : `1:${safeRatio}`,
      temperature: `${waterTemp}°C`,
      brew_time: brewTime,
      grind: getGrindString(),
      pours: (aiRecommendation?.method === method && Array.isArray(aiRecommendation?.pours))
        ? aiRecommendation.pours
        : (appliedAiPours?.method === method && Array.isArray(appliedAiPours?.pours) ? appliedAiPours.pours : []),
      active_grinder_dial: {
        grinder_id: grinderType,
        dial: getGrindString()
      }
    });
  };

  const handleStartBrewGuide = (customRecipe = null) => {
    const safeDose = Number.isFinite(parseFloat(doseInG)) && parseFloat(doseInG) > 0 ? parseFloat(doseInG) : 18;
    const safeOut = Number.isFinite(parseFloat(doseOutG)) && parseFloat(doseOutG) > 0 ? parseFloat(doseOutG) : 36;
    const safeRatio = Number.isFinite(parseFloat(ratioVal)) && parseFloat(ratioVal) > 0 ? parseFloat(ratioVal) : 16;
    const waterTotalG = method === 'Espresso' ? safeOut : Math.round(safeDose * safeRatio);
    const temperature = waterTemp;
    const grinderConfig = getGrinderConfig(grinderType);
    const getFormattedDialString = () => getGrindString();

    let rec = customRecipe || aiRecommendation || {
      method,
      dose_in_g: doseInG,
      water_total_g: waterTotalG,
      ratio: `1:${ratioVal}`,
      temperature: `${temperature}°C`,
      brew_time: brewTime,
      grind: getFormattedDialString ? getFormattedDialString() : (grinderConfig?.formatDial ? grinderConfig.formatDial() : `${jmaxRot}.${jmaxNum}.${jmaxClick}`),
      active_grinder_dial: {
        grinder_id: grinderType,
        dial: getFormattedDialString ? getFormattedDialString() : ''
      }
    };

    if (rec && !rec.water_total_g && (rec.dose_out_g || rec.ratio)) {
      rec = {
        ...rec,
        water_total_g: rec.dose_out_g || Math.round((parseFloat(rec.dose_in_g) || doseInG) * (parseFloat(String(rec.ratio || '').replace('1:', '')) || ratioVal))
      };
    }

    setActiveBrewRecipe(rec);
    setIsBrewGuideOpen(true);
  };



  // One-tap "Repetir" from the cava: open the guide as soon as the batch and its last recipe are loaded
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!autoStartBrew || !batch || autoStartedRef.current) return;
    autoStartedRef.current = true;
    if (typeof onAutoStartHandled === 'function') onAutoStartHandled();
    startBrewFromForm();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartBrew, batch]);

  // R3: Skeleton loading state
  if (!batch) return (
    <div>
      {[1, 2, 3].map(i => (
        <div key={i} className="candy-card skeleton-card" style={{ cursor: 'default', height: i === 1 ? '80px' : '120px' }}>
          <div className="skeleton-line" style={{ width: '60%', height: '14px' }} />
          <div className="skeleton-line" style={{ width: '90%', height: '10px', marginTop: '10px' }} />
          <div className="skeleton-line" style={{ width: '40%', height: '10px', marginTop: '6px' }} />
        </div>
      ))}
    </div>
  );

  if (batch.error) return (
    <div style={{ textAlign: 'center', paddingTop: '10px' }}>
      <div className="candy-card static" style={{ padding: '20px' }}>
        <h3 style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-crimson)', textTransform: 'uppercase', margin: '0 0 8px 0' }}>{batch.error}</h3>
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
          No pudimos encontrar los detalles del café especificado.
        </p>
        <button type="button" className="btn-candy primary" onClick={onBack} style={{ margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px' }}>
          <ArrowLeft size={16} /> Volver al Inicio
        </button>
      </div>
    </div>
  );

  const doseNum = parseFloat(batch.dose_weight) || 20.0;
  const isLowStock = batch.remaining_doses <= 2;
  const officialRecipe = Array.isArray(batch.recipes) && batch.recipes.length > 0
    ? (batch.recipes.find(r => Boolean(r.is_favorite)) || batch.recipes[0])
    : null;
  const lastRecipe = officialRecipe;

  // Cava Criogénica & Tiempos de Reposo
  const isFrozen = Boolean(batch?.freeze_date && String(batch.freeze_date).trim() !== '');
  let daysSinceRoast = null;
  if (batch?.roast_date) {
    const roast = new Date(batch.roast_date);
    const targetDate = isFrozen ? new Date(batch.freeze_date) : new Date();
    const diffTime = Math.abs(targetDate - roast);
    daysSinceRoast = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  // Improvement 2: Semáforo de Desgasificación Logic & Badge Color
  let restingDays = 0;
  let restingDaysText = 'Sin datos';
  let freezeTime = 'Sin datos';
  
  if (batch.freeze_date) {
    const freeze = new Date(batch.freeze_date);
    const today = new Date();
    const diffTime = Math.abs(today - freeze);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 7) {
      freezeTime = `Congelado hace ${diffDays} días`;
    } else {
      freezeTime = `Congelado hace ${Math.floor(diffDays / 7)} semanas`;
    }
  }



  const activeGrinderMeta = getGrinderConfig(grinderType);

  // Dynamic calculated microns for current form state based on calibrated grinder curves
  const currentMicrons = (() => {
    switch (grinderType) {
      case 'k_ultra':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(kUltraDial) : Math.round(parseFloat(kUltraDial) * 10 * 20);
      case 'ode_gen2':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(odeDial) : Math.round(350 + parseFloat(odeDial) * 75);
      case 'comandante':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(comandanteClicks) : Math.round(comandanteClicks * 30);
      case 'femobook':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(femobookClicks) : Math.round(femobookClicks * 18);
      case 'kingrinder':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(kingrinderClicks) : Math.round(kingrinderClicks * 16);
      case 'timemore':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(timemoreClicks) : Math.round(timemoreClicks * 33);
      case 'baratza':
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(baratzaStep) : Math.round(400 + baratzaStep * 30);
      case 'jmax':
      default:
        return activeGrinderMeta.calculateMicrons ? activeGrinderMeta.calculateMicrons(jmaxRot, jmaxNum, jmaxClick) : calculateMicrons(jmaxRot, jmaxNum, jmaxClick);
    }
  })();

  const updateManualGrinder = (grinderId, val) => {
    baseGrinderRef.current = {
      ...baseGrinderRef.current,
      [grinderId]: val
    };
    const currentValidDose = (Number.isFinite(parseFloat(doseInG)) && parseFloat(doseInG) > 0)
      ? parseFloat(doseInG)
      : (Number.isFinite(baseDoseRef.current) && baseDoseRef.current > 0 ? baseDoseRef.current : 20.0);
    baseDoseRef.current = currentValidDose;
    setDoseAdjustmentFeedback(null);
  };

  const getDoseFeedbackForGrinder = (feedback, gId) => {
    if (!feedback) return null;
    const { fromDose, toDose, deltaMicrons, method: fMethod } = feedback;
    const baseVal = baseGrinderRef.current?.[gId];
    const res = scaleGrinderSettingForDose(gId, baseVal, fromDose, toDose, fMethod || method);
    let deltaText = '';

    if (gId === 'k_ultra' || gId === 'ode_gen2') {
      deltaText = `${res.delta > 0 ? '+' : ''}${res.delta.toFixed(1)} dial`;
    } else if (gId === 'baratza') {
      deltaText = `${res.delta > 0 ? '+' : ''}${res.delta} ${Math.abs(res.delta) === 1 ? 'paso' : 'pasos'}`;
    } else {
      deltaText = `${res.delta > 0 ? '+' : ''}${res.delta} ${Math.abs(res.delta) === 1 ? 'clic' : 'clics'}`;
    }

    return {
      deltaText,
      fromDose,
      toDose,
      deltaMicrons,
      description: toDose > fromDose ? 'Cama más profunda (+resistencia)' : 'Cama menos profunda (-resistencia)'
    };
  };

  const handleDoseChange = (nextDose) => {
    const parsed = typeof nextDose === 'number' ? nextDose : parseFloat(nextDose);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const toDose = Math.max(1, Math.min(100, parseFloat(parsed.toFixed(1))));
    const fromDose = Number.isFinite(baseDoseRef.current) && baseDoseRef.current > 0 ? baseDoseRef.current : toDose;

    setDoseInG(toDose);

    if (fromDose === toDose) {
      if (baseGrinderRef.current) {
        setJmaxRot(baseGrinderRef.current.jmax.rot);
        setJmaxNum(baseGrinderRef.current.jmax.num);
        setJmaxClick(baseGrinderRef.current.jmax.click);
        setFemobookClicks(baseGrinderRef.current.femobook);
        setKUltraDial(baseGrinderRef.current.k_ultra);
        setOdeDial(baseGrinderRef.current.ode_gen2);
        setComandanteClicks(baseGrinderRef.current.comandante);
        setKingrinderClicks(baseGrinderRef.current.kingrinder);
        setTimemoreClicks(baseGrinderRef.current.timemore);
        setBaratzaStep(baseGrinderRef.current.baratza);
      }
      setDoseAdjustmentFeedback(null);
      return;
    }

    // Scale all 8 grinders relative to the calibrated base dose
    const resJmax = scaleGrinderSettingForDose('jmax', baseGrinderRef.current.jmax, fromDose, toDose, method);
    const resFemobook = scaleGrinderSettingForDose('femobook', baseGrinderRef.current.femobook, fromDose, toDose, method);
    const resKUltra = scaleGrinderSettingForDose('k_ultra', baseGrinderRef.current.k_ultra, fromDose, toDose, method);
    const resOde = scaleGrinderSettingForDose('ode_gen2', baseGrinderRef.current.ode_gen2, fromDose, toDose, method);
    const resComandante = scaleGrinderSettingForDose('comandante', baseGrinderRef.current.comandante, fromDose, toDose, method);
    const resKingrinder = scaleGrinderSettingForDose('kingrinder', baseGrinderRef.current.kingrinder, fromDose, toDose, method);
    const resTimemore = scaleGrinderSettingForDose('timemore', baseGrinderRef.current.timemore, fromDose, toDose, method);
    const resBaratza = scaleGrinderSettingForDose('baratza', baseGrinderRef.current.baratza, fromDose, toDose, method);

    setJmaxRot(resJmax.newVal.rot);
    setJmaxNum(resJmax.newVal.num);
    setJmaxClick(resJmax.newVal.click);
    setFemobookClicks(resFemobook.newVal);
    setKUltraDial(resKUltra.newVal);
    setOdeDial(resOde.newVal);
    setComandanteClicks(resComandante.newVal);
    setKingrinderClicks(resKingrinder.newVal);
    setTimemoreClicks(resTimemore.newVal);
    setBaratzaStep(resBaratza.newVal);

    const deltaMicrons = calculateDoseDeltaMicrons(method, fromDose, toDose);
    setDoseAdjustmentFeedback({
      fromDose,
      toDose,
      deltaMicrons,
      method
    });
  };

  const handleSelectGrinder = (id) => {
    setGrinderType(id);
    localStorage.setItem('default-grinder', id);
  };

  const brewBarMethod = String(method || '').replace(/\s*\(.*\)\s*$/, '').replace(/^NextLevel\s+/i, '');
  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', paddingBottom: '96px' }}>
      {/* Top Header - Row 1: Back Navigation + Compact iOS App handoff */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
        <button 
          type="button"
          className="btn-candy" 
          onClick={onBack} 
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px', margin: 0, fontSize: '13px' }}
        >
          <ArrowLeft size={16} strokeWidth={2.5} />
          <span>Volver</span>
        </button>
        {currentUser && isIosBrowser && appDeepLinkUrl && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <label
              title="Intentar abrir automáticamente en la app BeanTag al escanear desde Safari"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11.5px',
                fontWeight: 600,
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <input
                type="checkbox"
                checked={autoOpenApp}
                onChange={(e) => toggleAutoOpenApp(e.target.checked)}
                style={{ accentColor: 'var(--accent)', margin: 0, width: '15px', height: '15px' }}
              />
              <span>Auto</span>
            </label>
            <a
              href={appDeepLinkUrl}
              className="btn-candy primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 13px',
                margin: 0,
                fontSize: '12px',
                fontWeight: 700,
                textDecoration: 'none'
              }}
            >
              <Nfc size={14} aria-hidden="true" />
              <span>Abrir en App</span>
            </a>
          </div>
        )}
      </div>

      {/* Modo Carta de Barra (Invitado NFC cálido) */}
      {!isOwner && (
        <div style={{
          background: 'var(--accent-bg)',
          border: '1.5px solid var(--accent-line)',
          borderRadius: 'var(--r-tile)',
          padding: '12px 14px',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <Coffee size={18} strokeWidth={2.2} style={{ color: 'var(--accent-text)', flexShrink: 0 }} aria-hidden="true" />
            <div>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ink)' }}>
                Carta de Barra · NFC
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-2)' }}>
                Estás probando un café de <strong>{batch.host_name || 'la barra'}</strong>
              </div>
            </div>
          </div>
          {!currentUser && onRequireAuth && (
            <button
              type="button"
              className="barista-btn-secondary"
              onClick={onRequireAuth}
              style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', whiteSpace: 'nowrap', margin: 0 }}
            >
              Acceder
            </button>
          )}
        </div>
      )}

      {/* V4 Modular Header Card */}
      <BatchHeaderCard
        batch={batch}
        isOwner={isOwner}
        onSubtractDose={handleDoseDeduction}
        onOpenCardModal={() => handleShareBatchCard(false)}
        onEditBatch={() => onEditBatch(batch)}
        onDeleteBatch={() => onDeleteBatch(batch.id, batch.name)}
        isFrozen={isFrozen}
        daysSinceRoast={daysSinceRoast}
        roastDotColor={getRoastDotColor(batch.roast_level)}
        lastRecipe={lastRecipe}
      />

      {/* Receta Oficial / Última Receta del Lote */}
      {officialRecipe && (
        <section
          aria-label={officialRecipe.is_favorite ? 'Receta Oficial del lote' : 'Última receta del lote'}
          style={{
            marginBottom: '14px',
            padding: '13px 14px',
            borderRadius: 'var(--r-tile)',
            background: 'var(--surface)',
            border: officialRecipe.is_favorite ? '1.5px solid var(--accent-line)' : '1px solid var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
              <Star
                size={15}
                fill={officialRecipe.is_favorite ? 'currentColor' : 'none'}
                style={{ color: officialRecipe.is_favorite ? 'var(--accent-text)' : 'var(--ink-muted)', flexShrink: 0 }}
                aria-hidden="true"
              />
              <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink)' }}>
                {officialRecipe.is_favorite ? 'Receta Oficial' : 'Receta de la Barra'}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                · {String(officialRecipe.method || 'Filtro').replace(/\s*\(.*\)\s*$/, '')}
              </span>
            </div>
            {isOwner && (
              <button
                type="button"
                aria-label={officialRecipe.is_favorite ? 'Quitar de receta oficial' : 'Fijar como receta oficial'}
                disabled={favBusyId === officialRecipe.id}
                onClick={() => handleToggleFavoriteRecipe(officialRecipe.id)}
                style={{
                  minWidth: '44px',
                  minHeight: '44px',
                  padding: '0 10px',
                  borderRadius: 'var(--r-pill)',
                  border: '1px solid var(--line)',
                  background: officialRecipe.is_favorite ? 'var(--accent-bg)' : 'var(--fill)',
                  color: officialRecipe.is_favorite ? 'var(--accent-text)' : 'var(--ink-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Star size={14} fill={officialRecipe.is_favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{officialRecipe.is_favorite ? 'Oficial' : 'Fijar'}</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', fontSize: '12.5px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>
            {officialRecipe.grind && <span><strong>Molienda:</strong> {officialRecipe.grind}</span>}
            {officialRecipe.dose_in_g && (
              <span>
                <strong>Dosis:</strong> {officialRecipe.dose_in_g}g{officialRecipe.dose_out_g ? ` → ${officialRecipe.dose_out_g}g` : (officialRecipe.ratio ? ` · ${officialRecipe.ratio}` : '')}
              </span>
            )}
            {officialRecipe.temperature && <span><strong>Temp:</strong> {officialRecipe.temperature}</span>}
            {officialRecipe.brew_time && <span><strong>Tiempo:</strong> {officialRecipe.brew_time}</span>}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="barista-btn-primary"
              style={{ flex: 1, minWidth: '130px', minHeight: '44px', fontSize: '12.5px', margin: 0 }}
              onClick={() => handleStartBrewGuide(officialRecipe)}
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              <span>Preparar</span>
            </button>
            {isOwner ? (
              <>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  style={{ minHeight: '44px', padding: '0 14px', fontSize: '12.5px', margin: 0 }}
                  onClick={() => handleLoadRecipeToForm(officialRecipe)}
                >
                  <span>Cargar en editor</span>
                </button>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12.5px', margin: 0 }}
                  onClick={() => handleCopyRecipeLink(officialRecipe)}
                  aria-label="Copiar enlace directo a receta oficial"
                >
                  <Link2 size={14} aria-hidden="true" />
                  <span>Enlace</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12.5px', margin: 0 }}
                  onClick={() => {
                    handleLoadRecipeToForm(officialRecipe);
                    if (brewFormRef.current) {
                      brewFormRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                >
                  <span>Adaptar a mi molino</span>
                </button>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12.5px', margin: 0 }}
                  onClick={() => handleCopyRecipeLink(officialRecipe)}
                  aria-label="Copiar enlace directo a receta"
                >
                  <Link2 size={14} aria-hidden="true" />
                  <span>Enlace</span>
                </button>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '12.5px', margin: 0 }}
                  onClick={() => handleShareBatchCard(true)}
                >
                  <Share2 size={14} aria-hidden="true" />
                  <span>Story</span>
                </button>
              </>
            )}
          </div>

          {isOwner && Array.isArray(batch.recipes) && batch.recipes.length > 1 && (
            <div>
              <button
                type="button"
                onClick={() => setShowRecipeList(v => !v)}
                style={{
                  minHeight: '44px',
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderTop: '1px solid var(--line)',
                  padding: '8px 2px 0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  color: 'var(--ink-muted)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <span>Ver todas las recetas del lote ({batch.recipes.length})</span>
                <span>{showRecipeList ? 'Ocultar' : 'Mostrar'}</span>
              </button>
              {showRecipeList && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                  {batch.recipes.map((rec) => (
                    <div
                      key={rec.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: 'var(--r-control)',
                        background: 'var(--fill)'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadRecipeToForm(rec)}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          minHeight: '44px',
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          textAlign: 'left',
                          cursor: 'pointer',
                          color: 'var(--ink)'
                        }}
                      >
                        <div style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {rec.method} · {rec.ratio || '1:15'} · {rec.temperature || '93°C'}
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {rec.grind || 'Sin molienda'}{rec.brew_time ? ` · ${rec.brew_time}` : ''}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Copiar enlace directo a receta"
                        onClick={() => handleCopyRecipeLink(rec)}
                        style={{
                          minWidth: '44px',
                          minHeight: '44px',
                          borderRadius: 'var(--r-pill)',
                          border: '1px solid var(--line)',
                          background: 'var(--surface)',
                          color: 'var(--ink-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        <Link2 size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={rec.is_favorite ? 'Quitar de receta oficial' : 'Marcar como receta oficial'}
                        disabled={favBusyId === rec.id}
                        onClick={() => handleToggleFavoriteRecipe(rec.id)}
                        style={{
                          minWidth: '44px',
                          minHeight: '44px',
                          borderRadius: 'var(--r-pill)',
                          border: '1px solid var(--line)',
                          background: rec.is_favorite ? 'var(--accent-bg)' : 'var(--surface)',
                          color: rec.is_favorite ? 'var(--accent-text)' : 'var(--ink-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        <Star size={16} fill={rec.is_favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Ubicación en Portatubos (solo lotes en tubos) */}
      {batch.storage_type !== 'bag' && (isOwner || (Array.isArray(batch.rack_slots) && batch.rack_slots.length > 0)) && (() => {
        const rackGroups = groupRackSlots(batch.rack_slots);
        const placedCount = Array.isArray(batch.rack_slots) ? batch.rack_slots.length : 0;
        const unplacedCount = Math.max(0, (batch.remaining_doses || 0) - placedCount);
        const multiRack = rackGroups.length > 1;
        const nextPull = pickNextPullSlot(batch.rack_slots, selectedPullRackId);

        return (
          <div className="bt-rack-strip" aria-label="Ubicación en portatubos">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: '1 1 200px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span className="bt-spec-k" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <FlaskConical size={11} aria-hidden="true" />
                  Portatubos
                </span>
                {nextPull && isOwner && !doseAlreadyConsumed && (
                  <span style={{ fontSize: '11px', color: 'var(--ink-muted)', fontFamily: 'var(--font-data)' }}>
                    · Próx: #{String(nextPull.position).padStart(2, '0')} {nextPull.rack_name}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {rackGroups.length > 0 ? (
                  rackGroups.map((g) => {
                    const isActivePull = isOwner && multiRack && (selectedPullRackId ? selectedPullRackId === g.rack_id : nextPull?.rack_id === g.rack_id);
                    const chipClass = `bt-loc-chip${isActivePull ? ' is-selected' : (g.frozen ? ' is-frozen' : ' is-assigned')}`;
                    if (!isOwner) {
                      return (
                        <span
                          key={g.rack_id}
                          className={chipClass}
                          style={{ cursor: 'default' }}
                        >
                          {g.frozen && <Snowflake size={11} aria-hidden="true" />}
                          <span>{g.rack_name}</span>
                          <span className="bt-loc-chip-pos">{formatRackPositions(g.positions, 4)}</span>
                        </span>
                      );
                    }
                    return (
                      <button
                        key={g.rack_id}
                        type="button"
                        className={chipClass}
                        style={{ minHeight: '44px' }}
                        onClick={() => {
                          if (multiRack) {
                            setSelectedPullRackId(g.rack_id);
                            if (showToast) showToast(`Próximo descuento tomará tubo de ${g.rack_name}.`, { type: 'info', duration: 2200 });
                          } else {
                            setShowRackAssignModal(true);
                          }
                        }}
                        title={multiRack ? `Elegir ${g.rack_name} para el próximo tubo` : 'Editar ubicación en portatubos'}
                      >
                        {g.frozen && <Snowflake size={11} aria-hidden="true" />}
                        <span>{g.rack_name}</span>
                        <span className="bt-loc-chip-pos">{formatRackPositions(g.positions, 4)}</span>
                      </button>
                    );
                  })
                ) : (
                  <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                    Sin ubicar en ningún soporte
                  </span>
                )}

                {unplacedCount > 0 && rackGroups.length > 0 && (
                  <span style={{ fontSize: '11px', color: 'var(--ink-muted)', fontFamily: 'var(--font-data)' }}>
                    +{unplacedCount} sin ubicar
                  </span>
                )}
              </div>
            </div>

            {isOwner && (batch.remaining_doses > 0 || placedCount > 0) && (
              <button
                type="button"
                className="barista-btn-secondary"
                onClick={() => setShowRackAssignModal(true)}
                style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', margin: 0, flexShrink: 0 }}
              >
                {placedCount > 0 ? 'Editar' : 'Ubicar'}
              </button>
            )}
          </div>
        );
      })()}

      {showRackAssignModal && batch && (
        <Suspense fallback={null}>
          <BatchRackAssignModal
            isOpen={showRackAssignModal}
            onClose={() => setShowRackAssignModal(false)}
            batch={batch}
            onSaved={(updatedSlots) => {
              setBatch(prev => (prev ? { ...prev, rack_slots: updatedSlots } : prev));
              setSelectedPullRackId(null);
              if (onRefreshBatches) onRefreshBatches();
            }}
            showToast={showToast}
          />
        </Suspense>
      )}

      {/* Preparar (KISS: una sola pantalla, sin pestañas) */}
      {(
        <div ref={brewFormRef} className="animate-entrance">
          <form onSubmit={handleRecipeSubmit}>
            {/* ⚖️ Timemore Dot BLE Smart Scale Bar (hidden when BLE unsupported & disconnected or non-expert) */}
            {(scale.connected || (expertMode && scale.isSupported)) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
                padding: scale.connected ? '9px 12px' : '4px 2px',
                marginBottom: '12px',
                borderRadius: 'var(--r-control)',
                background: scale.connected ? 'var(--ok-bg)' : 'transparent',
                border: scale.connected ? '1.5px solid var(--ok)' : 'none',
                fontSize: '12px'
              }}
            >
              {scale.connected ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Scale size={15} style={{ color: 'var(--ok)' }} />
                    <strong style={{ color: 'var(--ink)' }}>{scale.deviceName || 'Timemore Dot'}</strong>
                    <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '15px', fontWeight: 800, color: 'var(--ink)' }}>
                      {Number.isFinite(scale.weightG) ? scale.weightG.toFixed(1) : '0.0'} g
                    </span>
                    {scale.battery !== null && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '11px', color: 'var(--ink-muted)' }}>
                        {scale.battery}%
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => scale.tare()}
                      style={{
                        minHeight: '44px',
                        padding: '0 14px',
                        borderRadius: 'var(--r-pill)',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-card)',
                        color: 'var(--ink)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Tarar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (scale.weightG >= 1) {
                          handleDoseChange(scale.weightG);
                          if (showToast) showToast(`Dosis fijada en ${scale.weightG.toFixed(1)} g desde Timemore Dot`, { type: 'success' });
                        } else if (showToast) {
                          showToast('Coloca los granos en la balanza (> 1 g) para capturar la dosis.', { type: 'info' });
                        }
                      }}
                      style={{
                        minHeight: '44px',
                        padding: '0 14px',
                        borderRadius: 'var(--r-pill)',
                        border: 'none',
                        background: 'var(--color-crimson)',
                        color: 'var(--on-accent)',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Usar peso como dosis
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--ink-muted)' }}>
                    <Scale size={14} />
                    <span>Balanza Bluetooth (Timemore Dot)</span>
                  </span>
                  <button
                    type="button"
                    disabled={scale.connecting}
                    onClick={() => scale.connect().catch((err) => { if (showToast && err?.message) showToast(err.message, { type: 'error', duration: 4500 }); })}
                    style={{
                      minHeight: '44px',
                      background: 'transparent',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--r-pill)',
                      padding: '0 14px',
                      color: 'var(--accent)',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    {scale.connecting ? 'Conectando…' : 'Conectar balanza'}
                  </button>
                </>
              )}
            </div>
            )}
            {doseAlreadyConsumed && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 12px',
                  marginBottom: '12px',
                  borderRadius: 'var(--r-control)',
                  background: 'var(--ok-bg)',
                  border: '1px solid var(--ok)',
                  fontSize: '12px',
                  color: 'var(--ink)'
                }}
              >
                <Check size={15} style={{ color: 'var(--ok)', flexShrink: 0 }} />
                <span>
                  <strong>Dosis ya descontada</strong>
                  {consumedFromRack && consumedFromRack.rackName
                    ? ` (${consumedFromRack.rackName} · Tubo #${consumedFromRack.position})`
                    : ''}
                  {' — '}al guardar en la bitácora no se volverá a restar otro tubo.
                </span>
              </div>
            )}

            {dialInBadge && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '9px 12px',
                  marginBottom: '12px',
                  borderRadius: 'var(--r-tile)',
                  background: 'var(--accent-bg)',
                  border: '1px solid var(--accent-line)',
                  fontSize: '12px',
                  color: 'var(--ink)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <Sparkles size={14} style={{ color: 'var(--accent-text)', flexShrink: 0 }} aria-hidden="true" />
                  <span style={{ lineHeight: 1.3 }}>
                    <strong>Calibrada de tu última taza:</strong>{' '}
                    <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>{dialInBadge.grind} · {dialInBadge.temperature}°C</span>
                  </span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={revertDialInBadge}
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--r-pill)',
                      minHeight: '44px',
                      padding: '0 14px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: 'var(--ink)',
                      cursor: 'pointer'
                    }}
                  >
                    Revertir
                  </button>
                  <button
                    type="button"
                    aria-label="Cerrar aviso de calibración"
                    onClick={dismissDialInBadge}
                    style={{
                      background: 'transparent',
                      border: 0,
                      minWidth: '44px',
                      minHeight: '44px',
                      padding: 0,
                      color: 'var(--ink-muted)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* V4 Modular Recipe Parameters Grid */}
            <RecipeParamsGrid
              method={method}
              setMethod={(newMethod) => {
                setMethod(newMethod);
                if (aiRecommendation && aiRecommendation.method !== newMethod) {
                  setAiRecommendation(null);
                }
              }}
              doseInG={doseInG}
              setDoseInG={handleDoseChange}
              doseOutG={doseOutG}
              setDoseOutG={setDoseOutG}
              ratioVal={ratioVal}
              setRatioVal={setRatioVal}
              waterTemp={waterTemp}
              setWaterTemp={setWaterTemp}
              brewTime={brewTime}
              setBrewTime={setBrewTime}
              onApplyFamousRecipe={handleApplyFamousRecipe}
              selectedFamousRecipe={selectedFamousRecipe}
              doseAdjustmentFeedback={doseAdjustmentFeedback ? getDoseFeedbackForGrinder(doseAdjustmentFeedback, grinderType)?.deltaText : null}
            />

            {/* Receta Recomendada por IA (compact button + cup style selector when idle, full card when active) */}
            {!aiRecommendation ? (
              <div style={{ marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-muted)' }}>Perfil IA</span>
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
                {method !== 'Espresso' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Snowflake size={13} aria-hidden="true" />
                      <span>Servicio</span>
                    </span>
                    <div style={{ display: 'inline-flex', gap: '5px' }} role="radiogroup" aria-label="Modo de extracción caliente o con hielo">
                      {[
                        { id: 'hot', label: 'Caliente' },
                        { id: 'iced', label: 'Flash Brew (Hielo)' }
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
                <button
                  type="button"
                  className="btn-candy secondary"
                  onClick={() => handleAiRecommend()}
                  disabled={aiLoading}
                  style={{ width: '100%', padding: '10px 12px', fontSize: '12.5px', minHeight: '44px', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
                >
                  <Sparkles size={15} color="var(--barista-accent-honey)" />
                  <span>{aiLoading ? `Diseñando receta IA (${method})…` : `Diseñar Receta IA (${method})`}</span>
                </button>
                <AiBrewLoader
                  loading={aiLoading}
                  method={method}
                  error={aiError}
                  onCancel={handleCancelAiRecommend}
                  onRetry={() => handleAiRecommend(null, null, true)}
                  onUseChampion={() => {
                    const mKey = String(method || '').toLowerCase().split(' ')[0];
                    const match = FAMOUS_RECIPES.find(f => String(f.method || '').toLowerCase().includes(mKey)) || FAMOUS_RECIPES[0];
                    if (match) handleApplyFamousRecipe(match);
                    setAiError('');
                  }}
                />
              </div>
            ) : (
            <div className="candy-card static" style={{ marginBottom: '16px', padding: '14px 12px', backgroundColor: 'var(--bg-card)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                  <span style={{ fontWeight: '700', fontSize: '12px', textTransform: 'uppercase', fontFamily: 'var(--font-heading)' }}>
                    Asistencia IA Barista ({method})
                  </span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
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
                        disabled={aiLoading}
                        onClick={() => { setCupStyle(opt.id); handleAiRecommend(opt.id); }}
                        style={{
                          minHeight: '44px',
                          padding: '0 10px',
                          borderRadius: 'var(--r-pill)',
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                          background: active ? 'var(--accent-bg)' : 'var(--surface)',
                          color: active ? 'var(--accent-text)' : 'var(--ink-muted)',
                          fontSize: '11.5px',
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

              {(aiLoading || aiError) && (
                <AiBrewLoader
                  loading={aiLoading}
                  method={method}
                  error={aiError}
                  onCancel={handleCancelAiRecommend}
                  onRetry={() => handleAiRecommend(null, null, true)}
                  onUseChampion={() => {
                    const mKey = String(method || '').toLowerCase().split(' ')[0];
                    const match = FAMOUS_RECIPES.find(f => String(f.method || '').toLowerCase().includes(mKey)) || FAMOUS_RECIPES[0];
                    if (match) handleApplyFamousRecipe(match);
                    setAiError('');
                  }}
                />
              )}

              <div style={{ marginTop: '12px', padding: '12px', backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--line)', borderRadius: 'var(--r-control)', display: 'flex', flexDirection: 'column', gap: '10px', opacity: aiLoading ? 0.55 : 1, transition: 'opacity 180ms ease' }}>
                  {/* Badges de Parámetros Clave */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', textAlign: 'center' }}>
                    <div style={{ background: 'var(--bg-card)', padding: '8px 6px', borderRadius: 'var(--r-control)', border: '1px solid var(--line)' }}>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>Ratio / Agua</div>
                      <strong style={{ fontSize: '12.5px', fontFamily: 'var(--font-data)', color: 'var(--accent-text)' }}>{aiRecommendation.ratio} ({aiRecommendation.water_total_g || Math.round(doseInG * 15)}g)</strong>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: '8px 6px', borderRadius: 'var(--r-control)', border: '1px solid var(--line)' }}>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>Temp</div>
                      <strong style={{ fontSize: '12.5px', fontFamily: 'var(--font-data)' }}>{String(aiRecommendation.temperature || 93).replace(/°C/i, '')}°C</strong>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: '8px 6px', borderRadius: 'var(--r-control)', border: '1px solid var(--line)' }}>
                      <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>Tiempo</div>
                      <strong style={{ fontSize: '12.5px', fontFamily: 'var(--font-data)' }}>{aiRecommendation.brew_time}</strong>
                    </div>
                  </div>

                  {/* Chips resumen multivariable */}
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', fontSize: '11.5px' }}>
                    {aiRecommendation.brew_mode === 'iced' && aiRecommendation.ice_g && (
                      <span style={{ background: 'var(--cryo-bg)', color: 'var(--cryo-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Snowflake size={10} /> {aiRecommendation.ice_g}g hielo + {aiRecommendation.hot_water_g}g agua
                      </span>
                    )}
                    {aiRecommendation.is_frozen && <span style={{ background: 'var(--cryo-bg)', color: 'var(--cryo-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700' }}>Frozen Dosing (-18°C)</span>}
                    {aiRecommendation.days_since_roast !== null && <span style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Timer size={10} /> Día {aiRecommendation.days_since_roast}</span>}
                    {aiRecommendation.water_profile && <span style={{ background: 'var(--cryo-bg)', color: 'var(--cryo-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Droplet size={10} /> {aiRecommendation.water_profile}</span>}
                    {aiRecommendation.active_grinder_dial && <span style={{ background: 'var(--accent-bg)', color: 'var(--accent-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><SlidersHorizontal size={10} /> {aiRecommendation.active_grinder_dial.grinder_name}: {aiRecommendation.active_grinder_dial.dial}</span>}
                    {aiRecommendation._source === 'groq' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--ok-bg)', color: 'var(--ok-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700' }}>
                        <Sparkles size={11} />
                        <span>{aiRecommendation._model || 'Barista IA'} · Física & Historial</span>
                      </span>
                    )}
                    {(aiRecommendation._source === 'gemini' || aiRecommendation._source === 'gemini_ai') && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--ok-bg)', color: 'var(--ok-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700' }}>
                        <Sparkles size={11} />
                        <span>{aiRecommendation._model || 'Gemini IA'}</span>
                      </span>
                    )}
                    {(aiRecommendation._localCache || aiRecommendation._cache === 'HIT') && (
                      <button
                        type="button"
                        onClick={() => handleAiRecommend(null, null, true)}
                        disabled={aiLoading}
                        style={{
                          background: 'var(--fill)',
                          color: 'var(--ink-2)',
                          border: '1px solid var(--line)',
                          padding: '3px 8px',
                          borderRadius: 'var(--r-pill)',
                          fontWeight: '700',
                          fontSize: '11px',
                          cursor: 'pointer'
                        }}
                      >
                        En caché · Recalcular
                      </button>
                    )}
                    {aiRecommendation._source === 'barista_fallback' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--warn-bg)', color: 'var(--warn-text)', padding: '3px 8px', borderRadius: 'var(--r-pill)', fontWeight: '700' }}>
                        <Zap size={11} />
                        <span>Motor Barista Local</span>
                      </span>
                    )}
                  </div>

                  {/* Nota de estrategia barística */}
                  {aiRecommendation.notes && (
                    <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.45, color: 'var(--ink-2)', padding: '8px 10px', borderRadius: 'var(--r-control)', background: 'var(--bg-card)', border: '1px solid var(--line)' }}>
                      {aiRecommendation.notes}
                    </p>
                  )}

                  {/* Sub-Contenido: Pasos */}
                  {aiRecommendation.steps && (
                    <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: 'var(--ink-muted)', lineHeight: '1.45' }}>
                      {aiRecommendation.steps.map((st, i) => <li key={i} style={{ marginBottom: '4px' }}>{st}</li>)}
                    </ol>
                  )}

                  <button type="button" className="btn-candy primary" onClick={() => handleStartBrewGuide(aiRecommendation)} style={{ width: '100%', marginBottom: '8px', minHeight: '44px', backgroundColor: 'var(--barista-accent-honey)', color: 'var(--on-accent)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                    <Play size={15} fill="currentColor" />
                    <span>Preparar esta receta (IA)</span>
                  </button>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                    <button type="button" className="btn-candy primary" onClick={handleApplyAiRecipe} style={{ flex: 1, padding: '8px', fontSize: '12px', minHeight: '44px' }}>
                      Aplicar al Formulario
                    </button>
                    <button type="button" className="btn-candy secondary" onClick={() => setAiRecommendation(null)} style={{ padding: '8px 14px', fontSize: '12px', minHeight: '44px', margin: 0 }}>
                      Cerrar
                    </button>
                  </div>
                </div>
            </div>
            )}

            {/* V4 Modular Grinder Sync Matrix (molinos por clicks siempre como primario) */}
            <GrinderSyncMatrix
              grinderType={grinderType}
              setGrinderType={handleSelectGrinder}
              jmaxRot={jmaxRot}
              setJmaxRot={(v) => { setJmaxRot(v); updateManualGrinder('jmax', { rot: v, num: jmaxNum, click: jmaxClick }); }}
              jmaxNum={jmaxNum}
              setJmaxNum={(v) => { setJmaxNum(v); updateManualGrinder('jmax', { rot: jmaxRot, num: v, click: jmaxClick }); }}
              jmaxClick={jmaxClick}
              setJmaxClick={(v) => { setJmaxClick(v); updateManualGrinder('jmax', { rot: jmaxRot, num: jmaxNum, click: v }); }}
              kUltraDial={kUltraDial}
              setKUltraDial={(v) => { setKUltraDial(v); updateManualGrinder('k_ultra', v); }}
              odeDial={odeDial}
              setOdeDial={(v) => { setOdeDial(v); updateManualGrinder('ode_gen2', v); }}
              comandanteClicks={comandanteClicks}
              setComandanteClicks={(v) => { setComandanteClicks(v); updateManualGrinder('comandante', v); }}
              femobookClicks={femobookClicks}
              setFemobookClicks={(v) => { setFemobookClicks(v); updateManualGrinder('femobook', v); }}
              kingrinderClicks={kingrinderClicks}
              setKingrinderClicks={(v) => { setKingrinderClicks(v); updateManualGrinder('kingrinder', v); }}
              timemoreClicks={timemoreClicks}
              setTimemoreClicks={(v) => { setTimemoreClicks(v); updateManualGrinder('timemore', v); }}
              baratzaStep={baratzaStep}
              setBaratzaStep={(v) => { setBaratzaStep(v); updateManualGrinder('baratza', v); }}
              updateManualGrinder={updateManualGrinder}
              getGrindString={getGrindString}
            />

            {/* Registro manual sin cronómetro (toggle React determinístico, sin bugs de <details> en iOS) */}
            {isOwner ? (
              <div className="bt-more" style={{ marginTop: '12px', marginBottom: '12px' }}>
                <button
                  type="button"
                  aria-expanded={showManualLog}
                  onClick={() => setShowManualLog(v => !v)}
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    cursor: 'pointer',
                    font: '500 var(--fs-14)/1 var(--font-body)',
                    color: 'var(--accent)',
                    textAlign: 'left'
                  }}
                >
                  <Save size={15} aria-hidden="true" />
                  <span>Registrar extracción sin cronómetro</span>
                  <span style={{ marginLeft: 'auto', font: '500 var(--fs-20)/1 var(--font-data)', color: 'var(--ink-muted)' }}>
                    {showManualLog ? '−' : '+'}
                  </span>
                </button>
                {showManualLog && (
                  <div style={{ paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <div className="bt-tile-k" id="bt-taste-label" style={{ marginBottom: '8px' }}>¿Cómo salió?</div>
                      <div className="bt-taste" role="radiogroup" aria-labelledby="bt-taste-label">
                        {[
                          { id: 'Sub', label: 'Ácido', hint: 'Muele más fino', balance: 'Ácido' },
                          { id: 'En Punto', label: 'Bien', hint: 'Repetir así', balance: 'Dulce' },
                          { id: 'Sobre', label: 'Amargo', hint: 'Muele más grueso', balance: 'Amargo' }
                        ].map(t => (
                          <button
                            key={t.id}
                            type="button"
                            role="radio"
                            aria-checked={sensoryExtraction === t.id}
                            className={`bt-taste-btn${sensoryExtraction === t.id ? ' is-active' : ''}`}
                            onClick={() => { setSensoryExtraction(t.id); setSensoryBalance(t.balance); }}
                          >
                            {t.label}
                            <small>{t.hint}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="barista-btn-secondary"
                      style={{ width: '100%', minHeight: '44px', fontSize: '13.5px' }}
                    >
                      <Save size={16} />
                      <span>Guardar en Bitácora</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              !currentUser && (
                <div style={{ marginTop: '12px', marginBottom: '12px' }}>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="barista-btn-secondary"
                    style={{ width: '100%', minHeight: '44px', fontSize: '13px', opacity: 0.9 }}
                  >
                    ¿Eres el propietario? Iniciar sesión para registrar
                  </button>
                </div>
              )
            )}
          </form>

        </div>
      )}

      {/* Enlace / NFC y App iOS (toggle React determinístico) */}
      {(isOwner || (currentUser && isIosBrowser)) && (
      <div className="bt-more" style={{ marginBottom: '24px' }}>
        <button
          type="button"
          aria-expanded={showNfcPanel}
          onClick={() => setShowNfcPanel(v => !v)}
          style={{
            width: '100%',
            minHeight: '44px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'transparent',
            border: 0,
            padding: 0,
            cursor: 'pointer',
            font: '500 var(--fs-14)/1 var(--font-body)',
            color: 'var(--accent)',
            textAlign: 'left'
          }}
        >
          <Nfc size={16} aria-hidden="true" />
          <span>
            {isOwner && isIosBrowser
              ? 'Enlace, etiqueta NFC y App iOS'
              : isOwner
                ? 'Enlace y etiqueta NFC'
                : 'Abrir en App BeanTag (iOS)'}
          </span>
          <span style={{ marginLeft: 'auto', font: '500 var(--fs-20)/1 var(--font-data)', color: 'var(--ink-muted)' }}>
            {showNfcPanel ? '−' : '+'}
          </span>
        </button>
        {showNfcPanel && (
          <div style={{ paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {currentUser && isIosBrowser && appDeepLinkUrl && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
                paddingBottom: isOwner ? '10px' : 0,
                borderBottom: isOwner ? '1px solid var(--line)' : 'none'
              }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', color: 'var(--color-text-main)', cursor: 'pointer', fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={autoOpenApp}
                    onChange={(e) => toggleAutoOpenApp(e.target.checked)}
                    style={{ accentColor: 'var(--accent)', margin: 0, width: '16px', height: '16px' }}
                  />
                  Abrir siempre automáticamente en la App iOS
                </label>
                <a
                  href={appDeepLinkUrl}
                  className="btn-candy primary"
                  style={{ padding: '6px 12px', fontSize: '12px', fontWeight: 700, margin: 0, whiteSpace: 'nowrap', textDecoration: 'none' }}
                >
                  Abrir en App
                </a>
              </div>
            )}

            {isOwner && appDeepLinkUrl && (
              <div>
                <p style={{ fontSize: '12px', color: 'var(--ink-muted)', margin: '0 0 6px 0', lineHeight: 1.4 }}>
                  <strong style={{ color: 'var(--accent-text)' }}>Enlace directo App iOS (sin Safari):</strong> úsalo en <strong>Apple Atajos → Automatización → NFC → Ejecutar de inmediato → Abrir URL</strong>.
                </p>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    readOnly
                    aria-label="Enlace directo App iOS"
                    className="candy-input"
                    style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-mono)', margin: 0, padding: '8px 10px' }}
                    value={appDeepLinkUrl}
                    onClick={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="barista-btn-primary"
                    style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', whiteSpace: 'nowrap', margin: 0 }}
                    onClick={handleCopyDeepLink}
                  >
                    Copiar App
                  </button>
                </div>
              </div>
            )}

            {isOwner && (
              <div>
                <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 6px 0' }}>
                  URL Web universal de <strong>{batch.name}</strong> (NFC Tools / QR / Android / invitados):
                </p>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input 
                    type="text" 
                    readOnly 
                    aria-label="Enlace directo del lote"
                    className="candy-input" 
                    style={{ flex: 1, minWidth: 0, margin: 0, padding: '8px 10px' }}
                    value={`${window.location.origin}/beantag/?batch=${encodeURIComponent(batch.id)}&action=new_brew`}
                    onClick={(e) => e.target.select()}
                  />
                  <button 
                    type="button" 
                    className="barista-btn-secondary" 
                    style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', whiteSpace: 'nowrap', margin: 0 }}
                    onClick={handleWriteNfc}
                  >
                    Copiar Web
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Sticky Thumb-Zone CTA rendered via Portal onto document.body (immune to ancestor transforms) */}
      {typeof document !== 'undefined' && !isBrewGuideOpen && !shareImage && createPortal(
        (() => {
          const stickyUsesAi = Boolean(aiRecommendation && methodFamilyKey(aiRecommendation.method) === methodFamilyKey(method));
          return (
            <div className="bt-sticky-cta">
              <button
                type="button"
                className="bt-sticky-cta-main"
                onClick={stickyUsesAi ? () => handleStartBrewGuide(aiRecommendation) : startBrewFromForm}
              >
                <Play size={17} fill="currentColor" aria-hidden="true" />
                <span>{stickyUsesAi ? `Empezar · IA (${brewBarMethod || 'Preparar'})` : `Empezar · ${brewBarMethod || 'Preparar'}`}</span>
              </button>
            </div>
          );
        })(),
        document.body
      )}

      {/* Modal de Compartir Sticker & Carta de Cafés */}
      <StickerShareModal
        shareImage={shareImage}
        title={batch?.name ? `Sticker · ${batch.name}` : 'Sticker'}
        shareTemplate={shareTemplate || DEFAULT_CARD_STYLE}
        onChangeTemplate={(id) => {
          setShareTemplate(id);
          handleShareBatchCard(shareIncludeRecipe, id, 'sticker', stickerTransparent, stickerOrientation);
        }}
        stickerOrientation={stickerOrientation}
        onChangeOrientation={(o) => {
          setStickerOrientation(o);
          handleShareBatchCard(shareIncludeRecipe, shareTemplate, 'sticker', stickerTransparent, o);
        }}
        includeRecipe={shareIncludeRecipe}
        onChangeIncludeRecipe={(inc) => {
          setShareIncludeRecipe(inc);
          handleShareBatchCard(inc, shareTemplate, 'sticker', stickerTransparent, stickerOrientation);
        }}
        stickerTransparent={stickerTransparent}
        onChangeTransparent={(transp) => {
          setStickerTransparent(transp);
          handleShareBatchCard(shareIncludeRecipe, shareTemplate, 'sticker', transp, stickerOrientation);
        }}
        shareStatus={shareStatus}
        setShareStatus={setShareStatus}
        onClose={() => { setShareImage(null); setShareStatus(''); }}
        onShareNative={handleNativeShare}
        onCopyText={handleCopyShareText}
      />

      {/* Interactive Barista Brew Guide Modal */}
      {isBrewGuideOpen && (
        <Suspense fallback={null}>
          <BrewGuideModal
            isOpen={isBrewGuideOpen}
            onClose={() => setIsBrewGuideOpen(false)}
            recipe={activeBrewRecipe}
            batch={batch}
            expertMode={expertMode}
            onSaveTunedRecipe={isOwner ? handleSaveTunedRecipe : null}
          />
        </Suspense>
      )}
    </div>
  );
}
