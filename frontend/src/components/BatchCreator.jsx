import React, { useState, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Save, X, ClipboardCopy, Camera, Sparkles, Loader2, Key, Scale } from 'lucide-react';
import { getScaIcon, stripEmojis, getScaColorForNote } from '../utils/scaIcons';
import { apiUrl, apiFetchJson } from '../utils/api';
import { AI_PHOTO_NOTICE } from './LegalLinks';
import { compressImageForOcr } from '../utils/imageCompressor';
import { useSharedTimemoreScale } from '../context/TimemoreScaleContext';
import { isExpertMode } from '../utils/userProfile';

const BatchRackAssignModal = lazy(() => import('./BatchRackAssignModal'));

function parseDecimal(val, fallback) {
  const num = parseFloat(String(val ?? '').replace(',', '.'));
  return Number.isFinite(num) ? num : fallback;
}

function parseIntSafe(val, fallback) {
  const num = parseInt(String(val ?? '').trim(), 10);
  return Number.isFinite(num) ? num : fallback;
}

// Organized Official SCA / World Coffee Research (WCR) Flavor Wheel Structure (9 Main Categories)
const SCA_FLAVOR_STRUCTURE = [
  {
    category: 'Floral',
    subcategories: [
      {
        name: 'Flores',
        tags: ['Manzanilla', 'Rosa', 'Jazmín', 'Flor de café', 'Lavanda', 'Hibisco']
      },
      {
        name: 'Té',
        tags: ['Té negro', 'Té verde', 'Té de manzanilla', 'Bergamota / Earl Grey']
      }
    ]
  },
  {
    category: 'Afrutado',
    subcategories: [
      {
        name: 'Bayas / Frutos rojos',
        tags: ['Mora', 'Frambuesa', 'Arándano', 'Fresa (Frutilla)', 'Grosella negra', 'Cereza silvestre']
      },
      {
        name: 'Cítricos',
        tags: ['Limón', 'Lima', 'Naranja', 'Mandarina', 'Pomelo (Toronja)', 'Bergamota']
      },
      {
        name: 'Fruta deshidratada',
        tags: ['Uvas pasas', 'Ciruela pasa', 'Higo seco', 'Dátil']
      },
      {
        name: 'Frutas de Hueso (Carozo)',
        tags: ['Melocotón (Durazno)', 'Albaricoque (Damasco)', 'Ciruela', 'Cereza']
      },
      {
        name: 'Frutas Tropicales',
        tags: ['Mango', 'Maracuyá (Parchita)', 'Papaya', 'Piña', 'Guayaba', 'Lichi', 'Coco']
      },
      {
        name: 'Otras Frutas',
        tags: ['Manzana roja', 'Manzana verde', 'Pera', 'Uva verde', 'Uva negra', 'Granada']
      }
    ]
  },
  {
    category: 'Dulce',
    subcategories: [
      {
        name: 'Azúcares integrales',
        tags: ['Melaza', 'Jarabe de arce (Maple)', 'Caramelo', 'Miel de abejas', 'Panela / Chancaca', 'Azúcar moreno', 'Mascabado']
      },
      {
        name: 'Aromas dulces & Confitería',
        tags: ['Vainilla', 'Algodón de azúcar', 'Malvavisco (Marshmallow)', 'Dulce de leche (Arequipe)', 'Turrón']
      }
    ]
  },
  {
    category: 'Frutos Secos y Cacao',
    subcategories: [
      {
        name: 'Frutos secos',
        tags: ['Almendra', 'Avellana', 'Nuez', 'Nuez pecana', 'Anacardo (Castaña de cajú)', 'Pistacho', 'Macadamia', 'Maní (Cacahuate)']
      },
      {
        name: 'Cacao & Chocolate',
        tags: ['Chocolate con leche', 'Chocolate negro (70%+)', 'Cacao en polvo', 'Nibs de cacao', 'Licor de cacao', 'Manteca de cacao']
      }
    ]
  },
  {
    category: 'Especias',
    subcategories: [
      {
        name: 'Especias dulces',
        tags: ['Canela', 'Clavo de olor', 'Nuez moscada', 'Anís estrellado', 'Cardamomo']
      },
      {
        name: 'Picantes / Aromáticos',
        tags: ['Pimienta negra', 'Pimienta blanca', 'Jengibre', 'Curri']
      }
    ]
  },
  {
    category: 'Tostado',
    subcategories: [
      {
        name: 'Cereales',
        tags: ['Malta', 'Cebada', 'Avena', 'Pan tostado', 'Grano tostado', 'Galleta graham']
      },
      {
        name: 'Ahumado / Quemado',
        tags: ['Humo de leña', 'Ceniza', 'Madera quemada', 'Carbón', 'Acre']
      },
      {
        name: 'Tabaco & Cuero',
        tags: ['Tabaco de pipa', 'Hojas secas de tabaco', 'Cuero']
      }
    ]
  },
  {
    category: 'Verde / Vegetal',
    subcategories: [
      {
        name: 'Hierbas & Botánicos',
        tags: ['Hierba fresca cortada', 'Heno', 'Menta', 'Eucalipto', 'Romero', 'Salvia', 'Lúpulo']
      },
      {
        name: 'Vegetales',
        tags: ['Vaina de guisante (Arveja)', 'Aceite de oliva', 'Alcachofa']
      },
      {
        name: 'Tierra & Madera',
        tags: ['Tierra húmeda', 'Madera fresca', 'Cedro', 'Musgo']
      }
    ]
  },
  {
    category: 'Ácido / Fermentado',
    subcategories: [
      {
        name: 'Alcohol & Fermentaciones',
        tags: ['Vino tinto', 'Vino blanco', 'Champagne', 'Whiskey / Bourbon', 'Ron', 'Kombucha', 'Fruta licorosa (Sobremadurada)']
      },
      {
        name: 'Ácidos Aromáticos',
        tags: ['Ácido cítrico', 'Ácido málico (Manzana verde)', 'Ácido acético (Vinagre)', 'Ácido láctico (Yogur / Queso suave)', 'Ácido fosfórico']
      }
    ]
  },
  {
    category: 'Defectos / Desviaciones SCA',
    subcategories: [
      {
        name: 'Papel & Madera Rancia',
        tags: ['Cartón húmedo', 'Papel de filtro', 'Madera rancia']
      },
      {
        name: 'Químico & Medicamento',
        tags: ['Medicamento / Fenol', 'Caucho / Goma quemada', 'Petróleo / Queroseno']
      },
      {
        name: 'Humos & Mohos',
        tags: ['Moho / Enmohecido', 'Sucio / Polvo', 'Tierra seca']
      }
    ]
  }
];

export default function BatchCreator({ batchToEdit, onBatchCreated, onRefreshBatches, onBack, onCancel, showToast }) {
  const handleCancel = onBack || onCancel;
  const scale = useSharedTimemoreScale();
  const [createdTubeBatch, setCreatedTubeBatch] = useState(null);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  // Parse initial flavor tags and custom notes if editing
  const getInitialFlavorTags = () => {
    if (!batchToEdit || !batchToEdit.roaster_notes) return [];
    const notesStr = String(batchToEdit.roaster_notes);
    if (notesStr.includes('[Notas: ') && notesStr.includes(']')) {
      const match = notesStr.match(/\[Notas: (.*?)\]/);
      if (match) {
        return match[1].split(',').map(t => t.trim());
      }
    }
    return [];
  };

  const getInitialNotes = () => {
    if (!batchToEdit || !batchToEdit.roaster_notes) return '';
    const notesStr = String(batchToEdit.roaster_notes);
    if (notesStr.includes(' | ')) {
      return notesStr.split(' | ')[1] || '';
    } else if (notesStr.includes('[Notas: ') && notesStr.includes(']')) {
      return ''; // only notes tags existed
    }
    return notesStr;
  };

  const [name, setName] = useState(batchToEdit ? batchToEdit.name : '');
  const [producer, setProducer] = useState(batchToEdit ? batchToEdit.producer : '');
  const [altitude, setAltitude] = useState(batchToEdit ? batchToEdit.altitude || '' : '');
  const [variety, setVariety] = useState(batchToEdit ? batchToEdit.variety || '' : '');
  const [process, setProcess] = useState(batchToEdit ? batchToEdit.process || '' : '');
  const [roaster, setRoaster] = useState(batchToEdit ? batchToEdit.roaster || '' : '');
  const [notes, setNotes] = useState(getInitialNotes());
  const initTotalTubes = batchToEdit ? Math.max(1, Math.min(999, parseIntSafe(batchToEdit.total_doses, 12))) : 12;
  const initRemainingTubes = batchToEdit
    ? Math.max(0, Math.min(initTotalTubes, parseIntSafe(batchToEdit.remaining_doses, initTotalTubes)))
    : 12;
  const [totalDoses, setTotalDoses] = useState(initTotalTubes);
  const [totalDosesInput, setTotalDosesInput] = useState(String(initTotalTubes));
  const [remainingDoses, setRemainingDoses] = useState(initRemainingTubes);
  const [remainingDosesInput, setRemainingDosesInput] = useState(String(initRemainingTubes));
  const [doseWeight, setDoseWeight] = useState(batchToEdit ? batchToEdit.dose_weight || '20.0g' : '20.0g');
  const [storageType, setStorageType] = useState(batchToEdit ? (batchToEdit.storage_type || 'tubes') : 'bag');
  const [bagWeight, setBagWeight] = useState(batchToEdit ? (batchToEdit.total_weight_g || 250) : 250);
  const [remainingBagWeight, setRemainingBagWeight] = useState(
    batchToEdit ? (batchToEdit.remaining_weight_g !== null && batchToEdit.remaining_weight_g !== undefined ? batchToEdit.remaining_weight_g : batchToEdit.total_weight_g || 250) : 250
  );
  const [generatedUrl, setGeneratedUrl] = useState('');
  
  const [origin, setOrigin] = useState(batchToEdit ? batchToEdit.origin || '' : '');
  const [roastLevel, setRoastLevel] = useState(batchToEdit ? batchToEdit.roast_level || 'Medio' : 'Medio');
  const [roastDate, setRoastDate] = useState(batchToEdit ? batchToEdit.roast_date || '' : '');
  const [freezeDate, setFreezeDate] = useState(batchToEdit ? batchToEdit.freeze_date || '' : '');
  const [scaScore, setScaScore] = useState(batchToEdit ? (batchToEdit.sca_score !== null && batchToEdit.sca_score !== undefined ? String(batchToEdit.sca_score) : '') : '');
  const [selectedFlavorTags, setSelectedFlavorTags] = useState(getInitialFlavorTags());
  const [activeTab, setActiveTab] = useState('Floral');

  const toggleFlavorTag = (tagLabel) => {
    const cleanLabel = stripEmojis(tagLabel);
    const hasTag = selectedFlavorTags.some(t => stripEmojis(t) === cleanLabel);
    if (hasTag) {
      setSelectedFlavorTags(selectedFlavorTags.filter(t => stripEmojis(t) !== cleanLabel));
    } else {
      setSelectedFlavorTags([...selectedFlavorTags, tagLabel]);
    }
  };

  const applyTotalDoses = (nextRaw) => {
    const nextTotal = Math.max(1, Math.min(999, parseIntSafe(nextRaw, 1)));
    const prevTotal = Math.max(1, parseIntSafe(totalDoses, 1));
    setTotalDoses(nextTotal);
    setTotalDosesInput(String(nextTotal));
    if (batchToEdit) {
      const prevRem = Math.max(0, parseIntSafe(remainingDoses, 0));
      const delta = nextTotal - prevTotal;
      const nextRem = Math.max(0, Math.min(nextTotal, prevRem + delta));
      setRemainingDoses(nextRem);
      setRemainingDosesInput(String(nextRem));
    } else {
      setRemainingDoses(nextTotal);
      setRemainingDosesInput(String(nextTotal));
    }
  };

  const applyRemainingDoses = (nextRaw) => {
    const nextRem = Math.max(0, Math.min(999, parseIntSafe(nextRaw, 0)));
    setRemainingDoses(nextRem);
    setRemainingDosesInput(String(nextRem));
    if (nextRem > totalDoses) {
      setTotalDoses(nextRem);
      setTotalDosesInput(String(nextRem));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!name || !name.trim()) {
      if (showToast) showToast('Ingresa el nombre del café para guardar el lote.', { type: 'error', duration: 3500 });
      return;
    }
    setIsSubmitting(true);
    const rawSlug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lote';
    const id = batchToEdit ? batchToEdit.id : `${rawSlug}-${Date.now().toString(36).slice(-4)}`;
    
    const combinedNotes = [
      selectedFlavorTags.length > 0 ? `[Notas: ${selectedFlavorTags.join(', ')}]` : '',
      notes
    ].filter(Boolean).join(' | ');

    const parsedDose = parseDecimal(doseWeight, NaN);
    const parsedBag = parseDecimal(bagWeight, NaN);
    const doseWeightNum = (Number.isFinite(parsedDose) && parsedDose > 0) ? parsedDose : (storageType === 'bag' ? 18.0 : 20.0);

    const rawTotalInput = totalDosesInput.trim() === '' ? totalDoses : parseIntSafe(totalDosesInput, totalDoses);
    let safeTotalTubes = Math.max(1, Math.min(999, rawTotalInput));
    const rawRemInput = remainingDosesInput.trim() === '' ? remainingDoses : parseIntSafe(remainingDosesInput, remainingDoses);
    let safeRemainingTubes = Math.max(0, Math.min(999, rawRemInput));

    if (batchToEdit && rawTotalInput !== totalDoses) {
      safeRemainingTubes = Math.max(0, Math.min(safeTotalTubes, safeRemainingTubes + (safeTotalTubes - totalDoses)));
    } else if (safeRemainingTubes > safeTotalTubes) {
      if (rawRemInput !== remainingDoses) safeTotalTubes = safeRemainingTubes;
      else safeRemainingTubes = safeTotalTubes;
    }

    const totalWeightNum = storageType === 'bag'
      ? ((Number.isFinite(parsedBag) && parsedBag > 0) ? parsedBag : 250.0)
      : Number((safeTotalTubes * doseWeightNum).toFixed(1));
    const calculatedDoses = storageType === 'bag' ? Math.max(1, Math.round(totalWeightNum / doseWeightNum)) : safeTotalTubes;

    const payload = {
      name,
      producer: (producer && producer.trim()) || (roaster && roaster.trim()) || (origin && origin.trim()) || 'Especialidad',
      altitude, variety, process, roaster, roaster_notes: combinedNotes,
      dose_weight: `${doseWeightNum.toFixed(1)}g`,
      total_doses: calculatedDoses,
      total_weight_g: totalWeightNum,
      storage_type: storageType,
      origin, roast_level: roastLevel, roast_date: roastDate, freeze_date: freezeDate,
      sca_score: scaScore ? parseDecimal(scaScore, null) : null
    };

    if (batchToEdit && storageType === 'bag') {
      const remNum = parseDecimal(remainingBagWeight, NaN);
      if (Number.isFinite(remNum) && remNum >= 0) {
        payload.remaining_weight_g = remNum;
        payload.remaining_doses = Math.max(0, Math.round(remNum / doseWeightNum));
      }
    } else if (batchToEdit && storageType === 'tubes') {
      payload.remaining_doses = safeRemainingTubes;
      payload.remaining_weight_g = Number((safeRemainingTubes * doseWeightNum).toFixed(1));
    }

    const url = batchToEdit ? apiUrl(`api/batches/${batchToEdit.id}`) : apiUrl('api/batches');
    const method = batchToEdit ? 'PUT' : 'POST';

    // If creating, send the ID in the payload
    if (!batchToEdit) {
      payload.id = id;
    }

    const token = localStorage.getItem('beantag-token');
    const headers = { 
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };

    fetch(url, {
      method,
      headers,
      body: JSON.stringify(payload)
    })
    .then(async res => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al guardar el lote');
      }
      return data;
    })
    .then(data => {
      if (data.success) {
        if (batchToEdit) {
          showToast('Lote actualizado con éxito.', { type: 'success', duration: 2500 });
          if (onBatchCreated) onBatchCreated();
        } else {
          const host = window.location.origin;
          const createdId = data.id || id;
          setGeneratedUrl(`${host}/beantag/?batch=${encodeURIComponent(createdId)}&action=new_brew`);
          if (storageType === 'tubes') {
            showToast('Lote creado. Ahora puedes ubicar tus tubos en un portatubos.', { type: 'success', duration: 3000 });
            if (onRefreshBatches) onRefreshBatches();
            setCreatedTubeBatch({
              id: createdId,
              name: name.trim(),
              roast_level: roastLevel,
              remaining_doses: calculatedDoses
            });
          } else {
            showToast('Lote creado con éxito.', { type: 'success', duration: 2500 });
            if (onBatchCreated) onBatchCreated();
          }
        }
      }
    })
    .catch(err => {
      if (showToast) showToast(err.message, { type: 'error', duration: 4000 });
    })
    .finally(() => setIsSubmitting(false));
  };

  const fileInputRef = useRef(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [tempApiKey, setTempApiKey] = useState('');
  const [pendingScanFile, setPendingScanFile] = useState(null);

  const handleTriggerScan = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const processBagScan = async (file, currentApiKey = '') => {
    const groqKey = (currentApiKey || localStorage.getItem('groq-key') || '').trim();

    setIsScanning(true);
    if (showToast) showToast('Optimizando imagen y analizando bolsa con Barista IA...', { type: 'info', duration: 3000 });

    try {
      // 1. High-speed client-side canvas compression (~250KB JPEG, keeping text razor sharp)
      const compressed = await compressImageForOcr(file, 1600, 0.85);

      // 2. Multimodal OCR API Call (uses system-wide Groq key on server; optional user override)
      const token = localStorage.getItem('beantag-token');
      const headers = {
        'Content-Type': 'application/json',
        'x-ai-provider': 'groq',
        'x-ai-model': 'qwen/qwen3.8-27b',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(groqKey ? { 'x-groq-key': groqKey } : {})
      };
      let data;
      try {
        data = await apiFetchJson('api/ai/scan-bag', {
          method: 'POST',
          timeoutMs: 25000,
          retries: 0,
          headers,
          body: {
            imageBase64: compressed.base64Data,
            mimeType: compressed.mimeType || 'image/jpeg'
          }
        });
      } catch (scanErr) {
        if (scanErr.status === 400 && /clave API/i.test(scanErr.message || '')) {
          setPendingScanFile(file);
          setShowApiKeyModal(true);
          return;
        }
        if (showToast) showToast(`Error al escanear: ${scanErr.message || 'no fue posible analizar la imagen'}`, { type: 'error', duration: 4000 });
        return;
      }
      if (data?.error) {
        if (showToast) showToast(`Error al escanear: ${data.error}`, { type: 'error', duration: 4000 });
        return;
      }

      // Autopopulate fields from Vision AI
      if (data.name) setName(data.name);
      if (data.producer) setProducer(data.producer);
      if (data.origin) setOrigin(data.origin);
      if (data.altitude) setAltitude(data.altitude);
      if (data.variety) setVariety(data.variety);
      if (data.process) setProcess(data.process);
      if (data.roaster) setRoaster(data.roaster);
      if (data.roast_level) setRoastLevel(data.roast_level);
      if (data.roast_date) setRoastDate(data.roast_date);
      if (data.sca_score) setScaScore(String(data.sca_score));
      if (data.roaster_notes) setNotes(data.roaster_notes);
      if (data.sca_flavor_tags && Array.isArray(data.sca_flavor_tags)) {
        setSelectedFlavorTags(data.sca_flavor_tags);
      }

      if (showToast) showToast('¡Bolsa escaneada y datos extraídos con éxito!', { type: 'success', duration: 3500 });
    } catch (err) {
      console.error('OCR Error:', err);
      if (showToast) showToast(`Error al procesar: ${err.message || 'Error de conexión'}`, { type: 'error', duration: 3500 });
    } finally {
      setIsScanning(false);
      setPendingScanFile(null);
    }
  };

  const handleImageSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processBagScan(file);
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(generatedUrl);
    showToast('Enlace copiado al portapapeles.', { type: 'success', duration: 2000 });
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}>
      {/* Hidden File/Camera Input (no capture lock to support both camera and album) */}
      <input 
        type="file" 
        accept="image/*" 
        ref={fileInputRef} 
        onChange={handleImageSelected} 
        onClick={(e) => { e.target.value = null; }}
        style={{ display: 'none' }} 
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <button 
          type="button"
          className="btn-candy" 
          onClick={handleCancel} 
          aria-label="Cancelar y volver"
          style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', padding: '10px 16px', fontSize: '13px' }}
        >
          <X size={18} strokeWidth={2.5} />
          Cancelar
        </button>

        {/* Gemini Camera Scan Trigger */}
        {!batchToEdit && (
          <button 
            type="button" 
            className="btn-candy primary" 
            disabled={isScanning}
            aria-label="Escanear bolsa de café con cámara"
            onClick={handleTriggerScan} 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '8px', 
              margin: 0, 
              fontSize: '13px', 
              minHeight: '44px',
              padding: '10px 16px',
              backgroundColor: 'var(--color-crimson)',
              fontWeight: 'bold'
            }}
          >
            {isScanning ? <Loader2 size={16} className="spin" /> : <Camera size={16} />}
            <span>{isScanning ? 'Escaneando...' : 'Escanear Bolsa (IA)'}</span>
          </button>
        )}
      </div>

      {!batchToEdit && (
        <p style={{ margin: '0 0 12px', fontSize: '12.5px', lineHeight: 1.45, color: 'var(--ink-muted)' }}>{AI_PHOTO_NOTICE}</p>
      )}

      <h2 className="bt-page-title">
        {batchToEdit ? 'Editar café' : 'Nuevo café'}
      </h2>

      <form onSubmit={handleSubmit} noValidate>
        {/* KISS: lo básico a la vista, el resto plegado */}
        <div className="candy-card static" style={{ cursor: 'default', marginBottom: '14px' }}>
          <h4 className="bt-section-title" style={{ margin: '0 0 14px' }}>Lo básico</h4>
          <div className="form-group">
              <label htmlFor="bt-batchcreator-1" className="barista-label">Nombre del Café</label>
              <input id="bt-batchcreator-1" aria-label="Nombre del Café" className="candy-input" value={name} onChange={(e) => setName(e.target.value)} type="text" required placeholder="Ej. Pink Bourbon" />
            </div>
          <div className="form-row">
            <div className="form-group">
                <label htmlFor="bt-batchcreator-3" className="barista-label">Origen</label>
                <input id="bt-batchcreator-3" aria-label="Origen" className="candy-input" value={origin} onChange={(e) => setOrigin(e.target.value)} type="text" placeholder="Ej. Colombia" />
              </div>
            <div className="form-group">
                <label htmlFor="bt-batchcreator-8" className="barista-label">Tueste</label>
                <select id="bt-batchcreator-8" aria-label="Tueste" className="candy-input" value={roastLevel} onChange={(e) => setRoastLevel(e.target.value)}>
                  <option value="Claro">Claro</option>
                  <option value="Medio">Medio</option>
                  <option value="Oscuro">Oscuro</option>
                </select>
              </div>
          </div>
          <div className="form-group">
                <label htmlFor="bt-batchcreator-9" className="barista-label">Fecha de Tueste</label>
                <input id="bt-batchcreator-9" aria-label="Fecha de Tueste" className="candy-input" value={roastDate} onChange={(e) => setRoastDate(e.target.value)} type="date" />
              </div>
        </div>

        <div className="candy-card static" style={{ cursor: 'default', marginBottom: '14px' }}>
              <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '12px', textTransform: 'uppercase', margin: '0 0 10px 0', color: 'var(--color-crimson)', letterSpacing: '0.5px' }}>
                Formato de Almacenamiento
              </h4>

              {/* Segmented Selector: Tubos vs Bolsa */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
                <button
                  type="button"
                  onClick={() => {
                    const safeTotal = Math.max(1, Math.min(999, parseIntSafe(totalDoses, 12)));
                    const safeRem = Math.max(0, Math.min(safeTotal, parseIntSafe(remainingDoses, safeTotal)));
                    setStorageType('tubes');
                    setTotalDoses(safeTotal);
                    setTotalDosesInput(String(safeTotal));
                    setRemainingDoses(safeRem);
                    setRemainingDosesInput(String(safeRem));
                  }}
                  className={`btn-candy ${storageType === 'tubes' ? 'primary' : ''}`}
                  style={{ minHeight: '40px', padding: '8px', fontSize: '13px', fontWeight: 'bold' }}
                >
                  Tubos
                </button>
                <button
                  type="button"
                  onClick={() => setStorageType('bag')}
                  className={`btn-candy ${storageType === 'bag' ? 'primary' : ''}`}
                  style={{ minHeight: '40px', padding: '8px', fontSize: '13px', fontWeight: 'bold' }}
                >
                  Bolsa
                </button>
              </div>

              {storageType === 'tubes' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: batchToEdit ? '12px' : 0 }}>
                    <div className="form-group" style={{ minWidth: 0, marginBottom: 0 }}>
                      <label htmlFor="bt-batchcreator-total-tubes" className="barista-label">{batchToEdit ? 'Tubos Totales' : 'Cantidad de Tubos'}</label>
                      <div className="mono-stepper" style={{ minHeight: '44px' }}>
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Reducir cantidad de tubos"
                          style={{ flex: '0 0 44px', minHeight: '44px', fontSize: '18px' }}
                          onClick={() => applyTotalDoses(totalDoses - 1)}
                        >
                          -
                        </button>
                        <input
                          id="bt-batchcreator-total-tubes"
                          type="text"
                          inputMode="numeric"
                          aria-label={batchToEdit ? 'Tubos Totales' : 'Cantidad de Tubos'}
                          className="stepper-value"
                          value={totalDosesInput}
                          onChange={(e) => setTotalDosesInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                          onBlur={() => applyTotalDoses(totalDosesInput === '' ? totalDoses : totalDosesInput)}
                          style={{ flex: 1, minWidth: 0, width: '100%', padding: '0 4px', fontSize: '16px', fontWeight: 'bold' }}
                        />
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Añadir tubo"
                          style={{ flex: '0 0 44px', minHeight: '44px', fontSize: '18px' }}
                          onClick={() => applyTotalDoses(totalDoses + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {batchToEdit ? (
                      <div className="form-group" style={{ minWidth: 0, marginBottom: 0 }}>
                        <label htmlFor="bt-batchcreator-rem-tubes" className="barista-label">Tubos Restantes</label>
                        <div className="mono-stepper" style={{ minHeight: '44px' }}>
                          <button
                            type="button"
                            className="stepper-btn"
                            aria-label="Reducir tubos restantes"
                            style={{ flex: '0 0 44px', minHeight: '44px', fontSize: '18px' }}
                            onClick={() => applyRemainingDoses(remainingDoses - 1)}
                          >
                            -
                          </button>
                          <input
                            id="bt-batchcreator-rem-tubes"
                            type="text"
                            inputMode="numeric"
                            aria-label="Tubos Restantes"
                            className="stepper-value"
                            value={remainingDosesInput}
                            onChange={(e) => setRemainingDosesInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                            onBlur={() => applyRemainingDoses(remainingDosesInput === '' ? remainingDoses : remainingDosesInput)}
                            style={{ flex: 1, minWidth: 0, width: '100%', padding: '0 4px', fontSize: '16px', fontWeight: 'bold' }}
                          />
                          <button
                            type="button"
                            className="stepper-btn"
                            aria-label="Añadir tubo restante"
                            style={{ flex: '0 0 44px', minHeight: '44px', fontSize: '18px' }}
                            onClick={() => applyRemainingDoses(remainingDoses + 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="form-group" style={{ minWidth: 0, marginBottom: 0 }}>
                        <label htmlFor="bt-batchcreator-13" className="barista-label">Gramos por Tubo</label>
                        <input id="bt-batchcreator-13" aria-label="Gramos por Tubo" className="candy-input" value={doseWeight} onChange={(e) => setDoseWeight(e.target.value)} type="text" inputMode="decimal" />
                      </div>
                    )}
                  </div>

                  {batchToEdit && (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label htmlFor="bt-batchcreator-13" className="barista-label">Gramos por Tubo</label>
                      <input id="bt-batchcreator-13" aria-label="Gramos por Tubo" className="candy-input" value={doseWeight} onChange={(e) => setDoseWeight(e.target.value)} type="text" inputMode="decimal" />
                    </div>
                  )}

                  {(() => {
                    const previewDoseG = Math.max(0.1, parseDecimal(doseWeight, 20.0));
                    const previewTotal = totalDosesInput.trim() === ''
                      ? totalDoses
                      : Math.max(1, Math.min(999, parseIntSafe(totalDosesInput, totalDoses)));
                    const previewRem = remainingDosesInput.trim() === ''
                      ? remainingDoses
                      : Math.max(0, Math.min(previewTotal, parseIntSafe(remainingDosesInput, remainingDoses)));
                    return (
                      <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--color-crimson)', marginTop: '10px', textAlign: 'center' }}>
                        {batchToEdit
                          ? `Stock actual: ${previewRem} de ${previewTotal} tubos (${(previewRem * previewDoseG).toFixed(0)}g restantes)`
                          : `Inventario Inicial: ${(previewTotal * previewDoseG).toFixed(0)}g en ${previewTotal} tubos`}
                      </div>
                    );
                  })()}
                </>
              ) : (
                <>
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label htmlFor="bt-batchcreator-bag" className="barista-label">Peso Inicial de la Bolsa (g)</label>
                    <input
                      id="bt-batchcreator-bag"
                      aria-label="Peso Inicial de la Bolsa (g)"
                      className="candy-input"
                      value={bagWeight}
                      onChange={(e) => setBagWeight(e.target.value)}
                      type="number"
                      inputMode="decimal"
                      style={{ fontWeight: 'bold' }}
                    />
                    <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {[100, 250, 500, 1000].map(preset => (
                        <button
                          key={preset}
                          type="button"
                          className="btn-candy"
                          onClick={() => setBagWeight(preset)}
                          style={{
                            padding: '8px 12px',
                            minHeight: '44px',
                            fontSize: '12px',
                            fontWeight: '700',
                            borderColor: Number(bagWeight) === preset ? 'var(--color-crimson)' : undefined
                          }}
                        >
                          {preset >= 1000 ? `${preset / 1000} kg` : `${preset}g`}
                        </button>
                      ))}
                      {scale.connected ? (
                        <button
                          type="button"
                          className="btn-candy primary"
                          onClick={() => {
                            if (scale.weightG > 0) setBagWeight(Math.round(scale.weightG * 10) / 10);
                          }}
                          style={{ padding: '8px 12px', minHeight: '44px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Scale size={12} />
                          <span>Usar Timemore Dot ({Number.isFinite(scale.weightG) ? scale.weightG.toFixed(1) : '0.0'}g)</span>
                        </button>
                      ) : isExpertMode() ? (
                        <button
                          type="button"
                          className="btn-candy"
                          disabled={scale.connecting}
                          onClick={() => scale.connect().catch((err) => { if (showToast && err?.message) showToast(err.message, { type: 'error' }); })}
                          style={{ padding: '8px 12px', minHeight: '44px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Scale size={12} />
                          <span>{scale.connecting ? 'Conectando…' : 'Conectar Timemore Dot'}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {batchToEdit && (
                    <div className="form-group" style={{ marginBottom: '10px' }}>
                      <label htmlFor="bt-batchcreator-rem-bag" className="barista-label">Stock Actual Restante en Bolsa (g)</label>
                      <input
                        id="bt-batchcreator-rem-bag"
                        aria-label="Stock Actual Restante en Bolsa (g)"
                        className="candy-input"
                        value={remainingBagWeight}
                        onChange={(e) => setRemainingBagWeight(e.target.value)}
                        type="number"
                        inputMode="decimal"
                        style={{ fontWeight: 'bold' }}
                      />
                      {scale.connected && (
                        <div style={{ marginTop: '6px', display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn-candy primary"
                            onClick={() => {
                              if (scale.weightG >= 0) setRemainingBagWeight(Math.round(scale.weightG * 10) / 10);
                            }}
                            style={{ padding: '4px 10px', minHeight: '44px', fontSize: '11px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Scale size={12} />
                            <span>Capturar peso en balanza ({Number.isFinite(scale.weightG) ? scale.weightG.toFixed(1) : '0.0'}g)</span>
                          </button>
                          <button
                            type="button"
                            className="btn-candy"
                            onClick={() => scale.tare()}
                            style={{ padding: '4px 10px', minHeight: '44px', fontSize: '11px', fontWeight: '700' }}
                          >
                            Tarar
                          </button>
                        </div>
                      )}
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                        Ajusta este valor si pesaste la bolsa en tu balanza para calibrar el stock exacto.
                      </div>
                    </div>
                  )}
                  <div className="form-group" style={{ marginBottom: '6px' }}>
                    <label htmlFor="bt-batchcreator-dose" className="barista-label">Dosis Habitual por Extracción (g)</label>
                    <input
                      id="bt-batchcreator-dose"
                      aria-label="Dosis Habitual (g)"
                      className="candy-input"
                      value={doseWeight}
                      onChange={(e) => setDoseWeight(e.target.value)}
                      type="text"
                      inputMode="decimal"
                      placeholder="18.0g"
                    />
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--color-crimson)', marginTop: '10px', textAlign: 'center' }}>
                    Inventario Inicial: {bagWeight}g (~{Math.floor((parseFloat(bagWeight) || 0) / (parseFloat(doseWeight) || 18.0))} extracciones estimadas)
                  </div>
                </>
              )}
            </div>

        <div className="bt-more candy-card static" style={{ cursor: 'default', marginBottom: '14px' }}>
          <button
            type="button"
            aria-expanded={showMoreDetails}
            onClick={() => setShowMoreDetails((v) => !v)}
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
            <span>Más detalles (opcional)</span>
            <span style={{ marginLeft: 'auto', font: '500 var(--fs-20)/1 var(--font-data)', color: 'var(--ink-muted)' }}>
              {showMoreDetails ? '−' : '+'}
            </span>
          </button>
          {showMoreDetails && (
          <div style={{ paddingTop: '8px' }}>
            <div className="form-row">
              <div className="form-group">
              <label htmlFor="bt-batchcreator-2" className="barista-label">Productor / Finca</label>
              <input id="bt-batchcreator-2" aria-label="Productor / Finca" className="candy-input" value={producer} onChange={(e) => setProducer(e.target.value)} type="text" placeholder="Ej. Nestor Lasso / El Diviso" />
            </div>
              <div className="form-group">
                <label htmlFor="bt-batchcreator-7" className="barista-label">Tostador</label>
                <input id="bt-batchcreator-7" aria-label="Tostador" className="candy-input" value={roaster} onChange={(e) => setRoaster(e.target.value)} type="text" placeholder="Ej. Coffee Circular" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="bt-batchcreator-4" className="barista-label">Varietal</label>
                <input id="bt-batchcreator-4" aria-label="Varietal" className="candy-input" value={variety} onChange={(e) => setVariety(e.target.value)} type="text" placeholder="Ej. Bourbon" />
              </div>
              <div className="form-group">
                <label htmlFor="bt-batchcreator-6" className="barista-label">Proceso</label>
                <input id="bt-batchcreator-6" aria-label="Proceso" className="candy-input" value={process} onChange={(e) => setProcess(e.target.value)} type="text" placeholder="Ej. Anaeróbico" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="bt-batchcreator-5" className="barista-label">Altitud</label>
                <input id="bt-batchcreator-5" aria-label="Altitud" className="candy-input" value={altitude} onChange={(e) => setAltitude(e.target.value)} type="text" placeholder="Ej. 1800 msnm" />
              </div>
              <div className="form-group">
                <label htmlFor="bt-batchcreator-10" className="barista-label">Fecha de Congelado</label>
                <input id="bt-batchcreator-10" aria-label="Fecha de Congelado" className="candy-input" value={freezeDate} onChange={(e) => setFreezeDate(e.target.value)} type="date" />
              </div>
            </div>
            <div className="form-group">
                <label htmlFor="bt-batchcreator-11" className="barista-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Puntuación SCA / Catación</span>
                  {scaScore && parseFloat(scaScore) >= 80 && (
                    <span style={{ color: 'var(--color-crimson)', fontWeight: '700', fontSize: '12px', letterSpacing: '0.3px' }}>
                      {parseFloat(scaScore) >= 90 ? 'Excepcional (90+)' : (parseFloat(scaScore) >= 85 ? 'Excelente (85-89)' : 'Especialidad (80-84)')}
                    </span>
                  )}
                </label>
                <input id="bt-batchcreator-11" aria-label="Puntuación SCA / Catación"
                  className="candy-input"
                  value={scaScore}
                  onChange={(e) => setScaScore(e.target.value)}
                  type="number"
                  step="0.25"
                  min="0"
                  max="100"
                  placeholder="Ej. 87.5"
                />
              </div>
            <div className="form-group" style={{ marginTop: '0px' }}>
                <label className="barista-label" style={{ marginBottom: '12px' }}>
                  Rueda de Sabores SCA
                </label>
                
                {/* Selection Summary */}
                {selectedFlavorTags.length > 0 && (
                  <div style={{ marginBottom: '14px', padding: '12px', backgroundColor: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--r-control)' }}>
                    <span style={{ fontSize: '12px', color: 'var(--ink-muted)', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '8px', letterSpacing: '0.5px' }}>
                      Seleccionados ({selectedFlavorTags.length}):
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(Array.isArray(selectedFlavorTags) ? selectedFlavorTags : []).map((tag, i) => {
                        const colors = getScaColorForNote(tag);
                        return (
                          <span key={i} className="bt-note bt-note-sca" style={{
                            '--note-icon': colors.border,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '5px 10px',
                            borderRadius: 'var(--r-pill)',
                            fontSize: '12px',
                            fontWeight: '600'
                          }}>
                            <span style={{ color: colors.border, display: 'inline-flex', alignItems: 'center' }}>
                              {getScaIcon(tag, 13, 2.3)}
                            </span>
                            {stripEmojis(tag)}
                            <button 
                              type="button" 
                              aria-label={`Quitar nota ${stripEmojis(tag)}`}
                              onClick={() => toggleFlavorTag(tag)}
                              style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '0 0 0 2px', fontWeight: '700', fontSize: '15px', display: 'flex', alignItems: 'center', minWidth: '22px', minHeight: '22px', justifyContent: 'center' }}
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Horizontal Scrollable Tabs */}
                <div style={{ 
                  display: 'flex', 
                  overflowX: 'auto', 
                  overscrollBehaviorX: 'contain',
                  WebkitOverflowScrolling: 'touch',
                  width: '100%',
                  boxSizing: 'border-box',
                  gap: '8px', 
                  marginBottom: '14px', 
                  paddingBottom: '6px',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none'
                }} className="hide-scrollbar">
                  {SCA_FLAVOR_STRUCTURE.map((catGroup) => {
                    const isActive = activeTab === catGroup.category;
                    return (
                      <button
                        key={catGroup.category}
                        type="button"
                        onClick={() => setActiveTab(catGroup.category)}
                        style={{
                          padding: '8px 14px',
                          minHeight: '40px',
                          fontFamily: 'var(--font-body)',
                          fontSize: '12px',
                          fontWeight: isActive ? 700 : 600,
                          border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                          borderRadius: 'var(--r-pill)',
                          whiteSpace: 'nowrap',
                          backgroundColor: isActive ? 'var(--accent-bg)' : 'var(--surface)',
                          color: isActive ? 'var(--accent-text)' : 'var(--ink)',
                          cursor: 'pointer',
                          transition: 'var(--transition-ui)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        {getScaIcon(catGroup.category, 14, 2.3)}
                        {catGroup.category}
                      </button>
                    );
                  })}
                </div>

                {/* Active Tab Panel */}
                {(() => {
                  const activeCatGroup = SCA_FLAVOR_STRUCTURE.find(c => c.category === activeTab);
                  if (!activeCatGroup) return null;
                  return (
                    <div style={{
                      padding: '14px',
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--r-control)'
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {activeCatGroup.subcategories.map((sub, sIdx) => (
                          <div key={sIdx} style={{ 
                            display: 'flex', 
                            flexDirection: 'column', 
                            gap: '8px', 
                            paddingTop: sIdx > 0 ? '10px' : '0', 
                            borderTop: sIdx > 0 ? '1px dashed var(--line)' : 'none' 
                          }}>
                            <span style={{ fontSize: '12px', color: 'var(--ink-muted)', fontWeight: '700' }}>
                              {sub.name}
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                              {sub.tags.map((tag, tIdx) => {
                                const isSelected = selectedFlavorTags.some(t => stripEmojis(t) === tag);
                                const colors = getScaColorForNote(tag);
                                return (
                                  <button
                                    key={tIdx}
                                    type="button"
                                    className={isSelected ? 'bt-note-sca' : undefined}
                                    style={{
                                      '--note-icon': colors.border,
                                      padding: '8px 12px',
                                      minHeight: '44px',
                                      fontFamily: 'var(--font-body)',
                                      fontSize: '12px',
                                      border: isSelected
                                        ? `1.5px solid color-mix(in oklab, ${colors.border} 55%, transparent)`
                                        : '1px solid var(--line)',
                                      borderRadius: 'var(--r-pill)',
                                      cursor: 'pointer',
                                      backgroundColor: isSelected
                                        ? `color-mix(in oklab, ${colors.border} 14%, var(--surface))`
                                        : 'var(--fill)',
                                      color: 'var(--ink)',
                                      transition: 'var(--transition-ui)',
                                      fontWeight: isSelected ? '700' : '500',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px'
                                    }}
                                    onClick={() => toggleFlavorTag(tag)}
                                  >
                                    <span style={{ color: colors.border, display: 'inline-flex', alignItems: 'center' }}>
                                      {getScaIcon(tag, 13, 2.3)}
                                    </span>
                                    {tag}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            <div className="form-group">
                <label htmlFor="bt-batchcreator-12" className="barista-label">Notas de Cata Adicionales</label>
                <input id="bt-batchcreator-12" aria-label="Notas de Cata Adicionales" className="candy-input" value={notes} onChange={(e) => setNotes(e.target.value)} type="text" placeholder="Ej. Fresa, chocolate, cuerpo sedoso" />
              </div>
          </div>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="btn-candy primary" style={{ width: '100%', minHeight: '48px', marginTop: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '15px', fontWeight: 'bold', opacity: isSubmitting ? 0.7 : 1 }}>
          <Save size={20} strokeWidth={2.5} />
          {isSubmitting ? 'Guardando...' : (batchToEdit ? 'Guardar Cambios' : 'Guardar café')}
        </button>
      </form>

      {!batchToEdit && generatedUrl && (
        <div className="instr-box" style={{ marginTop: '14px' }}>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '14px', marginTop: 0 }}>Enlace Único de Lote NFC</h3>
          <p style={{ fontSize: '12px', marginTop: 0 }}>Escribe este enlace en tus tags NFC usando la app "NFC Tools":</p>
          
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input className="candy-input" value={generatedUrl} readOnly style={{ fontFamily: 'var(--font-mono)', flex: 1, minWidth: 0 }} />
            <button type="button" className="btn-candy primary" style={{ margin: 0, flexShrink: 0, display: 'flex', alignItems: 'center', gap: '6px' }} onClick={copyUrl}>
              <ClipboardCopy size={16} strokeWidth={2.5} />
              Copiar
            </button>
          </div>
        </div>
      )}

      {/* Modal para configurar la API Key de Barista IA en sitio */}
      {showApiKeyModal && typeof document !== 'undefined' && (() => {
        const aiProvider = localStorage.getItem('beantag-ai-provider') || 'groq';
        return createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Configurar API Key de IA"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setShowApiKeyModal(false);
                setPendingScanFile(null);
                setTempApiKey('');
              }
            }}
            tabIndex={-1}
            style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 'var(--z-modal)',
            padding: '16px'
          }}>
            <div className="candy-card static" style={{
              maxWidth: '440px',
              width: '100%',
              padding: '24px',
              backgroundColor: 'var(--bg-card)',
              border: '2px solid var(--border-color)',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.35)',
              position: 'relative'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: 'var(--r-control)',
                  background: 'var(--bg-header)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '1.5px solid var(--border-color)'
                }}>
                  <Key size={20} color="var(--color-crimson)" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontFamily: 'var(--font-heading)', textTransform: 'uppercase' }}>
                    Configurar API Key de Barista IA
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {aiProvider === 'groq' ? 'Barista IA • Visión OCR Multimodal' : 'Google AI Studio • Visión OCR Multimodal'}
                  </span>
                </div>
              </div>

              <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: 1.45, margin: '0 0 14px 0' }}>
                Para que la IA reconozca automáticamente la bolsa de café, varietal, proceso y notas SCA a partir de una foto, introduce tu clave API personal (opcional si usas la cascada del servidor).
              </p>

              <div style={{ marginBottom: '14px' }}>
                <label htmlFor="bt-batchcreator-14" className="barista-label" style={{ marginBottom: '6px' }}>
                  {aiProvider === 'groq' ? 'Clave API personal (gsk_...)' : 'Clave API de Gemini (AIzaSy...)'}
                </label>
                <input id="bt-batchcreator-14" 
                  type="password"
                  className="candy-input"
                  autoFocus
                  value={tempApiKey}
                  onChange={(e) => setTempApiKey(e.target.value)}
                  placeholder={aiProvider === 'groq' ? 'gsk_...' : 'AIzaSy...'}
                  style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-mono)', fontSize: '13px' }}
                />
                {aiProvider === 'groq' ? (
                  <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    Puedes obtener tu clave gratis en{' '}
                    <a 
                      href="https://console.groq.com/keys" 
                      target="_blank" 
                      rel="noreferrer"
                      style={{ color: 'var(--color-crimson)', fontWeight: 'bold', textDecoration: 'underline' }}
                    >
                      console.groq.com
                    </a>
                  </div>
                ) : (
                  <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    Puedes obtener tu clave gratis en{' '}
                    <a 
                      href="https://aistudio.google.com/app/apikey" 
                      target="_blank" 
                      rel="noreferrer"
                      style={{ color: 'var(--color-crimson)', fontWeight: 'bold', textDecoration: 'underline' }}
                    >
                      aistudio.google.com
                    </a>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-candy"
                  onClick={() => {
                    setShowApiKeyModal(false);
                    setPendingScanFile(null);
                    setTempApiKey('');
                  }}
                  style={{ padding: '8px 14px', fontSize: '12px' }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-candy primary"
                  onClick={() => {
                    const key = tempApiKey.trim();
                    if (!key) {
                      if (showToast) showToast('Por favor introduce tu clave API.', { type: 'error', duration: 2500 });
                      return;
                    }
                    if (aiProvider === 'groq') {
                      localStorage.setItem('groq-key', key);
                    } else {
                      localStorage.setItem('gemini-api-key', key);
                    }
                    setShowApiKeyModal(false);
                    setTempApiKey('');
                    if (showToast) showToast('Clave API guardada con éxito.', { type: 'success', duration: 2000 });
                    
                    if (pendingScanFile) {
                      processBagScan(pendingScanFile, key);
                    } else if (fileInputRef.current) {
                      fileInputRef.current.click();
                    }
                  }}
                  style={{ padding: '8px 16px', fontSize: '12px', fontWeight: 'bold' }}
                >
                  Guardar y Escanear
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
      {createdTubeBatch && (
        <Suspense fallback={null}>
          <BatchRackAssignModal
            isOpen={Boolean(createdTubeBatch)}
            onClose={() => {
              setCreatedTubeBatch(null);
              if (onBatchCreated) onBatchCreated();
            }}
            batch={createdTubeBatch}
            onSaved={() => {
              if (onRefreshBatches) onRefreshBatches();
            }}
            showToast={showToast}
          />
        </Suspense>
      )}
    </div>
  );
}