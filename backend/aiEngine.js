/**
 * BeanTag AI Core Engine & Resilient Barista Fallback System
 * Handles Gemini API requests with retry backoff, model cascading,
 * and deterministic offline barista extraction physics.
 */

const VALID_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
// Read apart from the phrase: these models say aloud everything that comes in "text"
const GEMINI_TTS_STYLE = 'Barista que guía en español latinoamericano neutro: tono cálido, claro, tranquilo y natural.';
const VALID_TTS_VOICES = new Set(['Kore', 'Aoede', 'Puck', 'Charon', 'Zephyr', 'Sulafat']);

// Strict OpenAPI schema for Gemini Structured Outputs on /api/recommend-recipe
const RECIPE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['grind_microns', 'temperature', 'water_total_g', 'notes', 'pours'],
  properties: {
    grind_microns: { type: 'INTEGER' },
    temperature: { type: 'NUMBER' },
    water_total_g: { type: 'INTEGER' },
    dose_in_g: { type: 'NUMBER' },
    notes: { type: 'STRING' },
    pours: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['phase_type', 'label', 'water_g', 'duration_sec', 'valve', 'description'],
        properties: {
          phase_type: {
            type: 'STRING',
            enum: ['bloom', 'pour', 'agitation', 'steep', 'drawdown', 'press', 'preinfusion', 'extraction']
          },
          label: { type: 'STRING' },
          water_g: { type: 'INTEGER' },
          duration_sec: { type: 'INTEGER' },
          valve: {
            type: 'STRING',
            enum: ['closed', 'half', 'open', 'none']
          },
          description: { type: 'STRING' }
        }
      }
    }
  }
};

/**
 * Tolerant JSON object extractor/parser: handles markdown fences, single-line // comments
 * outside string literals, trailing commas, and leading/trailing prose.
 */
function safeParseJsonObject(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Respuesta vacía del modelo IA');
  }
  let clean = rawText.replace(/```json/gi, '').replace(/```/gi, '').trim();
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    clean = clean.slice(firstBrace, lastBrace + 1);
  }
  try {
    return JSON.parse(clean);
  } catch (_) {
    // Strip single-line // comments outside quoted strings & trailing commas
    let stripped = '';
    let inStr = false;
    let esc = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (esc) {
        stripped += ch;
        esc = false;
        continue;
      }
      if (ch === '\\' && inStr) {
        stripped += ch;
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        stripped += ch;
        continue;
      }
      if (!inStr && ch === '/' && clean[i + 1] === '/') {
        while (i < clean.length && clean[i] !== '\n') i++;
        stripped += '\n';
        continue;
      }
      stripped += ch;
    }
    const noTrailing = stripped.replace(/,\s*([}\]])/g, '$1').trim();
    return JSON.parse(noTrailing);
  }
}

/**
 * Wraps raw mono/stereo PCM bytes into a standard 44-byte RIFF/WAVE header buffer.
 */
function wrapPcmAsWav(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const safePcm = Buffer.isBuffer(pcmBuffer) ? pcmBuffer : Buffer.from(pcmBuffer || []);
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + safePcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(safePcm.length, 40);
  return Buffer.concat([header, safePcm]);
}

/**
 * Generates natural Spanish barista speech audio (WAV) via Gemini TTS.
 */
async function callGeminiTts(text, apiKey, voiceName = 'Kore', timeoutMs = 10000) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new Error('No se ha configurado una clave API de Gemini válida para TTS.');
  }
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    throw new Error('Texto vacío para síntesis de voz.');
  }
  const cleanKey = apiKey.trim();
  const safeVoice = VALID_TTS_VOICES.has(voiceName) ? voiceName : 'Kore';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent`;

  const payload = {
    contents: [
      {
        parts: [
          {
            text: cleanText,
            speechMetadata: { style: GEMINI_TTS_STYLE }
          }
        ]
      }
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: safeVoice
          }
        }
      }
    }
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg = errData.error?.message || `HTTP ${response.status}`;
      const err = new Error(`Error TTS de Gemini (${response.status}): ${errMsg}`);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find(p => p?.inlineData?.data);
    if (!audioPart) {
      throw new Error('Respuesta TTS sin audio inlineData.');
    }

    const mimeType = String(audioPart.inlineData.mimeType || 'audio/pcm').toLowerCase();
    const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
    if (rawBuf.length === 0) {
      throw new Error('Buffer de audio TTS vacío.');
    }

    let audioBuffer = rawBuf;
    let contentType = 'audio/wav';
    if (mimeType.includes('mpeg') || mimeType.includes('mp3')) {
      contentType = 'audio/mpeg';
    } else if (rawBuf.toString('latin1', 0, 4) !== 'RIFF') { // raw PCM: the phone needs a WAV header
      const rateMatch = mimeType.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
      audioBuffer = wrapPcmAsWav(rawBuf, Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 24000, 1, 16);
    }

    return {
      audioBuffer,
      contentType,
      voice: safeVoice,
      model: GEMINI_TTS_MODEL
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError' || controller.signal.aborted) {
      throw new Error(`Timeout de ${timeoutMs}ms excedido en Gemini TTS`);
    }
    throw err;
  }
}

/**
 * Sanitizes model name: maps deprecated/invalid model names to supported Google AI Studio models.
 */
function sanitizeModel(requestedModel) {
  if (!requestedModel || typeof requestedModel !== 'string' || requestedModel.trim() === '') {
    return DEFAULT_GEMINI_MODEL;
  }
  const clean = requestedModel.trim().toLowerCase();
  if (VALID_GEMINI_MODELS.includes(clean)) {
    return clean;
  }
  if (clean.includes('lite')) return FALLBACK_GEMINI_MODEL;
  return DEFAULT_GEMINI_MODEL;
}

/**
 * Converts 1Zpresso J-Max total clicks to { rot, num, click, string }
 * J-Max specs: 90 clicks per rotation, 10 clicks per number, 8.8 microns per click.
 */
function clicksToJMax(totalClicks) {
  const safeClicks = Math.max(0, Math.round(totalClicks));
  const rot = Math.floor(safeClicks / 90);
  const rem = safeClicks % 90;
  const num = Math.floor(rem / 10);
  const click = rem % 10;
  return {
    rot,
    num,
    click,
    display: `${rot}.${num}.${click}`
  };
}

/**
 * Converts J-Max { rot, num, click } to total clicks from zero
 */
function jMaxToClicks(rot = 0, num = 0, click = 0) {
  return (parseInt(rot, 10) || 0) * 90 + (parseInt(num, 10) || 0) * 10 + (parseInt(click, 10) || 0);
}

/**
 * Converts 1Zpresso J-Max total clicks to physical D50 microns (inverse of micronsToJMax).
 */
function jMaxClicksToMicrons(totalClicks) {
  const c = parseInt(totalClicks, 10) || 0;
  if (c <= 135) return Math.max(180, Math.round(180 + ((c - 90) / 45) * 140));
  if (c <= 185) return Math.round(320 + ((c - 135) / 50) * 300);
  if (c <= 222) return Math.round(620 + ((c - 185) / 37) * 160);
  return Math.min(1300, Math.round(780 + ((c - 222) / 63) * 370));
}

const IS_AEROPRESS_GO_RE = /\baeropress\s*go\b/i;

/**
 * Returns physical chamber capacity in ml/g for chamber-limited brewers, or null if unrestricted.
 */
function getChamberMaxForMethod(method) {
  const m = String(method || '').toLowerCase();
  if (IS_AEROPRESS_GO_RE.test(m)) return 210;
  if (m.includes('aeropress') || m.includes('aero')) return 250;
  if (m.includes('pulsar')) return 400;
  if (m.includes('switch')) return 350;
  return null;
}

/**
 * Water per gram of coffee that is still drinkable for each method: [min, max, default].
 */
function getRatioLimits(method) {
  const m = String(method || '').toLowerCase();
  if (m.includes('espresso')) return [1, 4, 2.2];
  if (m.includes('moka')) return [6, 14, 9];
  if (m.includes('aero')) return [5, 18, 14.3];
  if (m.includes('prensa') || m.includes('french')) return [10, 20, 15];
  return [12, 20, 16];
}

function isDrinkableRatio(method, waterG, doseG) {
  const [min, max] = getRatioLimits(method);
  const ratio = waterG / doseG;
  return ratio >= min && ratio <= max;
}

const WATER_PROFILES = {
  soft_purified: {
    id: 'soft_purified',
    label: 'Bidón 20L / Benedictino (<35 ppm)',
    tdsRange: '<35 ppm',
    tempDelta: 0,
    micronDelta: 0,
    desc: 'ultra-blanda (<35 ppm TDS, baja dureza GH y muy bajo KH)'
  },
  sca_balanced: {
    id: 'sca_balanced',
    label: 'SCA Balanceada (60–90 ppm)',
    tdsRange: '60–90 ppm',
    tempDelta: 0,
    micronDelta: 15,
    desc: 'balanceada SCA (60-90 ppm TDS, buffer óptimo para dulzor y claridad)'
  },
  filtered_medium: {
    id: 'filtered_medium',
    label: 'Agua Filtrada Media (100–160 ppm)',
    tdsRange: '100–160 ppm',
    tempDelta: 1,
    micronDelta: -15,
    desc: 'filtrada media (100-160 ppm TDS, alcalinidad moderada)'
  },
  hard_tap: {
    id: 'hard_tap',
    label: 'Agua de Llave / Dura (>180 ppm)',
    tdsRange: '>180 ppm',
    tempDelta: 1,
    micronDelta: -25,
    desc: 'agua dura (>180 ppm TDS, alta alcalinidad amortiguadora)'
  }
};

function normalizeWaterProfileId(id) {
  const clean = String(id || '').trim().toLowerCase();
  return WATER_PROFILES[clean] ? clean : 'soft_purified';
}

/**
 * Computes a deterministic water guidance profile calibrated to the selected water chemistry.
 */
function computeWaterProfile(roastLevel, method, waterProfileId = 'soft_purified') {
  const m = String(method || '').toLowerCase();
  const r = String(roastLevel || '').toLowerCase();
  const wp = WATER_PROFILES[normalizeWaterProfileId(waterProfileId)];

  if (wp.id === 'sca_balanced') {
    if (m.includes('espresso')) return `${wp.label} · Balance ideal en crema y dulzor sin exceso de acidez`;
    if (/claro|light|n[oó]rdico|nordic/.test(r)) return `${wp.label} · Buffer óptimo para notas florales limpias`;
    return `${wp.label} · Extracción estándar calibrada para balance y cuerpo`;
  }
  if (wp.id === 'filtered_medium') {
    return `${wp.label} · Ajuste levemente más fino y +1°C para sostener acidez viva`;
  }
  if (wp.id === 'hard_tap') {
    return `${wp.label} · Molienda -25 µm y +1°C para compensar alcalinidad y rescatar brillo`;
  }

  if (m.includes('espresso')) {
    return 'Bidón 20L / Benedictino (<35 ppm) · Pre-infusión 6-8s para dulzor y cuerpo';
  }
  if (/oscuro|dark|franc|italian/.test(r)) {
    return 'Bidón 20L / Benedictino (<35 ppm) · Ideal para dulzor limpio sin amargor';
  }
  if (/claro|light|n[oó]rdico|nordic/.test(r)) {
    return 'Bidón 20L / Benedictino (<35 ppm) · Extracción fina y caliente para redondear acidez';
  }
  return 'Bidón 20L / Benedictino (<35 ppm) · Calibrada para agua purificada ultra-blanda';
}
/**
 * Returns roast-level degassing window { readyFrom, peakUntil } in days.
 * Aligned with frontend/src/utils/roast.js: oscuro 4-21d, medio 7-28d, claro 10-35d.
 */
function getDegassingWindow(roastLevel) {
  const r = String(roastLevel || '').toLowerCase();
  if (/oscuro|dark|franc|italian/.test(r)) {
    return { readyFrom: 4, peakUntil: 21 };
  }
  if (/claro|light|n[oó]rdico|nordic|filtr/.test(r)) {
    return { readyFrom: 10, peakUntil: 35 };
  }
  return { readyFrom: 7, peakUntil: 28 };
}

/**
 * Calculates days elapsed since roast date, pausing at freeze_date if frozen.
 * Backward-compatible: if the 2nd argument is a Date instance, it is used as refDate.
 * Returns null if roastDateStr is null, undefined, or invalid.
 */
function calculateDaysSinceRoast(roastDateStr, freezeDateOrRef = null, refDate = new Date()) {
  if (!roastDateStr || typeof roastDateStr !== 'string' || roastDateStr.trim() === '') return null;
  const roastTime = new Date(roastDateStr).getTime();
  if (Number.isNaN(roastTime)) return null;

  let effectiveRef = refDate instanceof Date ? refDate : new Date(refDate);
  let freezeTime = NaN;

  if (freezeDateOrRef instanceof Date) {
    effectiveRef = freezeDateOrRef;
  } else if (typeof freezeDateOrRef === 'string' && freezeDateOrRef.trim() !== '') {
    freezeTime = new Date(freezeDateOrRef).getTime();
  }

  const endTime = !Number.isNaN(freezeTime)
    ? freezeTime
    : (!Number.isNaN(effectiveRef.getTime()) ? effectiveRef.getTime() : Date.now());
  const diffDays = Math.floor((endTime - roastTime) / 86400000);
  return Math.max(0, diffDays);
}

/**
 * Checks whether the batch is stored frozen in cellar (cava at -18°C).
 */
function isFrozenBatch(batch) {
  if (!batch) return false;
  return Boolean(batch.freeze_date && String(batch.freeze_date).trim() !== '');
}

/**
 * Converts physical target microns (D50) to 1Zpresso J-Max setting.
 * Range: Espresso 1.1.0-1.4.5 (~100-135 clics), AeroPress 1.8.5-2.1.0, V60 2.2.0-2.4.0 (~200-216 clics),
 * Pulsar Mini 2.3.5-2.5.5 (~212-230 clics), Chemex 2.6.0-2.8.5, French Press 2.9.0-3.2.0.
 */
function micronsToJMax(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    // Espresso: 180 - 320 µm -> 90 to 135 clics (1.0.0 - 1.4.5)
    clicks = Math.round(90 + ((safeM - 180) / 140) * 45);
  } else if (safeM <= 620) {
    // Moka / AeroPress: 320 - 620 µm -> 135 to 185 clics (1.4.5 - 2.0.5)
    clicks = Math.round(135 + ((safeM - 320) / 300) * 50);
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 185 to 222 clics (2.0.5 - 2.4.2)
    clicks = Math.round(185 + ((safeM - 620) / 160) * 37);
  } else {
    // Chemex / Prensa Francesa: 780 - 1150 µm -> 222 to 285 clics (2.4.2 - 3.1.5)
    clicks = Math.round(222 + ((safeM - 780) / 370) * 63);
  }
  const clampedClicks = Math.max(70, Math.min(330, clicks));
  const jmaxObj = clicksToJMax(clampedClicks);
  return {
    ...jmaxObj,
    totalClicks: clampedClicks
  };
}

/**
 * Converts physical target microns (D50) to 1Zpresso K-Ultra dial setting (0.0 to 15.0).
 * 100 clicks per rotation, 10 divisions per number.
 * Espresso: 3.0 - 4.2 | AeroPress: 5.8 - 6.6 | V60: 7.2 - 8.2 | Pulsar Mini: 7.8 - 8.8 (78-88 clics) | Chemex: 8.8 - 9.8 | French Press: 9.8 - 11.2
 */
function micronsToKUltra(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let dial;
  if (safeM <= 320) {
    // Espresso: 180 - 320 µm -> 2.5 to 4.2
    dial = 2.5 + ((safeM - 180) / 140) * 1.7;
  } else if (safeM <= 620) {
    // Moka / AeroPress: 320 - 620 µm -> 4.2 to 6.2
    dial = 4.2 + ((safeM - 320) / 300) * 2.0;
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 6.2 to 8.2
    dial = 6.2 + ((safeM - 620) / 160) * 2.0;
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 8.2 to 11.2
    dial = 8.2 + ((safeM - 780) / 370) * 3.0;
  }
  const clampedDial = Math.max(2.0, Math.min(13.0, dial));
  const rounded = Math.round(clampedDial * 10) / 10;
  const clicks = Math.round(rounded * 10);
  return `${rounded.toFixed(1)} (${clicks} clics)`;
}

/**
 * Converts physical target microns (D50) to Fellow Ode Gen 2 dial setting (1.0 to 11.0).
 * Flat 64mm Gen 2 stainless burrs with 1/3 micro-clicks.
 * Factory note: Not suitable for espresso (<450 µm).
 * AeroPress: 2.2 - 3.2 | V60 / Pour-over: 3.2 - 4.5 | Pulsar Mini: 4.1 - 5.1 | Chemex: 5.2 - 7.0 | French Press: 7.2 - 9.2
 */
function micronsToOdeGen2(microns, isPulsar = false) {
  if (microns < 450) return 'No apto para espresso';
  const safeM = Math.max(450, Math.min(1250, microns));
  let dialVal;
  if (safeM <= 620) {
    // AeroPress: 450 - 620 µm -> 1.1 to 2.6
    dialVal = 1.1 + ((safeM - 450) / 170) * 1.5;
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 2.6 to 4.6
    dialVal = 2.6 + ((safeM - 620) / 160) * 2.0;
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 4.6 to 8.6
    dialVal = 4.6 + ((safeM - 780) / 370) * 4.0;
  }
  const clamped = Math.max(1.0, Math.min(11.0, dialVal));
  const idx = Math.max(0, Math.min(30, Math.round((clamped - 1) * 3)));
  const intPart = Math.floor(idx / 3) + 1;
  const sub = idx % 3;
  return `${intPart}.${sub}`;
}

/**
 * Converts physical target microns (D50) to DF54 continuous dial setting (5 to 90).
 * Flat 54mm stainless steel burrs (single dose), suitable for both espresso and filter.
 */
function micronsToDF54(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let dial;
  if (safeM <= 320) {
    dial = Math.round(10 + ((safeM - 180) / 140) * 10);
  } else if (safeM <= 620) {
    dial = Math.round(20 + ((safeM - 320) / 300) * 25);
  } else if (safeM <= 780) {
    dial = Math.round(45 + ((safeM - 620) / 160) * 17);
  } else {
    dial = Math.round(62 + ((safeM - 780) / 370) * 23);
  }
  const clamped = Math.max(5, Math.min(90, dial));
  return `Dial ${clamped}`;
}

/**
 * Converts physical target microns (D50) to Comandante C40 MK3/MK4 clicks.
 * Espresso: 8 - 12 clics | AeroPress: 15 - 18 clics | V60: 20 - 24 clics | Pulsar Mini: 23 - 26 clics | Chemex: 25 - 28 clics | French Press: 28 - 34 clics
 */
function micronsToComandante(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    // Espresso: 180 - 320 µm -> 8 to 13 clics
    clicks = Math.round(8 + ((safeM - 180) / 140) * 5);
  } else if (safeM <= 620) {
    // Moka / AeroPress: 320 - 620 µm -> 13 to 17 clics
    clicks = Math.round(13 + ((safeM - 320) / 300) * 4);
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 17 to 25 clics
    clicks = Math.round(17 + ((safeM - 620) / 160) * 8);
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 25 to 33 clics
    clicks = Math.round(25 + ((safeM - 780) / 370) * 8);
  }
  const clamped = Math.max(6, Math.min(45, clicks));
  return `${clamped} clics`;
}

/**
 * Converts physical target microns (D50) to Femobook A2 clicks.
 * 40 clicks per rotation (18 µm screw pitch).
 * Espresso: 8 - 14 clics | AeroPress Go: 44 - 48 clics | AeroPress: 48 - 54 clics |
 * V60: 58 - 65 clics | Pulsar Mini: 64 - 72 clics (~1.6 to 1.8 Rot.) | Chemex: 72 - 82 clics | French Press: 85 - 100 clics
 */
function micronsToFemobook(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    // safeM <= 320: Espresso: Math.round(8 + ((safeM - 180) / 140) * 6) (8 to 14)
    clicks = Math.round(8 + ((safeM - 180) / 140) * 6);
  } else if (safeM <= 620) {
    // 320 < safeM <= 620: Moka/AeroPress: Math.round(14 + ((safeM - 320) / 300) * 36) (14 to 50)
    clicks = Math.round(14 + ((safeM - 320) / 300) * 36);
  } else if (safeM <= 780) {
    // 620 < safeM <= 780: V60/Pulsar: Math.round(50 + ((safeM - 620) / 160) * 18) (50 to 68)
    clicks = Math.round(50 + ((safeM - 620) / 160) * 18);
  } else {
    // 780 < safeM <= 1150: Chemex/Prensa: Math.round(68 + ((safeM - 780) / 370) * 28) (68 to 96)
    clicks = Math.round(68 + ((safeM - 780) / 370) * 28);
  }
  const clamped = Math.max(6, Math.min(120, clicks));
  const rot = (clamped / 40).toFixed(1);
  return `${clamped} clics (~${rot} Rot.)`;
}

/**
 * Converts physical target microns (D50) to Kingrinder K6 clicks.
 * 60 clicks per rotation (16 µm/clic).
 * Espresso: 20 - 36 clics | AeroPress: 68 - 80 clics | V60: 85 - 100 clics |
 * Pulsar Mini: 95 - 108 clics (1 Rot. 35-48 clics) | Chemex: 108 - 125 clics | French Press: 125 - 145 clics
 */
function micronsToKingrinder(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    // Espresso: 180 - 320 µm -> 18 to 38 clics
    clicks = Math.round(18 + ((safeM - 180) / 140) * 20);
  } else if (safeM <= 620) {
    // Moka / AeroPress: 320 - 620 µm -> 38 to 74 clics
    clicks = Math.round(38 + ((safeM - 320) / 300) * 36);
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 74 to 102 clics
    clicks = Math.round(74 + ((safeM - 620) / 160) * 28);
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 102 to 142 clics
    clicks = Math.round(102 + ((safeM - 780) / 370) * 40);
  }
  const clamped = Math.max(12, Math.min(170, clicks));
  const rot = Math.floor(clamped / 60);
  const rem = String(clamped % 60).padStart(2, '0');
  return `${clamped} clics (${rot} Rot. ${rem} Clics)`;
}

/**
 * Converts physical target microns (D50) to Timemore C2 clicks.
 * Espresso: 7 - 9 clics | AeroPress: 12 - 15 clics | V60: 16 - 20 clics | Pulsar Mini: 18 - 21 clics | Chemex: 20 - 24 clics | French Press: 23 - 27 clics
 */
function micronsToTimemore(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    // Espresso: 180 - 320 µm -> 7 to 9 clics
    clicks = Math.round(7 + ((safeM - 180) / 140) * 2);
  } else if (safeM <= 620) {
    // Moka / AeroPress: 320 - 620 µm -> 9 to 14 clics
    clicks = Math.round(9 + ((safeM - 320) / 300) * 5);
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 14 to 19 clics
    clicks = Math.round(14 + ((safeM - 620) / 160) * 5);
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 19 to 26 clics
    clicks = Math.round(19 + ((safeM - 780) / 370) * 7);
  }
  const clamped = Math.max(6, Math.min(34, clicks));
  return `${clamped} clics`;
}

/**
 * Converts physical target microns (D50) to Timemore C3 (S2C 660) clicks.
 * Clamped 6 - 30 clics.
 */
function micronsToTimemoreC3(microns) {
  const safeM = Math.max(180, Math.min(1300, microns));
  let clicks;
  if (safeM <= 320) {
    clicks = Math.round(7 + ((safeM - 180) / 140) * 2);
  } else if (safeM <= 620) {
    clicks = Math.round(9 + ((safeM - 320) / 300) * 4);
  } else if (safeM <= 780) {
    clicks = Math.round(13 + ((safeM - 620) / 160) * 4);
  } else {
    clicks = Math.round(17 + ((safeM - 780) / 370) * 7);
  }
  const clamped = Math.max(6, Math.min(30, clicks));
  return `${clamped} clics`;
}

/**
 * Resolves any grinder alias/id into canonical backend grinder map key.
 * Checks timemore_c3 / c3 BEFORE timemore / time / c2 to prevent substring collision.
 */
function resolveBackendGrinderKey(raw) {
  const reqG = String(raw || '').toLowerCase();
  if (reqG.includes('femo')) return 'femobook_a2';
  if (reqG.includes('k_ultra') || reqG.includes('k-ultra') || reqG.includes('kmax')) return 'k_ultra';
  if (reqG.includes('ode')) return 'ode_gen2';
  if (reqG.includes('df54') || reqG.includes('df-54') || reqG.includes('df 54')) return 'df54';
  if (reqG.includes('comandante') || reqG.includes('c40')) return 'comandante';
  if (reqG.includes('king') || reqG.includes('k6')) return 'kingrinder_k6';
  if (reqG.includes('timemore_c3') || reqG.includes('timemore c3') || reqG.includes('timemorec3') || /(?:^|[^a-z0-9])c3(?:$|[^a-z0-9])/.test(reqG)) return 'timemore_c3';
  if (reqG.includes('time') || reqG.includes('c2')) return 'timemore';
  if (reqG.includes('baratza') || reqG.includes('encore') || reqG.includes('esp')) return 'baratza';
  return 'jmax';
}

/**
 * Converts physical target microns (D50) to Baratza Encore / Encore ESP dial.
 * Espresso: ESP 8 - 14 | AeroPress: 12 - 15 (ESP 22-25) | V60: 14 - 17 (ESP 24-27) |
 * Pulsar Mini: 16 - 19 (ESP 26-29) | Chemex: 20 - 24 (ESP 30-34) | French Press: 26 - 32 (ESP 36-40)
 */
function micronsToBaratza(microns, isEspresso = false) {
  const safeM = Math.max(180, Math.min(1300, microns));
  if (isEspresso || safeM <= 320) {
    const espStep = Math.max(6, Math.min(16, Math.round(8 + ((safeM - 180) / 140) * 6)));
    return `ESP Ajuste ${espStep} (Pasos micro 8-14)`;
  }
  let classicStep;
  if (safeM <= 620) {
    // AeroPress / Filter (>320 - 620 µm): aligned 1:1 with grinders.js (10..14)
    classicStep = Math.max(10, Math.round(9 + ((safeM - 320) / 300) * 5));
  } else if (safeM <= 780) {
    // V60 / Pulsar Mini: 620 - 780 µm -> 14 to 18
    classicStep = Math.round(14 + ((safeM - 620) / 160) * 4);
  } else {
    // Chemex / Prensa: 780 - 1150 µm -> 18 to 28
    classicStep = Math.round(18 + ((safeM - 780) / 370) * 10);
  }
  const clampedClassic = Math.max(8, Math.min(40, classicStep));
  const espFilterStep = Math.min(40, clampedClassic + 10);
  return `Ajuste ${clampedClassic} (ESP: ${espFilterStep})`;
}

/**
 * BeanTag v4 Unified Recipe Normalization & Physical Consistency Engine
 * Ensures mathematical pour balance, physical particle size limits,
 * 8-grinder calibration, and equipment safety across AI and fallback recipes.
 */
function formatSecMMSS(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function parseTimeRangeSecs(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.split(/[-–—]/).map(s => s.trim());
  const toSec = (tok) => {
    if (!tok) return null;
    if (tok.includes(':')) {
      const [m, s] = tok.split(':').map(x => parseInt(x.replace(/[^\d]/g, ''), 10));
      if (Number.isFinite(m) && Number.isFinite(s)) return m * 60 + s;
    }
    const n = parseInt(tok.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) ? n : null;
  };
  const a = toSec(parts[0]);
  const b = parts[1] !== undefined ? toSec(parts[1]) : null;
  if (a !== null && b !== null && b >= a) return { start: a, end: b };
  return null;
}

function normalizeRecipe(rawRec, targetMethod, dose, requestedGrinder = 'femobook', opts = {}) {
  if (!rawRec) return null;

  const method = rawRec.method || targetMethod || 'V60 (Filtrado)';
  const mLower = String(method || '').toLowerCase();
  const isEspresso = mLower.includes('espresso');
  const isPulsar = mLower.includes('pulsar');
  const isSwitch = mLower.includes('switch');
  const isKalita = mLower.includes('kalita');
  const isOrigami = mLower.includes('origami');
  const isGo = IS_AEROPRESS_GO_RE.test(mLower);
  const isAeroPress = mLower.includes('aeropress') || isGo;
  const isFrench = mLower.includes('prensa') || mLower.includes('french');
  const isChemex = mLower.includes('chemex');
  const isMoka = mLower.includes('moka') || mLower.includes('italiana');
  const isDrip = mLower.includes('goteo') || mLower.includes('drip') || mLower.includes('eléctrica') || mLower.includes('electrica');
  const isPourOver = !isEspresso && !isAeroPress && !isFrench && !isMoka && !isDrip;
  const brewMode = ((opts?.brewMode || rawRec.brew_mode) === 'iced' && !isEspresso) ? 'iced' : 'hot';
  const waterProfileId = normalizeWaterProfileId(opts?.waterProfileId || rawRec.water_profile_id);

  const parsedDose = parseFloat(dose);
  const rawDose = parseFloat(rawRec.dose_in_g);
  const fallbackDose = (Number.isFinite(rawDose) && rawDose > 0)
    ? rawDose
    : (isEspresso || isPulsar || isMoka || isDrip ? 18.0 : (isGo ? 14.0 : 15.0));
  const doseNum = (Number.isFinite(parsedDose) && parsedDose > 0) ? parsedDose : fallbackDose;

  // 1. Water and Ratio normalization (round filter water to clean 5g multiples unless user requested an exact target)
  const chamberMax = getChamberMaxForMethod(method);
  const explicitTarget = opts && Number.isFinite(opts.exactWaterG) && opts.exactWaterG > 0;
  let waterTotalG = parseInt(rawRec.water_total_g, 10);
  if (explicitTarget) {
    waterTotalG = Math.round(opts.exactWaterG);
  } else {
    if (!Number.isFinite(waterTotalG) || waterTotalG <= 0) {
      const ratioNum = parseFloat(String(rawRec.ratio || '').replace('1:', '')) || (isEspresso ? 2.2 : (isMoka ? 9.0 : (isPulsar ? 16.5 : (isGo ? 14.3 : 16.0))));
      waterTotalG = Math.round(doseNum * ratioNum);
    }
    // An impossible ratio means the pours cannot be trusted either: rebuild both
    if (!isDrinkableRatio(method, waterTotalG, doseNum)) {
      waterTotalG = Math.round(doseNum * getRatioLimits(method)[2]);
      rawRec = { ...rawRec, pours: [], steps: [] };
    }
    if (!isEspresso && waterTotalG >= 100) {
      waterTotalG = Math.round(waterTotalG / 5) * 5;
    }
  }
  const lastPourEnd = Array.isArray(rawRec.pours) ? Number(rawRec.pours[rawRec.pours.length - 1]?.end_sec) : NaN;
  if (isEspresso && lastPourEnd > 60) {
    rawRec = { ...rawRec, pours: [], steps: [], brew_time: null };
  }

  // AeroPress Go compact chamber limit (max 215g unless bypass/exactWater explicitly requested)
  if (isGo && !opts?.bypassWaterG && !explicitTarget && waterTotalG > 215) {
    waterTotalG = 210;
  }

  const iceG = brewMode === 'iced' ? Math.round(waterTotalG * 0.38) : 0;
  const hotWaterTarget = brewMode === 'iced' ? Math.max(40, waterTotalG - iceG) : waterTotalG;

  let chamberWaterTarget = chamberMax ? Math.min(hotWaterTarget, chamberMax) : hotWaterTarget;
  let effectiveBypassG = Math.max(0, hotWaterTarget - chamberWaterTarget);
  const reqBypassOpt = Number(opts?.bypassWaterG);
  if (Number.isFinite(reqBypassOpt) && reqBypassOpt > 0 && effectiveBypassG === 0 && brewMode !== 'iced') {
    effectiveBypassG = Math.min(hotWaterTarget, Math.round(reqBypassOpt));
    chamberWaterTarget = Math.max(0, hotWaterTarget - effectiveBypassG);
  }

  const ratioVal = Math.round((waterTotalG / doseNum) * 10) / 10;
  const ratioStr = `1:${Number.isInteger(ratioVal) ? ratioVal : ratioVal.toFixed(1)}`;

  // 2. Pour Math & Phase Structure balance
  const isBypassStep = (p) => p && /bypass/i.test(`${p.label || ''} ${p.title || ''}`);
  const rawPours = Array.isArray(rawRec.pours) ? rawRec.pours.filter(p => p && typeof p === 'object') : [];
  const existingBypassStep = rawPours.find(isBypassStep);
  let pours = rawPours.filter(p => !isBypassStep(p));

  if (pours.length === 0) {
    if (isEspresso) {
      const bloom = Math.round(doseNum * 0.5);
      pours = [
        { step: 1, phase_type: 'preinfusion', label: 'Pre-infusión Espresso', water_g: bloom, start_sec: 0, end_sec: 7, description: 'Pre-infusión suave a 2-3 bar hasta ver las primeras gotas homogéneas en la canasta.' },
        { step: 2, phase_type: 'extraction', label: 'Extracción Principal', water_g: Math.max(0, chamberWaterTarget - bloom), start_sec: 7, end_sec: 30, description: 'Subir a 9 bar con flujo miel constante hasta alcanzar el rendimiento objetivo.' }
      ];
    } else if (isPulsar) {
      const bloom = Math.min(chamberWaterTarget, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const pulse1 = Math.round((rem * 0.5) / 5) * 5;
      const pulse2 = Math.max(0, rem - pulse1);
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom e Inmersión', title: 'Bloom e Inmersión', valve: 'closed', water_g: bloom, start_sec: 0, end_sec: 45, flow_rate: '4-5 ml/s', description: 'Válvula cerrada. Vierte a través del dispersor para saturar todo el lecho y realiza un giro suave.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Controlado', title: '1º Vertido Controlado', valve: 'half', water_g: pulse1, start_sec: 45, end_sec: 100, flow_rate: '2-2.5 ml/s', description: 'Abre la válvula al 50% y vierte suave por el dispersor manteniendo 1-2 cm de agua sobre la cama.' },
        { step: 3, phase_type: 'pour', label: '2º Vertido Final', title: '2º Vertido Final', valve: 'half', water_g: pulse2, start_sec: 100, end_sec: 155, flow_rate: '2-2.5 ml/s', description: 'Completa el agua objetivo manteniendo la columna constante sin agitar bruscamente el lecho.' },
        { step: 4, phase_type: 'drawdown', label: 'Drenado Final', title: 'Drenado Final', valve: 'open', water_g: 0, start_sec: 155, end_sec: 205, flow_rate: 'Gravedad', description: 'Abre la válvula al 100% y deja drenar libremente hasta obtener una cama plana y brillante.' }
      ];
    } else if (isAeroPress) {
      pours = [
        { step: 1, phase_type: 'pour', label: 'Vertido Rápido de Inmersión', water_g: chamberWaterTarget, start_sec: 0, end_sec: 15, description: 'Vierte toda el agua de manera constante mojando todo el café desde el fondo.' },
        { step: 2, phase_type: 'agitation', label: 'Agitación Controlada', water_g: 0, start_sec: 15, end_sec: 25, description: 'Remueve 4-5 veces en cruz con la paleta para disolver grumos sin sobre-agitar.' },
        { step: 3, phase_type: 'steep', label: 'Inmersión y Sello de Vacío', water_g: 0, start_sec: 25, end_sec: 85, description: 'Inserta el émbolo 1 cm para crear vacío y deja infusionar en reposo.' },
        { step: 4, phase_type: 'press', label: 'Prensado Suave', water_g: 0, start_sec: 85, end_sec: 115, description: 'Presiona con peso constante durante 30 segundos y detente al primer siseo de aire.' }
      ];
    } else if (isFrench) {
      pours = [
        { step: 1, phase_type: 'pour', label: 'Vertido Total', water_g: chamberWaterTarget, start_sec: 0, end_sec: 30, description: 'Vierte el total del agua con firmeza para humedecer toda la molienda gruesa.' },
        { step: 2, phase_type: 'steep', label: 'Inmersión en Reposo', water_g: 0, start_sec: 30, end_sec: 240, description: 'Coloca la tapa sin bajar el émbolo y deja extraer sin perturbar la jarra.' },
        { step: 3, phase_type: 'agitation', label: 'Romper Costra y Desespumar', water_g: 0, start_sec: 240, end_sec: 300, description: 'Rompe la costra con dos cucharas, retira la espuma superficial y deja decantar.' },
        { step: 4, phase_type: 'press', label: 'Servido Suave', water_g: 0, start_sec: 300, end_sec: 345, description: 'Baja el émbolo apenas hasta la superficie del líquido y sirve despacio.' }
      ];
    } else if (isMoka) {
      pours = [
        { step: 1, phase_type: 'pour', label: 'Base con agua caliente', water_g: chamberWaterTarget, start_sec: 0, end_sec: 25, description: 'Llena el depósito inferior con agua caliente justo por debajo de la válvula de seguridad.' },
        { step: 2, phase_type: 'agitation', label: 'Carga sin compactar', water_g: 0, start_sec: 25, end_sec: 45, description: 'Llena el filtro con café molido sin presionar, limpia el borde y enrosca con un paño.' },
        { step: 3, phase_type: 'extraction', label: 'Extracción a fuego bajo', water_g: 0, start_sec: 45, end_sec: 210, description: 'Fuego bajo con tapa abierta; retira del calor apenas comience el flujo constante dorado.' }
      ];
    } else if (isDrip) {
      const prewet = Math.min(60, Math.round(chamberWaterTarget * 0.15));
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Preparar cafetera', water_g: prewet, start_sec: 0, end_sec: 30, description: 'Enjuaga el filtro de papel, coloca el café molido nivelado y llena el depósito con el agua.' },
        { step: 2, phase_type: 'pour', label: 'Ciclo de goteo', water_g: Math.max(0, chamberWaterTarget - prewet), start_sec: 30, end_sec: 210, description: 'Enciende la cafetera y deja completar el ciclo sin destapar.' },
        { step: 3, phase_type: 'drawdown', label: 'Agitar y servir', water_g: 0, start_sec: 210, end_sec: 240, description: 'Gira suavemente la jarra para integrar las capas antes de servir.' }
      ];
    } else if (isChemex) {
      const bloom = Math.min(80, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const pulse1 = Math.round((rem * 0.55) / 5) * 5;
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom / Pre-infusión', water_g: bloom, start_sec: 0, end_sec: 45, description: 'Satura todo el lecho en espiral suave y da un ligero giro para nivelar.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Principal', water_g: pulse1, start_sec: 45, end_sec: 105, description: 'Vertido concéntrico lento a baja altura evitando tocar las paredes del filtro grueso.' },
        { step: 3, phase_type: 'pour', label: '2º Vertido Final', water_g: Math.max(0, rem - pulse1), start_sec: 105, end_sec: 165, description: 'Completa el agua al centro con caudal estable para sostener temperatura y claridad.' },
        { step: 4, phase_type: 'drawdown', label: 'Caída Final / Drawdown', water_g: 0, start_sec: 165, end_sec: 240, description: 'Deja drenar completamente sin agitar hasta que el lecho quede uniforme y plano.' }
      ];
    } else if (isSwitch) {
      const bloom = Math.min(60, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const openPour = Math.round((rem * 0.5) / 5) * 5;
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom Abierto', valve: 'open', water_g: bloom, start_sec: 0, end_sec: 45, description: 'Con switch abierto, satura parejo el lecho para desgasificar limpio.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Percolación (Abierto)', valve: 'open', water_g: openPour, start_sec: 45, end_sec: 90, description: 'Switch abierto: vertido espiral suave para extraer claridad.' },
        { step: 3, phase_type: 'steep', label: 'Inmersión Híbrida (Cerrado)', valve: 'closed', water_g: Math.max(0, rem - openPour), start_sec: 90, end_sec: 150, description: 'Cierra el switch, completa el agua e infusiona 60s para redondear dulzor y cuerpo.' },
        { step: 4, phase_type: 'drawdown', label: 'Apertura y Drenado (Abierto)', valve: 'open', water_g: 0, start_sec: 150, end_sec: 185, description: 'Abre el switch al 100% y deja drenar hasta cama plana.' }
      ];
    } else if (isKalita) {
      const bloom = Math.min(60, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const pulse = Math.round((rem / 3) / 5) * 5;
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom Plano', water_g: bloom, start_sec: 0, end_sec: 40, description: 'Satura parejo sobre el fondo plano sin perturbar las ondas.' },
        { step: 2, phase_type: 'pour', label: '1º Pulso Wave', water_g: pulse, start_sec: 40, end_sec: 80, description: 'Círculos suaves al centro manteniendo columna baja.' },
        { step: 3, phase_type: 'pour', label: '2º Pulso Wave', water_g: pulse, start_sec: 80, end_sec: 120, description: 'Segundo pulso manteniendo lecho completamente plano.' },
        { step: 4, phase_type: 'pour', label: '3º Pulso Final', water_g: Math.max(0, rem - pulse * 2), start_sec: 120, end_sec: 155, description: 'Completa el agua suavemente al centro.' },
        { step: 5, phase_type: 'drawdown', label: 'Drenado Plano', water_g: 0, start_sec: 155, end_sec: 185, description: 'Deja drenar parejo por los tres orificios del Wave.' }
      ];
    } else if (isOrigami) {
      const bloom = Math.min(60, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const pulse1 = Math.round((rem * 0.55) / 5) * 5;
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom Origami', water_g: bloom, start_sec: 0, end_sec: 35, description: 'Humectación homogénea en cono de 20 nervaduras.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Central', water_g: pulse1, start_sec: 35, end_sec: 80, description: 'Vertido laminar centrado aprovechando la aireación lateral.' },
        { step: 3, phase_type: 'pour', label: '2º Vertido Suave', water_g: Math.max(0, rem - pulse1), start_sec: 80, end_sec: 120, description: 'Completa el agua objetivo manteniendo claridad floral.' },
        { step: 4, phase_type: 'drawdown', label: 'Drenado Limpio', water_g: 0, start_sec: 120, end_sec: 155, description: 'Drenado rápido hasta cama plana y brillante.' }
      ];
    } else {
      const bloom = Math.min(65, Math.round((doseNum * 3) / 5) * 5);
      const rem = Math.max(0, chamberWaterTarget - bloom);
      const pulse1 = Math.round((rem * 0.55) / 5) * 5;
      pours = [
        { step: 1, phase_type: 'bloom', label: 'Bloom / Pre-infusión', water_g: bloom, start_sec: 0, end_sec: 40, description: 'Vierte en espiral suave desde baja altura y haz un swirl ligero para saturar parejo.' },
        { step: 2, phase_type: 'pour', label: '1º Vertido Principal', water_g: pulse1, start_sec: 40, end_sec: 85, description: 'Vertido laminar concéntrico sin tocar las paredes de papel para evitar bypass.' },
        { step: 3, phase_type: 'pour', label: '2º Vertido Final', water_g: Math.max(0, rem - pulse1), start_sec: 85, end_sec: 125, description: 'Completa el agua objetivo con flujo suave al centro y un swirl muy sutil al cerrar.' },
        { step: 4, phase_type: 'drawdown', label: 'Caída Final / Drawdown', water_g: 0, start_sec: 125, end_sec: 165, description: 'Espera el drenado completo por gravedad hasta ver la cama plana y sin charcos.' }
      ];
    }
  }

  // If an LLM placed water inside a 'drawdown' step, move that water to the preceding wet pour and keep drawdown dry
  const sanitizedPours = [];
  for (const p of pours) {
    const pt = String(p.phase_type || '').toLowerCase();
    const w = Math.round(parseFloat(p.water_g || p.water) || 0);
    if (pt === 'drawdown' && w > 0) {
      let prevWetIdx = -1;
      for (let k = sanitizedPours.length - 1; k >= 0; k--) {
        const kPt = String(sanitizedPours[k].phase_type || '').toLowerCase();
        if (!['drawdown', 'press', 'steep', 'agitation'].includes(kPt)) {
          prevWetIdx = k;
          break;
        }
      }
      if (prevWetIdx >= 0) {
        const prevW = Math.round(parseFloat(sanitizedPours[prevWetIdx].water_g || sanitizedPours[prevWetIdx].water) || 0);
        sanitizedPours[prevWetIdx] = { ...sanitizedPours[prevWetIdx], water_g: prevW + w };
      } else {
        sanitizedPours.push({
          step: sanitizedPours.length + 1,
          phase_type: 'pour',
          label: 'Vertido Principal',
          title: 'Vertido Principal',
          water_g: w,
          duration_sec: 45,
          valve: isPulsar ? 'half' : 'none',
          description: p.description || 'Vertido controlado sobre el lecho.'
        });
      }
      sanitizedPours.push({
        ...p,
        phase_type: 'drawdown',
        water_g: 0,
        water: 0,
        valve: isPulsar ? 'open' : (p.valve || 'none')
      });
    } else {
      sanitizedPours.push(p);
    }
  }
  pours = sanitizedPours;

  // Ensure pour-over methods (V60, Chemex, Pulsar) ALWAYS finish chamber phase with an explicit dry drawdown phase
  if (isPourOver && pours.length > 0) {
    const last = pours[pours.length - 1];
    const lastW = Math.round(parseFloat(last.water_g || last.water) || 0);
    const lastPt = String(last.phase_type || '').toLowerCase();
    const looksLikeDrawdown = lastPt === 'drawdown' || (lastW === 0 && /dren|caída|drawdown/i.test(`${last.label || ''} ${last.title || ''}`));
    if (!looksLikeDrawdown && lastW > 0) {
      const parsedLast = parseTimeRangeSecs(last.time);
      const lastStart = Number.isFinite(Number(last.start_sec)) ? Number(last.start_sec) : (parsedLast?.start ?? 90);
      const lastEnd = Number.isFinite(Number(last.end_sec)) ? Number(last.end_sec) : (parsedLast?.end ?? (lastStart + 65));
      const span = Math.max(20, lastEnd - lastStart);
      const drawdownDur = isChemex ? 55 : (isPulsar ? 45 : 35);
      const splitPoint = span > drawdownDur + 20 ? lastEnd - drawdownDur : lastEnd;
      const finalEnd = splitPoint === lastEnd ? lastEnd + drawdownDur : lastEnd;
      pours[pours.length - 1] = {
        ...last,
        end_sec: splitPoint,
        duration_sec: Math.max(15, splitPoint - lastStart)
      };
      pours.push({
        step: pours.length + 1,
        phase_type: 'drawdown',
        label: 'Drenado Final (Drawdown)',
        title: 'Drenado Final (Drawdown)',
        water_g: 0,
        start_sec: splitPoint,
        end_sec: finalEnd,
        duration_sec: finalEnd - splitPoint,
        valve: isPulsar ? 'open' : 'none',
        flow_rate: 'Gravedad',
        description: isPulsar
          ? 'Abre la válvula al 100% y permite que el agua drene por gravedad hasta dejar la cama plana.'
          : 'Espera el drenado completo por gravedad sin agitar hasta que la cama quede nivelada.'
      });
    }
  }

  // Balance in-chamber water strictly within chamberWaterTarget (<= chamberMax, or hotWaterTarget in Flash Brew)
  const wetIndices = [];
  pours.forEach((p, i) => {
    const w = Math.round(parseFloat(p.water_g || p.water) || 0);
    const pt = String(p.phase_type || '').toLowerCase();
    const allowSwitchSteep = isSwitch && pt === 'steep';
    if (w > 0 && (allowSwitchSteep || !['drawdown', 'press', 'steep', 'agitation', 'ice_prep'].includes(pt))) {
      wetIndices.push(i);
    }
  });
  let lastWetIdx = wetIndices.length > 0 ? wetIndices[wetIndices.length - 1] : (pours.length > 0 ? 0 : -1);

  const rawChamberSum = wetIndices.reduce((sum, idx) => sum + Math.round(parseFloat(pours[idx].water_g || pours[idx].water) || 0), 0);
  if ((rawChamberSum > chamberWaterTarget || (brewMode === 'iced' && rawChamberSum !== chamberWaterTarget)) && wetIndices.length > 0) {
    const scale = rawChamberSum > 0 ? (chamberWaterTarget / rawChamberSum) : 1;
    wetIndices.forEach(idx => {
      const origW = Math.round(parseFloat(pours[idx].water_g || pours[idx].water) || 0);
      pours[idx] = { ...pours[idx], water_g: Math.max(0, Math.round(origW * scale)) };
    });
  }

  // Append explicit Bypass step after press/drawdown if water exceeds chamber capacity
  let bypassIdx = -1;
  if (effectiveBypassG > 0) {
    pours.push({
      step: pours.length + 1,
      phase_type: 'pour',
      label: 'Bypass en taza',
      title: 'Bypass en taza',
      water_g: effectiveBypassG,
      duration_sec: 15,
      valve: 'none',
      flow_rate: 'Directo a taza',
      description: existingBypassStep?.description || `Añade +${effectiveBypassG}g de agua caliente directo a la taza o servidor para diluir el concentrado hasta ${hotWaterTarget}g totales${chamberMax ? ` (límite cámara ${chamberMax} ml)` : ''}.`
    });
    bypassIdx = pours.length - 1;
  }

  // Prepend ice_prep stage when Flash Brew (iced) mode is active
  if (brewMode === 'iced' && !pours.some(p => String(p.phase_type || '').toLowerCase() === 'ice_prep')) {
    pours.unshift({
      step: 1,
      phase_type: 'ice_prep',
      label: 'Hielo en Jarra (Flash Brew)',
      title: 'Hielo en Jarra (Flash Brew)',
      water_g: 0,
      total_water_g: 0,
      duration_sec: 15,
      valve: 'none',
      flow_rate: 'En frío',
      description: `Coloca ${iceG} g de hielo en la jarra/servidor y tara antes de verter los ${hotWaterTarget} g de agua caliente.`
    });
    if (bypassIdx >= 0) bypassIdx += 1;
    if (lastWetIdx >= 0) lastWetIdx += 1;
  }

  let runningWater = 0;
  let runningSec = 0;
  const hasValveMethod = isPulsar || mLower.includes('switch') || mLower.includes('clever');
  const lastChamberIdx = bypassIdx >= 0 ? bypassIdx - 1 : pours.length - 1;

  pours = pours.map((p, idx) => {
    let stepW = Math.max(0, Math.round(parseFloat(p.water_g || p.water) || 0));
    const pt = String(p.phase_type || '').toLowerCase();
    if (idx === bypassIdx) {
      stepW = effectiveBypassG;
    } else if (
      pt === 'ice_prep' ||
      idx > lastWetIdx ||
      (['drawdown', 'press', 'agitation'].includes(pt) && idx !== lastWetIdx) ||
      (pt === 'steep' && !isSwitch && idx !== lastWetIdx)
    ) {
      stepW = 0;
    } else if (idx === lastWetIdx) {
      stepW = Math.max(0, chamberWaterTarget - runningWater);
    } else if (runningWater + stepW > chamberWaterTarget) {
      stepW = Math.max(0, chamberWaterTarget - runningWater);
    }
    runningWater += stepW;

    // Normalize continuous timestamps
    const parsedRange = parseTimeRangeSecs(p.time);
    let dur = pt === 'ice_prep'
      ? 15
      : (Number.isFinite(Number(p.duration_sec)) && Number(p.duration_sec) > 0
        ? Math.round(Number(p.duration_sec))
        : (Number.isFinite(Number(p.end_sec)) && Number.isFinite(Number(p.start_sec)) && Number(p.end_sec) > Number(p.start_sec)
          ? Math.round(Number(p.end_sec) - Number(p.start_sec))
          : (parsedRange && parsedRange.end > parsedRange.start
            ? Math.round(parsedRange.end - parsedRange.start)
            : (isEspresso ? (idx === 0 ? 7 : 23) : (idx === 0 ? 40 : 40)))));
    dur = Math.max(isEspresso ? 4 : 10, Math.min((isFrench || isMoka || isDrip) ? 240 : 120, dur));
    const startSec = runningSec;
    const endSec = startSec + dur;
    runningSec = endSec;

    let valve = p.valve;
    if (idx === bypassIdx || pt === 'ice_prep') {
      valve = 'none';
    } else if (isPulsar) {
      const pulsarWetOffset = brewMode === 'iced' ? 1 : 0;
      if (idx === pulsarWetOffset) valve = 'closed';
      else if (idx === lastChamberIdx) valve = 'open';
      else valve = (valve === 'open' || valve === 'half' || valve === 'closed') ? valve : 'half';
    } else if (isSwitch) {
      if (pt === 'steep' && valve !== 'open' && valve !== 'half') {
        valve = 'closed';
      } else if (pt === 'drawdown' && valve !== 'closed' && valve !== 'half') {
        valve = 'open';
      } else {
        valve = (valve === 'open' || valve === 'half' || valve === 'closed') ? valve : (pt === 'steep' ? 'closed' : 'open');
      }
    } else if (hasValveMethod) {
      valve = (valve === 'open' || valve === 'half' || valve === 'closed') ? valve : 'open';
    } else {
      valve = 'none';
    }

    const cleanLabel = p.label || p.title || `Paso ${idx + 1}`;
    const parsedStageTemp = Number(p.temp_c);
    return {
      ...p,
      step: idx + 1,
      label: cleanLabel,
      title: p.title || cleanLabel,
      water_g: stepW,
      total_water_g: runningWater,
      start_sec: startSec,
      end_sec: endSec,
      duration_sec: dur,
      time: isEspresso ? `${startSec}s - ${endSec}s` : `${formatSecMMSS(startSec)} - ${formatSecMMSS(endSec)}`,
      ...(Number.isFinite(parsedStageTemp) && parsedStageTemp > 0 ? { temp_c: Math.round(parsedStageTemp) } : {}),
      valve
    };
  });

  // Sync brew_time cleanly with total duration of pours
  let brewTimeStr = rawRec.brew_time;
  if (runningSec > 0) {
    if (isEspresso) {
      brewTimeStr = `${runningSec}s`;
    } else {
      const mins = Math.floor(runningSec / 60);
      const secs = runningSec % 60;
      brewTimeStr = `${mins}:${String(secs).padStart(2, '0')} min`;
    }
  }

  // 3. Extract and enforce physical microns per method
  let minSafeM = 580;
  let maxSafeM = 860;
  let defaultM = 720;
  if (isEspresso) { minSafeM = 200; maxSafeM = 350; defaultM = 260; }
  else if (isPulsar) { minSafeM = 740; maxSafeM = 860; defaultM = 780; }
  else if (isGo) { minSafeM = 480; maxSafeM = 720; defaultM = 580; }
  else if (isAeroPress) { minSafeM = 500; maxSafeM = 760; defaultM = 620; }
  else if (isSwitch) { minSafeM = 560; maxSafeM = 860; defaultM = 700; }
  else if (isKalita) { minSafeM = 620; maxSafeM = 900; defaultM = 760; }
  else if (isOrigami) { minSafeM = 540; maxSafeM = 840; defaultM = 680; }
  else if (isChemex) { minSafeM = 760; maxSafeM = 1020; defaultM = 880; }
  else if (isFrench) { minSafeM = 900; maxSafeM = 1250; defaultM = 1050; }
  else if (isMoka) { minSafeM = 340; maxSafeM = 520; defaultM = 420; }
  else if (isDrip) { minSafeM = 600; maxSafeM = 860; defaultM = 720; }

  // Si el ancla sale de la última taza del usuario, la IA no la mueve: es una medida, no una estimación
  const anchorM = Number(opts?.anchorMicrons);
  const anchorSlack = opts?.anchorExact ? 0 : 50;
  if (Number.isFinite(anchorM) && anchorM > 0) {
    minSafeM = Math.max(minSafeM, Math.round(anchorM - anchorSlack));
    maxSafeM = Math.min(maxSafeM, Math.round(anchorM + anchorSlack));
    defaultM = Math.max(minSafeM, Math.min(maxSafeM, Math.round(anchorM)));
  }

  let microns = parseInt(String(rawRec.grind_microns || '').replace(/[^\d]/g, ''), 10);
  if (!Number.isFinite(microns) || microns <= 0) {
    microns = defaultM;
  }
  microns = Math.max(minSafeM, Math.min(maxSafeM, microns));

  // 4. Calibrate all 10 grinders deterministically from microns (NEVER trust LLM-invented clicks!)
  const jmaxObj = micronsToJMax(microns);
  const finalFemobook = micronsToFemobook(microns);
  const finalKUltra = micronsToKUltra(microns);
  const odeVal = micronsToOdeGen2(microns, isPulsar);
  const odeDisplay = (isEspresso || odeVal === 'No apto para espresso')
    ? 'No apto para espresso'
    : (odeVal.startsWith('Ajuste') ? odeVal : `Ajuste ${odeVal} (Muelas Planas 64mm)`);
  const finalDF54 = micronsToDF54(microns);
  const finalComandante = micronsToComandante(microns);
  const finalKingrinder = micronsToKingrinder(microns);
  const finalTimemore = micronsToTimemore(microns);
  const finalTimemoreC3 = micronsToTimemoreC3(microns);
  const finalBaratza = micronsToBaratza(microns, isEspresso);

  const grinders = {
    femobook_a2: finalFemobook,
    jmax: `${jmaxObj.display} (${jmaxObj.rot} Rot. ${jmaxObj.num} Núm. ${jmaxObj.click} Clics)`,
    k_ultra: finalKUltra,
    ode_gen2: odeDisplay,
    df54: finalDF54,
    comandante: finalComandante,
    kingrinder_k6: finalKingrinder,
    timemore: finalTimemore,
    timemore_c3: finalTimemoreC3,
    baratza: finalBaratza
  };

  const reqG = String(requestedGrinder || rawRec.active_grinder_dial?.grinder_id || 'femobook').toLowerCase();
  const activeGrinderKey = resolveBackendGrinderKey(reqG);

  const grinderMeta = {
    jmax: { name: '1Zpresso J-Max', burr: 'Cónica 48mm Titanio (Bimodal)' },
    k_ultra: { name: '1Zpresso K-Ultra', burr: 'Cónica 48mm Heptagonal (Bimodal Balanceado)' },
    ode_gen2: { name: 'Fellow Ode Gen 2', burr: 'Plana 64mm Gen 2 (Unimodal Alta Claridad)' },
    df54: { name: 'DF54', burr: 'Plana 54mm Acero Inox (Single Dose)' },
    comandante: { name: 'Comandante C40 MK4', burr: 'Cónica 39mm Nitro Blade' },
    femobook_a2: { name: 'Femobook A2', burr: 'Cónica 40mm' },
    kingrinder_k6: { name: 'Kingrinder K6', burr: 'Cónica 48mm Heptagonal' },
    timemore: { name: 'Timemore C2', burr: 'Cónica 38mm (5-Core)' },
    timemore_c3: { name: 'Timemore C3', burr: 'Cónica 38mm S2C 660' },
    baratza: { name: 'Baratza Encore / ESP', burr: 'Cónica 40mm M2' }
  };

  const activeGrinderDial = {
    grinder_id: activeGrinderKey,
    grinder_name: grinderMeta[activeGrinderKey]?.name || 'Femobook A2',
    dial: grinders[activeGrinderKey] || grinders.femobook_a2,
    dial_text: grinders[activeGrinderKey] || grinders.femobook_a2,
    burr_type: grinderMeta[activeGrinderKey]?.burr || 'Cónica de Especialidad',
    microns: `${microns} µm`
  };

  let minTemp = 86;
  let maxTemp = 97;
  let defaultTemp = 93;
  if (isEspresso) { minTemp = 88; maxTemp = 95; defaultTemp = 92; }
  else if (isAeroPress) { minTemp = 85; maxTemp = 96; defaultTemp = 90; }

  const anchorTemp = Number(opts?.anchorTemp);
  if (Number.isFinite(anchorTemp) && anchorTemp >= 80 && anchorTemp <= 100) {
    const roundedAnchorT = Math.round(anchorTemp);
    const tempSlack = opts?.anchorExact ? 0 : 3;
    minTemp = Math.max(minTemp, roundedAnchorT - tempSlack);
    maxTemp = Math.min(maxTemp, roundedAnchorT + tempSlack);
    defaultTemp = Math.max(minTemp, Math.min(maxTemp, roundedAnchorT));
  }

  let temp = rawRec.temperature;
  if (typeof temp === 'string') {
    temp = parseInt(temp.replace(/[^\d]/g, ''), 10);
  }
  if (!Number.isFinite(temp)) {
    temp = defaultTemp;
  } else {
    temp = Math.max(minTemp, Math.min(maxTemp, Math.round(temp)));
  }

  const physicsAnalysis = (rawRec.physics_analysis && typeof rawRec.physics_analysis === 'object')
    ? rawRec.physics_analysis
    : {
        roast_and_density: 'Desarrollo equilibrado de caramelización y solubilidad estándar.',
        degas_and_rest: 'Ventana de degustación equilibrada.',
        burr_and_fines: activeGrinderKey === 'ode_gen2'
          ? 'Muelas planas 64mm: curva unimodal con finos mínimos. Claridad aromática sobresaliente y acidez brillante.'
          : (activeGrinderKey === 'df54'
            ? 'Muelas planas 54mm: curva unimodal equilibrada apta para espresso y filtro. Alta claridad aromática y dulzor limpio.'
            : 'Muelas cónicas: distribución bimodal con pico de finos. Aporta cuerpo sedoso, dulzor denso y textura envolvente.'),
        extraction_strategy: isEspresso
          ? 'Pre-infusión y rampa de presión controlada para extracción homogénea.'
          : (isPulsar
            ? 'Inmersión inicial con válvula cerrada y percolación pura no-bypass.'
            : 'Vertidos calculados para dulzor y balance clásico.')
      };

  // Always derive authoritative grind string from calibrated dial (prevents contradictory LLM clicks)
  const calibratedGrindStr = `${activeGrinderDial.dial} (${microns} µm)`;

  // Guarantee cohesive steps list anchored to the true calibrated grinder dial & pours
  const rawSteps = Array.isArray(rawRec.steps) ? rawRec.steps.filter(s => typeof s === 'string' && s.trim()) : [];
  const prepStep = `Moler ${doseNum}g en ${activeGrinderDial.grinder_name} a ${activeGrinderDial.dial} (~${microns} µm) y preparar agua a ${temp}°C.`;
  const cleanSteps = rawSteps.length >= 2
    ? [prepStep, ...rawSteps.filter(s => !/moler|molienda|clics|rot\./i.test(s)).slice(0, 6)]
    : [
        prepStep,
        ...pours.map(p => `${p.label} (${p.time}): ${p.water_g > 0 ? `+${p.water_g}g hasta ${p.total_water_g}g. ` : ''}${p.description || ''}`.trim())
      ];

  const cleanNotes = (typeof rawRec.notes === 'string' && rawRec.notes.trim())
    ? rawRec.notes.trim()
    : (physicsAnalysis.extraction_strategy || rawRec.grind_adjustment_reason || `Receta calibrada para ${method} a ${ratioStr} y ${temp}°C.`);

  const waterProfile = (typeof rawRec.water_profile === 'string' && rawRec.water_profile.trim() && waterProfileId === 'soft_purified')
    ? rawRec.water_profile.trim()
    : computeWaterProfile(rawRec.roast_level || opts?.roastLevel, method, waterProfileId);

  return {
    ...rawRec,
    method,
    brew_mode: brewMode,
    ...(brewMode === 'iced' ? { ice_g: iceG, hot_water_g: hotWaterTarget } : {}),
    ratio: ratioStr,
    water_total_g: waterTotalG,
    temperature: temp,
    water_profile_id: waterProfileId,
    water_profile: waterProfile,
    brew_time: brewTimeStr || rawRec.brew_time || '2:45 min',
    grind: calibratedGrindStr,
    grind_microns: `${microns} µm`,
    pours,
    steps: cleanSteps,
    notes: cleanNotes,
    grinders,
    active_grinder_dial: activeGrinderDial,
    physics_analysis: physicsAnalysis,
    jmax_rot: jmaxObj.rot,
    jmax_num: jmaxObj.num,
    jmax_click: jmaxObj.click
  };
}

/**
 * Deterministic Barista Extraction Physics Engine
 * Computes an optimal recipe based on coffee bean terroir, process, roast level, and brew method.
 */
function computeOfflineRecipe(batch) {
  const origin = batch.origin || 'Origen Especialidad';
  const variety = batch.variety || 'Variedad Arábica';
  const process = (batch.process || '').toLowerCase();
  const roast = (batch.roast_level || 'Medio').toLowerCase();
  const rawAltitude = batch.altitude || '';
  const method = batch.method || 'V60 (Filtrado)';

  const isEspresso = method.toLowerCase().includes('espresso');
  const isPulsar = method.toLowerCase().includes('pulsar');
  const isSwitch = method.toLowerCase().includes('switch');
  const isKalita = method.toLowerCase().includes('kalita');
  const isOrigami = method.toLowerCase().includes('origami');
  const isAeropressGo = IS_AEROPRESS_GO_RE.test(method);
  const isAeropress = !isAeropressGo && method.toLowerCase().includes('aero');
  const isFrench = method.toLowerCase().includes('prensa') || method.toLowerCase().includes('french');
  const isChemex = method.toLowerCase().includes('chemex');
  const isMoka = method.toLowerCase().includes('moka') || method.toLowerCase().includes('italiana');
  const isDrip = method.toLowerCase().includes('goteo') || method.toLowerCase().includes('drip') || method.toLowerCase().includes('eléctrica') || method.toLowerCase().includes('electrica');
  const brewMode = batch.brew_mode === 'iced' && !isEspresso ? 'iced' : 'hot';
  const waterProfileId = normalizeWaterProfileId(batch.water_profile_id || batch.water_profile);
  const waterProfileCfg = WATER_PROFILES[waterProfileId];

  let refDose = 15.0;
  if (isEspresso || isPulsar || isMoka || isDrip) {
    refDose = 18.0;
  } else if (isChemex) {
    refDose = 30.0;
  } else if (isFrench) {
    refDose = 20.0;
  } else if (isAeropressGo) {
    refDose = 14.0;
  } else {
    refDose = 15.0;
  }

  const parsedDose = parseFloat(batch.dose_in_g);
  const dose = (Number.isFinite(parsedDose) && parsedDose > 0) ? parsedDose : refDose;

  const roastDateStr = batch.roast_date || null;
  const freezeDateStr = batch.freeze_date || null;
  const daysSinceRoast = calculateDaysSinceRoast(roastDateStr, freezeDateStr);
  const isFrozen = isFrozenBatch(batch);
  const degasWindow = getDegassingWindow(batch.roast_level);
  const scaScore = parseFloat(batch.sca_score) || null;
  const activeGrinderRaw = (batch.grinder || 'jmax').toLowerCase();

  // Extract numeric altitude (e.g. "1850m", "1,900 msnm" -> 1850)
  const altitudeMatch = String(rawAltitude).replace(/,/g, '').match(/\d{3,4}/);
  const altitudeMeters = altitudeMatch ? parseInt(altitudeMatch[0], 10) : 1500;

  // 1. Method base parameters according to physical SCA / Kruve D50 guidelines
  let ratioStr = '1:15';
  let ratioMultiplier = 15;
  let baseMicrons = 720;
  let baseTemp = 93;
  let brewTime = '2:45 min';
  let grindDesc = 'Medio-Fino';

  const isLightRoast = roast.includes('claro') || roast.includes('light');
  const isDarkRoast = roast.includes('oscuro') || roast.includes('dark');
  const isWashed = process.includes('lavad') || process.includes('wash');
  const isAnaerobic = process.includes('anaerob') || process.includes('macer') || process.includes('ferment') || process.includes('co-ferment');
  const isNaturalOrAnaerobic = process.includes('natural') || isAnaerobic || process.includes('honey');

  if (isEspresso) {
    ratioMultiplier = isLightRoast ? 2.4 : (isDarkRoast ? 2.0 : 2.2);
    ratioStr = `1:${ratioMultiplier}`;
    baseMicrons = 260;
    baseTemp = isLightRoast ? 94 : (isDarkRoast ? 90 : 92);
    brewTime = isLightRoast ? '30s' : '26s';
    grindDesc = 'Espresso Fino';
  } else if (isPulsar) {
    ratioMultiplier = (isLightRoast && isWashed) ? 16.67 : 16.0;
    ratioStr = (isLightRoast && isWashed) ? '1:16.67' : '1:16';
    baseMicrons = 780;
    baseTemp = isLightRoast ? 94 : 93;
    brewTime = '3:30 min';
    grindDesc = 'Medio No-Bypass (750 - 830 µm)';
  } else if (isAeropressGo) {
    // AeroPress Go compact chamber (max ~220ml water)
    ratioMultiplier = isLightRoast ? 14.5 : (isDarkRoast ? 13.0 : 14.0);
    ratioStr = isLightRoast ? '1:14.5' : (isDarkRoast ? '1:13' : '1:14');
    baseMicrons = 580;
    baseTemp = 90;
    brewTime = '1:45 min';
    grindDesc = 'Medio-Fina (AeroPress Go)';
  } else if (isAeropress) {
    ratioMultiplier = isLightRoast ? 15.0 : 14.5;
    ratioStr = isLightRoast ? '1:15' : '1:14.5';
    baseMicrons = 620;
    baseTemp = 90;
    brewTime = '2:15 min';
    grindDesc = 'Medio Fino (AeroPress)';
  } else if (isMoka) {
    ratioMultiplier = isDarkRoast ? 8.5 : 9.0;
    ratioStr = `1:${ratioMultiplier}`;
    baseMicrons = 420;
    baseTemp = 92;
    brewTime = '3:30 min';
    grindDesc = 'Moka Italiana';
  } else if (isDrip) {
    ratioMultiplier = 16.5;
    ratioStr = '1:16.5';
    baseMicrons = 720;
    baseTemp = 93;
    brewTime = '4:00 min';
    grindDesc = 'Cafetera de Goteo';
  } else if (isFrench) {
    ratioMultiplier = isDarkRoast ? 14.0 : 15.0;
    ratioStr = `1:${ratioMultiplier}`;
    baseMicrons = 1050;
    baseTemp = 94;
    brewTime = '4:00 min';
    grindDesc = 'Grueso (Inmersión)';
  } else if (isChemex) {
    ratioMultiplier = 16.0;
    ratioStr = '1:16';
    baseMicrons = 880;
    baseTemp = 94;
    brewTime = '4:00 min';
    grindDesc = 'Medio-Grueso (Chemex)';
  } else if (isSwitch) {
    ratioMultiplier = 16.0;
    ratioStr = '1:16';
    baseMicrons = 700;
    baseTemp = 93;
    brewTime = '3:00 min';
    grindDesc = 'Media Híbrida (Hario Switch)';
  } else if (isKalita) {
    ratioMultiplier = 16.0;
    ratioStr = '1:16';
    baseMicrons = 760;
    baseTemp = 93;
    brewTime = '3:00 min';
    grindDesc = 'Media Plana (Kalita Wave)';
  } else if (isOrigami) {
    ratioMultiplier = 16.2;
    ratioStr = '1:16.2';
    baseMicrons = 680;
    baseTemp = 93;
    brewTime = '2:35 min';
    grindDesc = 'Media-Fina Cónica (Origami)';
  } else {
    // V60 / Pour-over adaptive ratio & temp
    baseMicrons = 720;
    grindDesc = 'Medio-Fino';
    baseTemp = 93;
    if (isLightRoast && isWashed) {
      ratioMultiplier = 16.6;
      ratioStr = '1:16.6';
      baseTemp = 93;
      brewTime = '3:00 min';
    } else if (isLightRoast && isNaturalOrAnaerobic) {
      ratioMultiplier = 15.5;
      ratioStr = '1:15.5';
      baseTemp = 92;
      brewTime = '2:45 min';
    } else if (isDarkRoast) {
      ratioMultiplier = 14.5;
      ratioStr = '1:14.5';
      baseTemp = 92;
      brewTime = '2:25 min';
    } else {
      ratioMultiplier = 15.0;
      ratioStr = '1:15';
      baseTemp = 92;
      brewTime = '2:45 min';
    }
  }

  // 2. Physical Terroir & Roast Adjustments to Particle Size (D50)
  let deltaMicrons = 0;
  const reasons = [];

  const isPreground = String(batch.grinder_mode || batch.grinder || '').toLowerCase() === 'preground';

  // Escalado físico por profundidad del lecho (Ley de Darcy)
  const doseDeltaMicrons = Math.round((dose - refDose) * (isEspresso ? 5.0 : 8.0));
  deltaMicrons += doseDeltaMicrons;
  if (!isPreground && Math.abs(dose - refDose) >= 0.5) {
    const directionWord = dose > refDose ? 'más profunda, molienda +' : 'menos profunda, molienda -';
    reasons.push(`Escalado de dosis (${dose}g vs base ${refDose}g: cama de café ${directionWord}${Math.abs(doseDeltaMicrons)}µm para regular tiempo de contacto)`);
  }

  // Roast level adjustment
  if (isLightRoast) {
    deltaMicrons -= 20; // Finer grind for dense bean
    if (!isPulsar && !isAeropress && !isAeropressGo && !isEspresso) {
      baseTemp = Math.min(96, baseTemp + 2);
    }
    reasons.push('Tueste claro (grano denso: molienda fina y alta temp para maximizar solubilidad)');
  } else if (isDarkRoast) {
    deltaMicrons += 40; // Coarser grind for brittle bean
    if (!isPulsar && !isAeropress && !isAeropressGo && !isEspresso) {
      baseTemp = Math.max(86, baseTemp - 3);
    }
    reasons.push('Tueste oscuro (grano poroso y soluble: molienda abierta y temp moderada para evitar amargor)');
  }

  // Process adjustment
  if (isAnaerobic) {
    deltaMicrons += 25;
    baseTemp = Math.max(88, baseTemp - 2);
    reasons.push('Proceso anaeróbico / maceración carbónica (grano ultra-soluble: molienda abierta y menor temperatura para evitar sobre-extracción alcohólica o amarga)');
  } else if (isNaturalOrAnaerobic) {
    deltaMicrons += 30; // Naturals produce more fines
    reasons.push('Proceso natural / honey (alta carga de azúcares y finos: molienda abierta para evitar compactación)');
  } else if (isWashed) {
    reasons.push('Proceso lavado (taza limpia y acidez brillante: favorece percolación continua)');
  }

  // Altitude adjustment
  if (altitudeMeters > 1700) {
    deltaMicrons -= 10;
    baseTemp = Math.min(96, baseTemp + 1);
    reasons.push(`Altitud SHB (${altitudeMeters}m: densidad celular alta)`);
  } else if (altitudeMeters < 1200) {
    deltaMicrons += 10;
    baseTemp = Math.max(86, baseTemp - 1);
    reasons.push(`Baja altitud (${altitudeMeters}m: grano menos denso)`);
  }

  // Días de Reposo / Desgasificación de CO2 (alineado por nivel de tueste y congelación)
  const isVeryFresh = daysSinceRoast !== null && daysSinceRoast < degasWindow.readyFrom;
  if (daysSinceRoast !== null) {
    if (daysSinceRoast < degasWindow.readyFrom) {
      deltaMicrons += 15; // Compensate violent CO2 bubbling
      reasons.push(`Grano recién tostado (<${degasWindow.readyFrom} días: alta presión de CO₂, bloom extendido a 50-60s para desgasificar sin canalizaciones)`);
    } else if (daysSinceRoast <= degasWindow.peakUntil) {
      reasons.push(`Ventana de tueste óptima (${daysSinceRoast} días, curva ${degasWindow.readyFrom}–${degasWindow.peakUntil}d: pico de solubilidad y balance aromático)`);
    } else if (daysSinceRoast > 45) {
      deltaMicrons -= 15;
      baseTemp = Math.min(96, baseTemp + 1);
      reasons.push(`Tueste maduro (${daysSinceRoast} días: baja presión de gas, molienda levemente más cerrada para sostener extracción)`);
    } else {
      reasons.push(`Post-pico (${daysSinceRoast} días, sobre ${degasWindow.peakUntil}d): desgasificación avanzada, flujo estable`);
    }
  }

  // Grano Congelado en Cava (-18°C)
  if (isFrozen) {
    deltaMicrons -= 15; // Unimodal fracture, fewer erratic fines
    reasons.push('Grano congelado en cava a -18°C (fractura criogénica unimodal con menor producción de finos)');
  }

  // Puntaje SCA y Variedades de Alta Gama
  if (scaScore && scaScore >= 88) {
    reasons.push(`Lote de alta gama (SCA ${scaScore}: protocolo de vertidos suaves para preservar volátiles aromáticos)`);
  } else if (/geisha|chiroso|sidra|pink bourbon|bourbon rosado|eugenioides|wush wush/i.test(variety)) {
    reasons.push(`Variedad floral/frutal delicada (${variety}: agitación suave para proteger volátiles aromáticos)`);
  }

  // Perfil de taza deseado (Claridad / Balance / Cuerpo)
  const cupStyle = String(batch.cup_style || 'balanced').toLowerCase().trim();
  if (cupStyle === 'clarity') {
    ratioMultiplier = Math.round((ratioMultiplier + (isEspresso ? 0.3 : 0.7)) * 10) / 10;
    ratioStr = `1:${ratioMultiplier}`;
    if (!isDarkRoast && !isAnaerobic) baseTemp = Math.min(96, baseTemp + 1);
    deltaMicrons += isEspresso ? 0 : 15; // Slightly cleaner flow / fewer trapped fines
    reasons.push('Perfil Claridad/Floral (ratio más largo y baja agitación para máxima nitidez aromática)');
  } else if (cupStyle === 'body') {
    ratioMultiplier = Math.max(isEspresso ? 1.8 : 13.0, Math.round((ratioMultiplier - (isEspresso ? 0.2 : 0.8)) * 10) / 10);
    ratioStr = `1:${ratioMultiplier}`;
    baseTemp = Math.max(88, baseTemp - 1);
    deltaMicrons -= isEspresso ? 0 : 15; // Slightly richer extraction
    reasons.push('Perfil Cuerpo/Dulzor (ratio más concentrado y pulsos cortos para textura sedosa)');
  }

  // Base Bar Water Optimization (default: Bidón 20L / Benedictino <35 ppm; selectable SCA / Medium / Hard presets)
  if (waterProfileId === 'soft_purified') {
    if (!isDarkRoast && !isAnaerobic) {
      if (!isPulsar) {
        deltaMicrons -= isEspresso ? 5 : 15;
      }
      const maxWaterTempCap = isEspresso ? 94 : (isPulsar ? 95 : ((isAeropressGo || isAeropress) ? 91 : 96));
      baseTemp = Math.min(maxWaterTempCap, baseTemp + 1);
      reasons.push('Agua base purificada (Bidón 20L / Benedictino <35 ppm TDS): extracción compensada con mayor energía térmica/superficie para ganar dulzor y redondear acidez');
    }
  } else {
    deltaMicrons += waterProfileCfg.micronDelta;
    const maxWaterTempCap = isEspresso ? 94 : (isPulsar ? 95 : ((isAeropressGo || isAeropress) ? 92 : 96));
    baseTemp = Math.min(maxWaterTempCap, baseTemp + waterProfileCfg.tempDelta);
    reasons.push(`Agua ${waterProfileCfg.label}: ajuste calibrado (${waterProfileCfg.micronDelta >= 0 ? '+' : ''}${waterProfileCfg.micronDelta} µm${waterProfileCfg.tempDelta ? `, +${waterProfileCfg.tempDelta}°C` : ''})`);
  }

  // Summer Flash Brew (Iced Pour-Over / Filter): -50 µm and +1°C to extract cleanly into hot concentrate over ice
  if (brewMode === 'iced') {
    deltaMicrons -= 50;
    baseTemp = Math.min(96, baseTemp + 1);
    reasons.push('Modo Flash Brew (Hielo): -50 µm y +1°C para extraer con 62% de agua caliente sobre 38% de hielo en jarra');
  }

  // Memoria Barista: shift baseline anchor BEFORE clamping when batch+method has recent sensory history
  const recentSameBatch = Array.isArray(batch.recent_brews)
    ? batch.recent_brews.filter(r => r && !r.isUserPalateFallback)
    : [];
  // Sin opinión no hay taza de la que aprender: puede ser solo una receta guardada
  const lastBrew = recentSameBatch.find(r => r.sensory_extraction || r.next_grind) || null;
  let fromLastBrew = false;
  if (lastBrew) {
    const ext = String(lastBrew.sensory_extraction || '').toLowerCase();
    const stepShift = isEspresso ? 15 : 30;
    const nextGrind = lastBrew.next_grind || (isOldGuideBrew(lastBrew) ? lastBrew.grind : null);
    const nextMicrons = dialToMicrons(nextGrind, lastBrew.grinder || batch.grinder);
    const usedMicrons = dialToMicrons(lastBrew.grind, lastBrew.grinder || batch.grinder);
    const lastTemp = parseInt(lastBrew.next_temperature || lastBrew.temperature, 10);
    if (nextMicrons || usedMicrons) {
      fromLastBrew = true;
      let target = nextMicrons || usedMicrons;
      if (!nextMicrons && /sub|ácid|acid|agrio|sour/.test(ext)) target -= stepShift;
      else if (!nextMicrons && /sobre|amarg|bitter|seco/.test(ext)) target += stepShift;
      deltaMicrons = target - baseMicrons;
      if (lastTemp >= 80 && lastTemp <= 100) baseTemp = lastTemp;
      reasons.push(`Memoria Barista: parte de tu última taza en ${method} (${target} µm)`);
    } else if (/sub|ácid|acid|agrio|sour/.test(ext)) {
      deltaMicrons -= stepShift;
      reasons.push(`Memoria Barista: cerramos -${stepShift} µm respecto al ancla tras tu última taza sub-extraída en ${method}`);
    } else if (/sobre|amarg|bitter|seco/.test(ext)) {
      deltaMicrons += stepShift;
      reasons.push(`Memoria Barista: abrimos +${stepShift} µm respecto al ancla tras tu última taza sobre-extraída en ${method}`);
    }
  }

  // Clamping within safe physical SCA particle size boundaries
  let minSafeM = 200;
  let maxSafeM = 1250;
  if (isEspresso) { minSafeM = 180; maxSafeM = 360; }
  else if (isFrench) { minSafeM = 850; maxSafeM = 1250; }
  else if (isPulsar) { minSafeM = 740; maxSafeM = 880; } // Rango seguro no-bypass: evita colapso de flujo en filtro plano
  else if (isAeropressGo || isAeropress) { minSafeM = 480; maxSafeM = 720; }
  else if (isSwitch) { minSafeM = 560; maxSafeM = 860; }
  else if (isKalita) { minSafeM = 620; maxSafeM = 900; }
  else if (isOrigami) { minSafeM = 540; maxSafeM = 840; }
  else if (isChemex) { minSafeM = 800; maxSafeM = 1000; }
  else if (isMoka) { minSafeM = 340; maxSafeM = 520; }
  else if (isDrip) { minSafeM = 600; maxSafeM = 860; }
  else { minSafeM = 580; maxSafeM = 880; } // V60 / Pour-over

  const finalMicrons = Math.max(minSafeM, Math.min(maxSafeM, Math.round(baseMicrons + deltaMicrons)));
  const jmaxObj = micronsToJMax(finalMicrons);
  const finalKUltra = micronsToKUltra(finalMicrons);
  const finalOde = micronsToOdeGen2(finalMicrons, isPulsar);
  const finalDF54 = micronsToDF54(finalMicrons);
  const finalComandante = micronsToComandante(finalMicrons);
  const finalFemobook = micronsToFemobook(finalMicrons);
  const finalKingrinder = micronsToKingrinder(finalMicrons);
  const finalTimemore = micronsToTimemore(finalMicrons);
  const finalTimemoreC3 = micronsToTimemoreC3(finalMicrons);
  const finalBaratza = micronsToBaratza(finalMicrons, isEspresso);

  // Compute total water & physical chamber/bypass split (AeroPress Go 210ml, AeroPress 250ml, Pulsar Mini 400ml)
  const chamberMax = getChamberMaxForMethod(method);
  const reqTargetWater = parseFloat(batch.target_water_g);
  const reqBypassWater = parseFloat(batch.bypass_water_g);
  const hasExplicitWater = Number.isFinite(reqTargetWater) && reqTargetWater > 0;

  let totalWaterG = hasExplicitWater ? Math.round(reqTargetWater) : Math.round(dose * ratioMultiplier);
  if (isAeropressGo && !hasExplicitWater && !(Number.isFinite(reqBypassWater) && reqBypassWater > 0) && totalWaterG > 215) {
    totalWaterG = 210;
  }
  ratioStr = `1:${(Math.round((totalWaterG / dose) * 10) / 10)}`;

  let chamberWaterG = chamberMax ? Math.min(totalWaterG, chamberMax) : totalWaterG;
  let bypassWaterG = Math.max(0, totalWaterG - chamberWaterG);
  if (Number.isFinite(reqBypassWater) && reqBypassWater > 0 && bypassWaterG === 0) {
    bypassWaterG = Math.min(totalWaterG, Math.round(reqBypassWater));
    chamberWaterG = Math.max(0, totalWaterG - bypassWaterG);
  }

  const bloomWaterG = isEspresso
    ? Math.round(dose * 0.5)
    : (isPulsar
      ? Math.min(chamberWaterG, Math.round(dose * (60 / 18)))
      : (isAeropressGo ? Math.min(chamberWaterG, Math.min(40, Math.round(dose * 2.8))) : Math.min(chamberWaterG, Math.min(65, Math.round(dose * (isVeryFresh ? 3.3 : 3.0))))));
  const remainingWaterG = Math.max(0, chamberWaterG - bloomWaterG);

  // 3. Pour sequences
  let pours = [];
  let steps = [];

  const bloomTimeStr = isVeryFresh ? '0:00 - 0:50' : '0:00 - 0:45';
  const bloomDesc = isVeryFresh
    ? 'Bloom extendido (50s) en espiral suave para evacuar abundante CO₂ de grano fresco sin canalizaciones.'
    : 'Verter en espiral suave asegurando humectación completa para desgasificación.';

  if (isEspresso) {
    pours = [
      { step: 1, phase_type: 'preinfusion', label: 'Pre-infusión Espresso', water_g: bloomWaterG, total_water_g: bloomWaterG, time: '0s - 6s', description: 'Pre-infusión suave a 2-3 bar para saturar homogéneamente la pastilla.' },
      { step: 2, phase_type: 'extraction', label: 'Extracción Principal', water_g: remainingWaterG, total_water_g: totalWaterG, time: `6s - ${brewTime}`, description: 'Rampa de presión constante hasta alcanzar el rendimiento objetivo.' }
    ];
    steps = [
      `Distribuir uniformemente ${dose}g de café molido en portafiltro y tampear nivelado.`,
      `Ajustar molino J-Max a ${jmaxObj.display} o Femobook A2 a ${finalFemobook}.`,
      `Iniciar extracción con pre-infusión hasta alcanzar ${totalWaterG}g en taza.`,
      `Servir inmediatamente en taza pre-calentada y evaluar balance de crema.`
    ];
  } else if (isPulsar) {
    const pulse1 = Math.min(remainingWaterG, Math.round(dose * (120 / 18)));
    const pulse2 = Math.max(0, remainingWaterG - pulse1);
    const bloomSec = isVeryFresh ? '55-60s' : '45-50s';
    const bloomTime = isVeryFresh ? '0:00 - 0:55' : '0:00 - 0:45';
    const p1Time = isVeryFresh ? '0:55 - 1:50' : '0:45 - 1:45';
    pours = [
      {
        step: 1,
        phase_type: 'bloom',
        title: 'Bloom e Inmersión (🔒 Válvula CERRADA)',
        label: 'Bloom e Inmersión (🔒 Válvula CERRADA)',
        valve: 'closed',
        water_g: bloomWaterG,
        total_water_g: bloomWaterG,
        time: bloomTime,
        description: `Verter agua a través de la tapa de dispersión con válvula 100% cerrada. Bloom estático de ${bloomSec} para saturar la cama sin pérdidas.`
      },
      {
        step: 2,
        phase_type: 'pour',
        title: '1º Vertido Percolación (⚡ Válvula 45-50% de flujo)',
        label: '1º Vertido Percolación (⚡ Válvula 45-50% de flujo)',
        valve: 'half',
        water_g: pulse1,
        total_water_g: bloomWaterG + pulse1,
        time: p1Time,
        description: 'Abrir la válvula al 45-50% de flujo (~2-2.5 ml/s). Verter manteniendo 1 cm de columna de agua limpia sobre el dispersor.'
      },
      {
        step: 3,
        phase_type: 'pour',
        title: '2º Vertido Final (🔓 Válvula 100% ABIERTA)',
        label: '2º Vertido Final (🔓 Válvula 100% ABIERTA)',
        valve: 'open',
        water_g: pulse2,
        total_water_g: chamberWaterG,
        time: '1:45 - 2:45',
        description: 'Completar el agua de cámara manteniendo la columna estable antes del drenado final.'
      },
      {
        step: 4,
        phase_type: 'drawdown',
        title: 'Drenado Final (🔓 Válvula 100% ABIERTA)',
        label: 'Drenado Final (🔓 Válvula 100% ABIERTA)',
        valve: 'open',
        water_g: 0,
        total_water_g: chamberWaterG,
        time: '2:45 - 3:30',
        description: 'Abrir la válvula al 100% para drenado libre por gravedad hasta obtener una cama plana.'
      }
    ];
    if (bypassWaterG > 0) {
      pours.push({
        step: 5,
        phase_type: 'pour',
        title: 'Bypass en taza',
        label: 'Bypass en taza',
        valve: 'none',
        water_g: bypassWaterG,
        total_water_g: totalWaterG,
        time: '3:30 - 3:45',
        description: `Añadir +${bypassWaterG}g de agua caliente directo al servidor para completar ${totalWaterG}g sin desbordar los 400 ml de cámara.`
      });
    }
    steps = [
      `Colocar filtro de papel enjuagado en NextLevel Pulsar Mini y cerrar la válvula de control al 100%.`,
      `Añadir ${dose}g con molienda calibrada en ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Colocar dispersor de agua. Verter ${bloomWaterG}g a ${baseTemp}°C a través de la tapa con válvula cerrada (bloom de ${bloomSec}).`,
      `Abrir la válvula al 45-50% de flujo (~2-2.5 ml/s) y verter ${pulse1}g manteniendo columna de agua de ~1 cm sobre el dispersor.`,
      `Verter ${pulse2}g adicionales hasta ${chamberWaterG}g y abrir la válvula al 100% para un drenado limpio hasta cama plana.${bypassWaterG > 0 ? ` Completar en servidor con +${bypassWaterG}g de bypass.` : ''}`
    ];
  } else if (isAeropressGo) {
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Bloom / Pre-infusión', water_g: bloomWaterG, total_water_g: bloomWaterG, time: '0:00 - 0:30', description: 'Verter agua y agitar suavemente 3 veces con la paleta para saturación total.' },
      { step: 2, phase_type: 'pour', label: 'Llenado Cámara Go', water_g: remainingWaterG, total_water_g: chamberWaterG, time: '0:30 - 1:15', description: `Completar agua hasta ${chamberWaterG}g (capacidad cámara compacta 210 ml). Colocar émbolo para retención térmica.` },
      { step: 3, phase_type: 'press', label: 'Prensado Suave', water_g: 0, total_water_g: chamberWaterG, time: '1:15 - 1:45', description: 'Prensado uniforme durante 30 segundos hasta escuchar el primer silbido de aire.' }
    ];
    if (bypassWaterG > 0) {
      pours.push({
        step: 4,
        phase_type: 'pour',
        label: 'Bypass en taza',
        title: 'Bypass en taza',
        water_g: bypassWaterG,
        total_water_g: totalWaterG,
        time: '1:45 - 2:00',
        description: `Añadir +${bypassWaterG}g de agua caliente directo en la taza para diluir el concentrado hasta ${totalWaterG}g totales.`
      });
    }
    steps = [
      `Colocar filtro de papel en la tapa compacta de AeroPress Go y enjuagar con agua caliente.`,
      `Añadir ${dose}g molidos a ajuste ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Verter ${bloomWaterG}g a ${baseTemp}°C, agitar 3 veces y completar en cámara hasta ${chamberWaterG}g.`,
      `Colocar el émbolo para generar vacío y reposar hasta el minuto 1:15.`,
      `Prensar suavemente durante 30 segundos directo en la taza Go.${bypassWaterG > 0 ? ` Diluir con +${bypassWaterG}g de agua caliente (bypass).` : ''}`
    ];
  } else if (isAeropress) {
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Bloom / Saturación', water_g: bloomWaterG, total_water_g: bloomWaterG, time: '0:00 - 0:35', description: 'Saturación homogénea y agitación circular breve.' },
      { step: 2, phase_type: 'pour', label: 'Infusión Principal', water_g: remainingWaterG, total_water_g: chamberWaterG, time: '0:35 - 1:30', description: `Llenar cámara hasta ${chamberWaterG}g (máx 250 ml). Colocar émbolo para crear sello de vacío.` },
      { step: 3, phase_type: 'press', label: 'Prensado Controlado', water_g: 0, total_water_g: chamberWaterG, time: '1:30 - 2:15', description: 'Prensado suave constante de 45 segundos deteniéndose al primer escape de aire.' }
    ];
    if (bypassWaterG > 0) {
      pours.push({
        step: 4,
        phase_type: 'pour',
        label: 'Bypass en taza',
        title: 'Bypass en taza',
        water_g: bypassWaterG,
        total_water_g: totalWaterG,
        time: '2:15 - 2:30',
        description: `Añadir +${bypassWaterG}g de agua caliente directo en la taza para diluir el concentrado hasta ${totalWaterG}g totales.`
      });
    }
    steps = [
      `Preparar AeroPress en posición estándar o invertida con filtro enjuagado.`,
      `Dosificar ${dose}g con molienda ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook).`,
      `Verter agua a ${baseTemp}°C hasta ${chamberWaterG}g en cámara y dejar reposar en inmersión.`,
      `Prensar suave y servir en taza precalentada.${bypassWaterG > 0 ? ` Completar con +${bypassWaterG}g de bypass en taza.` : ''}`
    ];
  } else if (isMoka) {
    pours = [
      { step: 1, phase_type: 'pour', label: 'Base con agua caliente', water_g: totalWaterG, total_water_g: totalWaterG, time: '0:00 - 0:25', start_sec: 0, end_sec: 25, duration_sec: 25, description: 'Llena el depósito inferior con agua caliente justo debajo de la válvula de seguridad.' },
      { step: 2, phase_type: 'agitation', label: 'Cargar sin presionar', water_g: 0, total_water_g: totalWaterG, time: '0:25 - 0:45', start_sec: 25, end_sec: 45, duration_sec: 20, description: 'Llena el embudo al ras sin apelmazar el café, limpia el borde y enrosca firme.' },
      { step: 3, phase_type: 'extraction', label: 'Extracción a fuego bajo', water_g: 0, total_water_g: totalWaterG, time: '0:45 - 3:30', start_sec: 45, end_sec: 210, duration_sec: 165, description: 'Calienta a fuego bajo con la tapa abierta; retira del fuego al primer borboteo constante.' }
    ];
    steps = [
      `Llena el depósito inferior con ${totalWaterG} ml de agua caliente hasta debajo de la válvula.`,
      `Carga ${dose}g de café en el filtro sin presionarlo.`,
      `Lleva a fuego bajo con tapa abierta y retira apenas aparezca espuma dorada sin dejar hervir.`
    ];
  } else if (isDrip) {
    const prewet = Math.min(60, Math.round(totalWaterG * 0.15));
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Preparar filtro y carga', water_g: prewet, total_water_g: prewet, time: '0:00 - 0:30', start_sec: 0, end_sec: 30, duration_sec: 30, description: 'Enjuaga el filtro de papel, coloca el café nivelado y llena el tanque.' },
      { step: 2, phase_type: 'pour', label: 'Ciclo de goteo automático', water_g: Math.max(0, totalWaterG - prewet), total_water_g: totalWaterG, time: '0:30 - 3:30', start_sec: 30, end_sec: 210, duration_sec: 180, description: 'Enciende la cafetera y deja caer el agua de forma uniforme.' },
      { step: 3, phase_type: 'drawdown', label: 'Integrar jarra y servir', water_g: 0, total_water_g: totalWaterG, time: '3:30 - 4:00', start_sec: 210, end_sec: 240, duration_sec: 30, description: 'Mueve suavemente la jarra en círculos antes de servir en taza.' }
    ];
    steps = [
      `Enjuaga el filtro de papel y añade ${dose}g de café en el filtro.`,
      `Llena el tanque con ${totalWaterG} ml de agua y enciende la cafetera.`,
      `Agita suavemente la jarra al terminar para equilibrar cuerpo y dulzor.`
    ];
  } else if (isFrench) {
    pours = [
      { step: 1, phase_type: 'pour', label: 'Infusión Total Inmersión', water_g: totalWaterG, total_water_g: totalWaterG, time: '0:00 - 0:45', start_sec: 0, end_sec: 45, duration_sec: 45, description: 'Verter toda el agua de forma enérgica para asegurar humectación completa.' },
      { step: 2, phase_type: 'steep', label: 'Inmersión y Reposo', water_g: 0, total_water_g: totalWaterG, time: '0:45 - 3:30', start_sec: 45, end_sec: 210, duration_sec: 165, description: 'Colocar la tapa sin bajar el émbolo y dejar infusionar en reposo.' },
      { step: 3, phase_type: 'agitation', label: 'Ruptura de Costra', water_g: 0, total_water_g: totalWaterG, time: '3:30 - 4:00', start_sec: 210, end_sec: 240, duration_sec: 30, description: 'Romper la costra superficial con cuchara y retirar la espuma de finos.' },
      { step: 4, phase_type: 'press', label: 'Filtrado / Prensado', water_g: 0, total_water_g: totalWaterG, time: '4:00 - 4:30', start_sec: 240, end_sec: 270, duration_sec: 30, description: 'Colocar el émbolo en la superficie sin aplastar la cama y decantar.' }
    ];
    steps = [
      `Moler ${dose}g de café a granulometría gruesa (${jmaxObj.display} J-Max).`,
      `Verter ${totalWaterG}g de agua a ${baseTemp}°C y colocar la tapa sin bajar el émbolo.`,
      `A los 3:30 minutos, romper la costra con cuchara y limpiar impurezas flotantes.`,
      `Bajar el émbolo lentamente hasta el nivel del líquido y decantar suavemente.`
    ];
  } else if (isSwitch) {
    const openPour = Math.round(remainingWaterG * 0.5);
    const steepPour = Math.max(0, remainingWaterG - openPour);
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Bloom Abierto (Switch)', valve: 'open', water_g: bloomWaterG, total_water_g: bloomWaterG, time: bloomTimeStr, description: 'Válvula abierta para saturar el lecho y desgasificar CO₂ de forma limpia.' },
      { step: 2, phase_type: 'pour', label: '1º Vertido Percolación (Abierto)', valve: 'open', water_g: openPour, total_water_g: bloomWaterG + openPour, time: '0:45 - 1:30', description: 'Válvula abierta: vertido en espiral suave para nitidez y acidez brillante.' },
      { step: 3, phase_type: 'steep', label: 'Inmersión Híbrida (Cerrado)', valve: 'closed', water_g: steepPour, total_water_g: chamberWaterG, time: '1:30 - 2:30', description: 'Cerrar switch, completar el agua y dejar infusionar 60s para dulzor y cuerpo.' },
      { step: 4, phase_type: 'drawdown', label: 'Liberación Final (Abierto)', valve: 'open', water_g: 0, total_water_g: chamberWaterG, time: '2:30 - 3:05', description: 'Abrir switch al 100% y dejar drenar hasta cama plana.' }
    ];
    steps = [
      'Enjuagar filtro cónico V60 en el Hario Switch y dejar la válvula abierta.',
      `Añadir ${dose}g molidos a ajuste ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Bloom (${bloomWaterG}g) + 1º vertido (${openPour}g) con válvula abierta a ${baseTemp}°C.`,
      `Cerrar la válvula, verter ${steepPour}g restantes hasta ${chamberWaterG}g y dejar infusionar 60s.`,
      'Abrir válvula y servir al finalizar el drenado.'
    ];
  } else if (isKalita) {
    const kPulse = Math.round(remainingWaterG / 3);
    const kLast = Math.max(0, remainingWaterG - kPulse * 2);
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Bloom Plano Wave', water_g: bloomWaterG, total_water_g: bloomWaterG, time: bloomTimeStr, description: bloomDesc },
      { step: 2, phase_type: 'pour', label: '1º Pulso Wave', water_g: kPulse, total_water_g: bloomWaterG + kPulse, time: '0:45 - 1:20', description: 'Pulsos concéntricos al centro manteniendo lecho nivelado.' },
      { step: 3, phase_type: 'pour', label: '2º Pulso Wave', water_g: kPulse, total_water_g: bloomWaterG + kPulse * 2, time: '1:20 - 1:55', description: 'Mantener columna de agua baja y constante.' },
      { step: 4, phase_type: 'pour', label: '3º Pulso Final', water_g: kLast, total_water_g: totalWaterG, time: '1:55 - 3:00', description: 'Completar agua y dejar drenar por los 3 orificios del Wave.' }
    ];
    steps = [
      'Enjuagar filtro Kalita Wave respetando las ondas laterales.',
      `Moler ${dose}g a ajuste ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Bloom de ${bloomWaterG}g a ${baseTemp}°C seguido de 3 pulsos simétricos centrados.`
    ];
  } else if (isOrigami) {
    const oPulse1 = Math.round(remainingWaterG * 0.55);
    const oPulse2 = Math.max(0, remainingWaterG - oPulse1);
    pours = [
      { step: 1, phase_type: 'bloom', label: 'Bloom Cónico Origami', water_g: bloomWaterG, total_water_g: bloomWaterG, time: '0:00 - 0:35', description: 'Saturación uniforme en cono de 20 nervaduras.' },
      { step: 2, phase_type: 'pour', label: '1º Vertido Laminar', water_g: oPulse1, total_water_g: bloomWaterG + oPulse1, time: '0:35 - 1:20', description: 'Vertido suave al centro aprovechando el drenado ágil.' },
      { step: 3, phase_type: 'pour', label: '2º Vertido Final', water_g: oPulse2, total_water_g: totalWaterG, time: '1:20 - 2:35', description: 'Completar el agua total sin agitación excesiva.' }
    ];
    steps = [
      'Asentar filtro cónico en las 20 canales del Origami y precalentar.',
      `Moler ${dose}g a ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Verter ${totalWaterG}g totales a ${baseTemp}°C en dos fases tras un bloom rápido.`
    ];
  } else if (isLightRoast && isWashed) {
    // 4-pour high extraction for light washed specialty
    const p1 = Math.round(remainingWaterG * 0.35);
    const p2 = Math.round(remainingWaterG * 0.35);
    const p3 = totalWaterG - bloomWaterG - p1 - p2;
    pours = [
      { step: 1, label: isVeryFresh ? 'Bloom Extendido (CO₂)' : 'Bloom Prolongado', water_g: bloomWaterG, total_water_g: bloomWaterG, time: bloomTimeStr, description: bloomDesc },
      { step: 2, label: '1º Vertido (Claridad)', water_g: p1, total_water_g: bloomWaterG + p1, time: isVeryFresh ? '0:50 - 1:30' : '0:45 - 1:25', description: 'Vertido continuo concéntrico desde baja altura para promover dulzor.' },
      { step: 3, label: '2º Vertido (Acidez & Notas)', water_g: p2, total_water_g: bloomWaterG + p1 + p2, time: isVeryFresh ? '1:30 - 2:15' : '1:25 - 2:10', description: 'Vertido con espiral amplia hacia las paredes sin tocar el papel.' },
      { step: 4, label: '3º Vertido Final', water_g: p3, total_water_g: totalWaterG, time: isVeryFresh ? '2:15 - 3:05' : '2:10 - 3:00', description: 'Vertido central suave de asentamiento. Ligero swirl final para cama plana.' }
    ];
    steps = [
      `Enjuagar filtro cónico con abundante agua caliente y precalentar el servidor.`,
      `Moler ${dose}g a ajuste ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Realizar bloom de ${isVeryFresh ? '50' : '45'} segundos con agua a ${baseTemp}°C.`,
      `Completar los 3 pulsos continuos y servir al terminar el drenado total.`
    ];
  } else {
    // 3-pour balanced pour-over
    const pulse1 = Math.round(remainingWaterG * 0.55);
    const pulse2 = totalWaterG - bloomWaterG - pulse1;
    pours = [
      { step: 1, label: isVeryFresh ? 'Bloom Extendido (CO₂)' : 'Bloom / Pre-infusión', water_g: bloomWaterG, total_water_g: bloomWaterG, time: bloomTimeStr, description: bloomDesc },
      { step: 2, label: '1º Vertido Principal', water_g: pulse1, total_water_g: bloomWaterG + pulse1, time: isVeryFresh ? '0:50 - 1:40' : '0:45 - 1:35', description: 'Vertido continuo y concéntrico sin tocar las paredes de papel.' },
      { step: 3, label: '2º Vertido Final', water_g: pulse2, total_water_g: totalWaterG, time: isVeryFresh ? '1:40 - 2:50' : '1:35 - 2:45', description: 'Vertido de asentamiento. Ligero swirl al final para aplanar la cama.' }
    ];
    steps = [
      `Enjuagar filtro de papel con agua caliente y descartar agua del servidor.`,
      `Pesar ${dose}g de café y moler en ajuste ${jmaxObj.display} (J-Max) o ${finalFemobook} (Femobook A2).`,
      `Realizar Bloom de ${isVeryFresh ? '50' : '45'} segundos asegurando saturación homogénea.`,
      `Completar los vertidos con agua a ${baseTemp}°C y servir al finalizar el drenado.`
    ];
  }

  const reasonText = reasons.length > 0 ? reasons.join('. ') : 'Calibración balanceada para extracción dulce y limpia.';

  // Complete Grinders Map
  const grinders = {
    jmax: `${jmaxObj.display} (${jmaxObj.rot} Rot. ${jmaxObj.num} Núm. ${jmaxObj.click} Clics)`,
    k_ultra: finalKUltra,
    ode_gen2: finalOde === 'No apto para espresso' ? 'No apto para espresso' : `Ajuste ${finalOde} (Muelas Planas 64mm)`,
    df54: finalDF54,
    comandante: finalComandante,
    femobook_a2: finalFemobook,
    kingrinder_k6: finalKingrinder,
    timemore: finalTimemore,
    timemore_c3: finalTimemoreC3,
    baratza: finalBaratza
  };

  // Resolve Active Grinder (checks timemore_c3/c3 before timemore/c2)
  const activeGrinderId = resolveBackendGrinderKey(activeGrinderRaw);

  const grinderMeta = {
    jmax: { name: '1Zpresso J-Max', burr: 'Cónica 48mm Titanio (Bimodal)', microns: `${finalMicrons} µm` },
    k_ultra: { name: '1Zpresso K-Ultra', burr: 'Cónica 48mm Heptagonal (Bimodal Balanceado)', microns: `${finalMicrons} µm` },
    ode_gen2: { name: 'Fellow Ode Gen 2', burr: 'Plana 64mm Gen 2 (Unimodal Alta Claridad)', microns: `${finalMicrons} µm` },
    df54: { name: 'DF54', burr: 'Plana 54mm Acero Inox (Single Dose)', microns: `${finalMicrons} µm` },
    comandante: { name: 'Comandante C40 MK4', burr: 'Cónica 39mm Nitro Blade', microns: `${finalMicrons} µm` },
    femobook_a2: { name: 'Femobook A2', burr: 'Cónica 40mm', microns: `${finalMicrons} µm` },
    kingrinder_k6: { name: 'Kingrinder K6', burr: 'Cónica 48mm Heptagonal', microns: `${finalMicrons} µm` },
    timemore: { name: 'Timemore C2', burr: 'Cónica 38mm (5-Core)', microns: `${finalMicrons} µm` },
    timemore_c3: { name: 'Timemore C3', burr: 'Cónica 38mm S2C 660', microns: `${finalMicrons} µm` },
    baratza: { name: 'Baratza Encore / ESP', burr: 'Cónica 40mm M2', microns: `${finalMicrons} µm` }
  };

  const activeGrinderDial = {
    grinder_id: activeGrinderId,
    grinder_name: grinderMeta[activeGrinderId]?.name || '1Zpresso J-Max',
    dial: grinders[activeGrinderId] || grinders.jmax,
    burr_type: grinderMeta[activeGrinderId]?.burr || 'Cónica de Especialidad',
    microns: `${finalMicrons} µm`
  };

  // Structured Multivariable Physics Analysis
  const physicsAnalysis = {
    roast_and_density: isLightRoast
      ? 'Grano denso (SHB / tueste claro): requiere mayor temperatura y molienda controlada para extraer compuestos solubles internos.'
      : (isDarkRoast
        ? 'Grano poroso y altamente soluble: menor temperatura para prevenir compuestos fenólicos amargos.'
        : 'Desarrollo equilibrado de caramelización y solubilidad estándar.'),
    degas_and_rest: daysSinceRoast !== null
      ? (daysSinceRoast < degasWindow.readyFrom
        ? `Tueste fresco (${daysSinceRoast} días${isFrozen ? ', congelado en cava' : ''}; óptimo ${degasWindow.readyFrom}–${degasWindow.peakUntil}d): alta presión de CO₂, bloom extendido para evacuar gas sin turbulencias descontroladas.`
        : (daysSinceRoast <= degasWindow.peakUntil
          ? `Ventana óptima (${daysSinceRoast} días${isFrozen ? ', preservado en cava -18°C' : ''}; curva ${degasWindow.readyFrom}–${degasWindow.peakUntil}d): pico aromático estabilizado.`
          : (daysSinceRoast <= 45
            ? `Post-pico (${daysSinceRoast} días${isFrozen ? ', congelado en cava' : ''}): desgasificación completada, percolación uniforme.`
            : `Tueste maduro (${daysSinceRoast} días${isFrozen ? ', congelado en cava' : ''}): baja presión de gas, extracción asistida.`)))
      : (isFrozen
        ? 'Congelado en Cava (-18°C): fractura criogénica uniforme con reducción de finos.'
        : 'Ventana de degustación equilibrada.'),
    burr_and_fines: activeGrinderId === 'ode_gen2'
      ? 'Muelas planas 64mm: curva unimodal con finos mínimos. Claridad aromática sobresaliente y acidez brillante.'
      : (activeGrinderId === 'df54'
        ? 'Muelas planas 54mm: curva unimodal equilibrada apta para espresso y filtro. Alta claridad aromática y dulzor limpio.'
        : 'Muelas cónicas: distribución bimodal con pico de finos. Aporta cuerpo sedoso, dulzor denso y textura envolvente.'),
    extraction_strategy: isEspresso
      ? 'Pre-infusión y rampa de presión controlada para extracción homogénea.'
      : (isPulsar
        ? 'Inmersión inicial con válvula cerrada y percolación pura no-bypass.'
        : (isAeropressGo || isAeropress
          ? 'Inmersión homogénea con sello de émbolo y prensado suave.'
          : (isLightRoast && isWashed
            ? '4 vertidos continuos de alta extracción para máxima definición de terroir.'
            : '3 vertidos calculados para dulzor y balance clásico.'))),
    frozen_dosing: isFrozen
  };

  const rawRec = {
    method,
    brew_mode: brewMode,
    roast_level: batch.roast_level || 'Medio',
    ratio: ratioStr,
    water_total_g: totalWaterG,
    water_profile_id: waterProfileId,
    water_profile: computeWaterProfile(batch.roast_level, method, waterProfileId),
    grind: `${grindDesc} (${jmaxObj.display})`,
    grind_microns: `${finalMicrons} µm`,
    grind_adjustment_reason: reasonText,
    jmax_rot: jmaxObj.rot,
    jmax_num: jmaxObj.num,
    jmax_click: jmaxObj.click,
    grinders,
    active_grinder_dial: activeGrinderDial,
    physics_analysis: physicsAnalysis,
    days_since_roast: daysSinceRoast,
    is_frozen: isFrozen,
    temperature: baseTemp,
    brew_time: brewTime,
    pours,
    steps,
    notes: isPreground
      ? `Receta calibrada para ${method} con café ya molido: ajustamos agua, temperatura (${baseTemp}°C) y tiempo (${brewTime}) para lograr una taza equilibrada.`
      : `Receta calibrada por motor de extracción BeanTag: ${reasonText}`,
    _source: 'barista_fallback'
  };

  const recipe = normalizeRecipe(rawRec, method, dose, activeGrinderRaw, {
    exactWaterG: (hasExplicitWater || bypassWaterG > 0) ? totalWaterG : null,
    bypassWaterG: bypassWaterG || null,
    roastLevel: batch.roast_level,
    waterProfileId,
    brewMode
  });
  if (recipe && fromLastBrew) recipe._from_last_brew = true;
  return recipe;
}

// Nombre de cada molino tal como lo escribe la app delante del ajuste, y cómo leer su número
const DIAL_READERS = {
  timemore_c3: { name: /timemore\s*c3/i, write: micronsToTimemoreC3 },
  timemore: { name: /timemore(?:\s*c2)?/i, write: micronsToTimemore },
  jmax: { name: /(?:1zpresso\s*)?j-?max/i, write: (m) => micronsToJMax(m).display },
  k_ultra: { name: /(?:1zpresso\s*)?k-?ultra/i, write: micronsToKUltra },
  ode_gen2: { name: /(?:fellow\s*)?ode(?:\s*gen\s*2)?/i, write: micronsToOdeGen2 },
  df54: { name: /df\s*-?\s*54/i, write: micronsToDF54 },
  comandante: { name: /comandante(?:\s*c40)?(?:\s*mk\s*\d)?/i, write: micronsToComandante },
  femobook_a2: { name: /femobook(?:\s*a2)?/i, write: micronsToFemobook },
  kingrinder_k6: { name: /kingrinder(?:\s*k6)?/i, write: micronsToKingrinder },
  baratza: { name: /baratza(?:\s*encore)?(?:\s*\/?\s*esp(?=\s*:))?/i, write: micronsToBaratza }
};

function readDial(text, key) {
  const clean = String(text || '').replace(DIAL_READERS[key].name, ' ').replace(/\(.*$/, '');
  if (key === 'jmax') {
    const m = clean.match(/(\d+)\.(\d+)\.(\d+)/);
    return m ? jMaxToClicks(+m[1], +m[2], +m[3]) : null;
  }
  const m = clean.match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  if (key === 'ode_gen2') {
    const [whole, sub = '0'] = m[0].split('.');
    return +whole * 3 + +sub;
  }
  return parseFloat(m[0]);
}

/**
 * Micras de un ajuste guardado, o null si no se puede leer. El nombre escrito en el texto manda
 * sobre grinderId. Invierte los conversores probándolos, así ida y vuelta dan el mismo ajuste.
 */
function dialToMicrons(text, grinderId = '') {
  const str = String(text || '').trim();
  if (!str) return null;
  const key = Object.keys(DIAL_READERS).find(k => DIAL_READERS[k].name.test(str)) || resolveBackendGrinderKey(grinderId);
  const wanted = readDial(str, key);
  if (!Number.isFinite(wanted)) return null;
  // El Encore ESP tiene su propia escala para espresso
  const [from, to] = key === 'baratza' ? (/esp\s*ajuste/i.test(str) ? [180, 320] : [321, 1300]) : [180, 1300];
  let best = Infinity;
  let matches = [];
  for (let m = from; m <= to; m++) {
    const dial = readDial(DIAL_READERS[key].write(m), key);
    if (dial === null) continue;
    const gap = Math.abs(dial - wanted);
    if (gap < best) { best = gap; matches = []; }
    if (gap === best) matches.push(m);
  }
  return matches.length ? matches[Math.floor(matches.length / 2)] : null;
}

// Antes de guardar next_grind, la guía escribía en grind el ajuste ya corregido
function isOldGuideBrew(brew) {
  return !brew.next_grind && brew.grinder == null && /^Sabor .+, caudal .+, cuerpo /.test(String(brew.notes || ''));
}

function resolveMicronsFromTuningInput(data = {}) {
  const explicit = parseInt(String(data.grind_microns || '').replace(/[^\d]/g, ''), 10);
  if (Number.isFinite(explicit) && explicit >= 150 && explicit <= 1400) return explicit;

  const gStr = String(data.grind || '');
  const micronsInText = gStr.match(/(\d{3,4})\s*(?:µm|um|micr)/i);
  if (micronsInText) {
    const val = parseInt(micronsInText[1], 10);
    if (val >= 150 && val <= 1400) return val;
  }

  const gId = String(data.grinder || '').toLowerCase();
  const jmaxMatch = gStr.match(/(\d+)\.(\d+)\.(\d+)/);
  if (jmaxMatch && (gId.includes('jmax') || gStr.toLowerCase().includes('j-max') || !gId)) {
    return jMaxClicksToMicrons(jMaxToClicks(jmaxMatch[1], jmaxMatch[2], jmaxMatch[3]));
  }
  const kMatch = gStr.match(/k-ultra:?\s*(\d+\.\d+)/i) || ((gId.includes('k_ultra') || gId.includes('kultra')) && gStr.match(/(\d+(?:\.\d+)?)/));
  if (kMatch) {
    const val = parseFloat(kMatch[1]);
    if (val <= 4.2) return Math.round(180 + ((val - 2.5) / 1.7) * 140);
    if (val <= 6.2) return Math.round(320 + ((val - 4.2) / 2.0) * 300);
    if (val <= 8.2) return Math.round(620 + ((val - 6.2) / 2.0) * 160);
    return Math.min(1300, Math.round(780 + ((val - 8.2) / 3.0) * 370));
  }
  const comMatch = gStr.match(/Comandante(?:\s*C40)?(?:\s*MK\d)?:?\s*(\d+)/i) || (gId.includes('comandante') && gStr.match(/(\d+)\s*clic/i));
  if (comMatch) {
    const c = parseInt(comMatch[1], 10);
    if (c <= 13) return Math.max(180, Math.round(180 + ((c - 8) / 5) * 140));
    if (c <= 17) return Math.round(320 + ((c - 13) / 4) * 300);
    if (c <= 25) return Math.round(620 + ((c - 17) / 8) * 160);
    return Math.min(1300, Math.round(780 + ((c - 25) / 8) * 370));
  }
  const femoMatch = gStr.match(/Femobook(?:\s*A2)?:?\s*(\d+)/i) || (gId.includes('femobook') && gStr.match(/(\d+)\s*clic/i));
  if (femoMatch) {
    const c = parseInt(femoMatch[1], 10);
    if (c <= 14) return Math.max(180, Math.round(180 + ((c - 8) / 6) * 140));
    if (c <= 50) return Math.round(320 + ((c - 14) / 36) * 300);
    if (c <= 68) return Math.round(620 + ((c - 50) / 18) * 160);
    return Math.min(1300, Math.round(780 + ((c - 68) / 28) * 370));
  }
  const df54Match = gStr.match(/DF\s*-?\s*54:?\s*(?:Dial\s*)?(\d+(?:\.\d+)?)/i) || (gId.includes('df54') && gStr.match(/(\d+(?:\.\d+)?)/));
  if (df54Match) {
    const d = Math.round(parseFloat(df54Match[1]));
    if (d <= 20) return Math.max(180, Math.round(180 + ((d - 10) / 10) * 140));
    if (d <= 45) return Math.round(320 + ((d - 20) / 25) * 300);
    if (d <= 62) return Math.round(620 + ((d - 45) / 17) * 160);
    return Math.min(1300, Math.round(780 + ((d - 62) / 23) * 370));
  }
  const isTimemoreC3Id = gId.includes('timemore_c3') || gId.includes('timemore c3') || gId.includes('timemorec3') || /(?:^|[^a-z0-9])c3(?:$|[^a-z0-9])/.test(gId);
  const c3Match = gStr.match(/Timemore\s*C3:?\s*(\d+)/i) || (isTimemoreC3Id && gStr.match(/(\d+)/));
  if (c3Match) {
    const c = parseInt(c3Match[1], 10);
    if (c <= 9) return Math.max(180, Math.round(180 + ((c - 7) / 2) * 140));
    if (c <= 13) return Math.round(320 + ((c - 9) / 4) * 300);
    if (c <= 17) return Math.round(620 + ((c - 13) / 4) * 160);
    return Math.min(1300, Math.round(780 + ((c - 17) / 7) * 370));
  }
  const c2Match = gStr.match(/Timemore(?:\s*C2)?:?\s*(\d+)/i) || ((gId.includes('timemore') || gId.includes('c2')) && gStr.match(/(\d+)/));
  if (c2Match) {
    const c = parseInt(c2Match[1], 10);
    if (c <= 9) return Math.max(180, Math.round(180 + ((c - 7) / 2) * 140));
    if (c <= 14) return Math.round(320 + ((c - 9) / 5) * 300);
    if (c <= 19) return Math.round(620 + ((c - 14) / 5) * 160);
    return Math.min(1300, Math.round(780 + ((c - 19) / 7) * 370));
  }

  if (data.jmax_rot !== undefined || data.jmax_num !== undefined || data.jmax_click !== undefined) {
    return jMaxClicksToMicrons(jMaxToClicks(data.jmax_rot || 2, data.jmax_num || 4, data.jmax_click || 5));
  }
  return null;
}

/**
 * Deterministic Sensory Recalibration Engine (V4.0: multi-grinder, method-aware, 1-variable rule)
 * Adjusts recipe parameters scientifically based on user taste feedback.
 */
function computeOfflineTuning(data) {
  const method = data.method || 'V60 (Filtrado)';
  const mLower = method.toLowerCase();
  const isEsp = mLower.includes('espresso');
  const isPulsar = mLower.includes('pulsar');
  const isGo = IS_AEROPRESS_GO_RE.test(mLower);
  const isFrench = mLower.includes('prensa') || mLower.includes('french');
  const isAero = !isGo && mLower.includes('aero');
  const isChemex = mLower.includes('chemex');
  const isMoka = mLower.includes('moka') || mLower.includes('italiana');
  const isDrip = mLower.includes('goteo') || mLower.includes('drip') || mLower.includes('eléctrica') || mLower.includes('electrica');
  const isImmersion = isFrench || isAero || isGo || mLower.includes('switch') || mLower.includes('clever');
  const isPreground = String(data.grinder_mode || data.grinder || '').toLowerCase() === 'preground';

  const dose = parseFloat(data.dose_in_g) || (isEsp || isPulsar || isMoka || isDrip ? 18.0 : 15.0);
  const currentTemp = parseInt(data.temperature, 10) || (isEsp || isMoka ? 92 : 93);
  const extraction = (data.sensory_extraction || '').toLowerCase();
  const sensoryFlow = (data.sensory_flow || '').toLowerCase();
  const sensoryBody = (data.sensory_body || '').toLowerCase();
  const batchName = data.batch_name || 'Especialidad';

  const minSafeM = isEsp ? 200 : (isMoka ? 340 : (isFrench ? 900 : (isPulsar ? 740 : (isGo ? 480 : (isAero ? 500 : (isChemex ? 760 : 580))))));
  const maxSafeM = isEsp ? 350 : (isMoka ? 520 : (isFrench ? 1250 : (isPulsar ? 860 : (isGo ? 720 : (isAero ? 760 : (isChemex ? 1020 : 860))))));
  const defaultM = isEsp ? 260 : (isMoka ? 420 : (isFrench ? 1050 : (isPulsar ? 780 : (isGo ? 580 : (isAero ? 620 : (isChemex ? 880 : 720))))));
  const parsedM = resolveMicronsFromTuningInput(data);
  let targetMicrons = parsedM !== null ? Math.max(minSafeM, Math.min(maxSafeM, parsedM)) : defaultM;

  const micronStep = isEsp ? 18 : (isImmersion ? 75 : 50);
  let adjustedTemp = currentTemp;
  let reason = '';
  let pourAdjustment = '';

  const isUnderText = extraction.includes('sub') || extraction.includes('agrio') || extraction.includes('ácid') || extraction.includes('acid') || extraction.includes('sour');
  const isOverText = extraction.includes('sobre') || extraction.includes('amargo') || extraction.includes('seco') || extraction.includes('bitter');
  const isSlow = sensoryFlow.includes('slow') || sensoryFlow.includes('lent');
  const isFast = sensoryFlow.includes('fast') || sensoryFlow.includes('rápid') || sensoryFlow.includes('rapid');
  const isThin = sensoryBody.includes('thin') || sensoryBody.includes('aguad') || sensoryBody.includes('liger');
  const isAstringent = sensoryBody.includes('astring') || sensoryBody.includes('ásper') || sensoryBody.includes('asper');

  const isChanneling = extraction.includes('canaliz') || extraction.includes('channel') ||
    (isUnderText && isSlow) || (isOverText && isFast) || (isUnderText && isAstringent);

  if (isPreground) {
    if (isUnderText) {
      adjustedTemp = Math.min(97, currentTemp + 2);
      reason = `Como usas café ya molido, no cambies la molienda: usa agua más caliente (${adjustedTemp}°C) y dale 30s extra de tiempo para sacar más dulzor.`;
      pourAdjustment = 'Remueve suavemente al mojar el café para extraer parejo.';
    } else if (isOverText) {
      adjustedTemp = Math.max(88, currentTemp - 2);
      reason = `Como usas café ya molido, baja la temperatura (${adjustedTemp}°C — espera 1 min tras hervir) o acorta 30s la extracción para quitar el amargor.`;
      pourAdjustment = isMoka ? 'Retira la Moka del fuego apenas empiece a salir café.' : 'Evita agitar al final del vertido.';
    } else if (isThin) {
      reason = 'Para darle más cuerpo con tu café ya molido, sube media cucharada de café o reduce un poco el agua.';
      pourAdjustment = 'Usa ~10% menos agua en la próxima taza.';
    } else {
      reason = '¡Excelente taza! Mantén exactamente las mismas medidas la próxima vez.';
      pourAdjustment = 'Repite misma cucharada y tiempo.';
    }
  } else if (isChanneling) {
    reason = 'Señales mixtas de canalización detectadas. Mantenemos molienda y temperatura; enfócate en WDT uniforme y vertido laminar suave.';
    pourAdjustment = 'Realizar WDT cuidadoso en cama seca y verter a baja altura sin agitar bruscamente.';
  } else if (!isUnderText && !isOverText && isThin) {
    reason = 'Balance bueno pero baja concentración en taza. Mantenemos molienda y temperatura; cierra levemente el ratio en la próxima extracción.';
    pourAdjustment = 'Reducir agua total ~5-8% para ganar cuerpo manteniendo la dulzura.';
  } else if (isUnderText) {
    const nextMicrons = Math.max(minSafeM, targetMicrons - micronStep);
    if (nextMicrons !== targetMicrons) {
      targetMicrons = nextMicrons;
      reason = `Sub-extracción detectada. Cerramos solo la molienda (~-${micronStep} µm) manteniendo ${adjustedTemp}°C (regla de 1 variable) para elevar el dulzor.`;
    } else {
      adjustedTemp = Math.min(96, currentTemp + 1);
      reason = 'Sub-extracción con molienda en límite fino. Subimos temperatura +1°C para aumentar solubilidad.';
    }
    pourAdjustment = 'Asegurar bloom homogéneo de 40-45s para saturar todo el lecho.';
  } else if (isOverText) {
    const nextMicrons = Math.min(maxSafeM, targetMicrons + micronStep);
    if (nextMicrons !== targetMicrons) {
      targetMicrons = nextMicrons;
      reason = `Sobre-extracción detectada. Abrimos solo la molienda (~+${micronStep} µm) manteniendo ${adjustedTemp}°C (regla de 1 variable) para limpiar el amargor.`;
    } else {
      adjustedTemp = Math.max(88, currentTemp - 1);
      reason = 'Sobre-extracción con molienda en límite grueso. Reducimos temperatura -1°C para suavizar taninos.';
    }
    pourAdjustment = 'Agitación más suave en vertidos para minimizar canalizaciones secundarias.';
  } else {
    reason = 'Receta bien encaminada. Micro-calibración confirmada sin alterar molienda ni temperatura.';
    pourAdjustment = 'Mantener vertidos controlados en espiral continua.';
  }

  const ratioMultiplier = isEsp ? 2.2 : (isMoka ? 9.0 : (isPulsar ? 16.67 : (isGo ? 14.3 : (isChemex ? 16.0 : (isFrench ? 15.0 : 15.5)))));
  const reqWater = parseFloat(data.water_total_g);
  const totalWater = (Number.isFinite(reqWater) && reqWater > 0)
    ? Math.round(reqWater)
    : Math.round(dose * ratioMultiplier);
  const activeGrinderRaw = (data.grinder || 'jmax').toLowerCase();

  const normalized = normalizeRecipe({
    method,
    roast_level: data.roast_level || 'Medio',
    dose_in_g: dose,
    ratio: `1:${ratioMultiplier}`,
    water_total_g: totalWater,
    grind_microns: targetMicrons,
    temperature: adjustedTemp,
    correction_reason: reason,
    notes: `Recalibración completada: ${reason} (${pourAdjustment})`,
    _source: 'barista_fallback'
  }, method, dose, activeGrinderRaw, {
    exactWaterG: (Number.isFinite(reqWater) && reqWater > 0) ? totalWater : null,
    bypassWaterG: parseFloat(data.bypass_water_g) || null,
    roastLevel: data.roast_level,
    waterProfileId: data.water_profile_id
  });

  return {
    ...normalized,
    correction_reason: reason,
    steps: [
      `Ajustar molino ${normalized.active_grinder_dial.grinder_name} a ${normalized.active_grinder_dial.dial} (~${targetMicrons} µm).`,
      `Fijar temperatura de agua a ${normalized.temperature}°C. ${pourAdjustment}`,
      `Seguir cronograma de vertidos corregido para ${batchName}.`
    ],
    notes: `Recalibración completada: ${reason}`,
    _source: 'barista_fallback'
  };
}

/**
 * Deterministic Offline Sommelier Engine
 * Recommends optimal coffee batch from user inventory based on time of day,
 * roast rest kinetics, bean process, stock availability, and terroir profile.
 */
function computeOfflineSommelier(batches = [], timeOfDay = 'mañana') {
  if (!batches || !Array.isArray(batches) || batches.length === 0) {
    return null;
  }

  // Strictly filter batches with positive stock (remaining_doses > 0 or remaining_weight_g > 0 for bags)
  const availableBatches = batches.filter(b => {
    if (!b) return false;
    if (b.storage_type === 'bag') {
      const w = parseFloat(b.remaining_weight_g);
      if (Number.isFinite(w) && w > 0) return true;
    }
    const doses = parseFloat(b.remaining_doses);
    return Number.isFinite(doses) && doses > 0;
  });

  if (availableBatches.length === 0) {
    return null;
  }

  const tod = String(timeOfDay || 'mañana').toLowerCase().trim();
  const isMorning = tod.includes('mañana') || tod.includes('morning') || tod.includes('dia') || tod.includes('despertar');
  const isNight = tod.includes('noche') || tod.includes('evening') || tod.includes('night') || tod.includes('cena');
  const isAfternoon = !isMorning && !isNight;

  const scored = availableBatches.map(b => {
    const daysSinceRoast = calculateDaysSinceRoast(b.roast_date, b.freeze_date);
    const isFrozen = isFrozenBatch(b);
    const degasWindow = getDegassingWindow(b.roast_level);
    const name = String(b.name || '').toLowerCase();
    const roasterNotes = String(b.roaster_notes || b.notes || '').toLowerCase();
    const process = String(b.process || '').toLowerCase();
    const roast = String(b.roast_level || '').toLowerCase();
    const variety = String(b.variety || '').toLowerCase();

    let score = 0;

    // Time-of-day preferences
    if (isMorning) {
      // Mañana: prefiere lavados, balance, tueste medio
      if (process.includes('lavad') || process.includes('wash')) score += 10;
      if (roast.includes('medio') || roast.includes('medium')) score += 8;
      if (roasterNotes.includes('balance') || roasterNotes.includes('caramel') || roasterNotes.includes('chocolate') || roasterNotes.includes('dulce') || roasterNotes.includes('nuez')) score += 5;
      if (process.includes('anaerob')) score -= 3;
      if (roast.includes('oscuro')) score -= 2;
    } else if (isAfternoon) {
      // Tarde: prefiere alta acidez, tueste claro, florales, anaeróbicos frutales
      if (roast.includes('claro') || roast.includes('light')) score += 8;
      if (roasterNotes.includes('acidez') || roasterNotes.includes('floral') || roasterNotes.includes('jazm') || roasterNotes.includes('cítric') || roasterNotes.includes('citric') || variety.includes('geisha') || variety.includes('gesha')) score += 8;
      if (process.includes('anaerob') || process.includes('macer') || process.includes('natural') || process.includes('honey') || roasterNotes.includes('frut')) score += 10;
    } else if (isNight) {
      // Noche: cafés suaves o tuestes ligeros/descafeinados
      if (name.includes('decaf') || name.includes('descafein') || variety.includes('decaf') || roasterNotes.includes('descafein') || process.includes('descafein')) {
        score += 25;
      }
      if (roasterNotes.includes('suave') || roasterNotes.includes('delicado') || roasterNotes.includes('miel') || roasterNotes.includes('té') || roasterNotes.includes('te') || roast.includes('claro') || roast.includes('ligero')) {
        score += 8;
      }
      if (roast.includes('oscuro') || roast.includes('dark')) score -= 10;
    }

    // Freshness & rest peak window bonus (roast-aware & freeze-paused)
    if (daysSinceRoast !== null) {
      if (daysSinceRoast >= degasWindow.readyFrom && daysSinceRoast <= degasWindow.peakUntil) {
        score += 4; // Peak flavor window for roast level
      } else if (daysSinceRoast < degasWindow.readyFrom) {
        score -= 1; // Still degassing
      } else if (daysSinceRoast > 45) {
        score -= 2;
      }
    }

    // Cryo-storage cellar bonus
    if (isFrozen) {
      score += 2;
    }

    // SCA score bonus
    if (b.sca_score) {
      const sca = parseFloat(b.sca_score);
      if (Number.isFinite(sca) && sca >= 85) {
        score += (sca - 85);
      }
    }

    return { batch: b, score, daysSinceRoast, isFrozen };
  });

  // Sort descending by score, tie-break deterministically by remaining_doses and id
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const dosesA = parseFloat(a.batch.remaining_doses) || 0;
    const dosesB = parseFloat(b.batch.remaining_doses) || 0;
    if (dosesB !== dosesA) return dosesB - dosesA;
    return String(a.batch.id).localeCompare(String(b.batch.id));
  });

  const winner = scored[0];
  const b = winner.batch;
  const days = winner.daysSinceRoast;

  // Badge formulation
  const winnerDegasWindow = getDegassingWindow(b.roast_level);
  let badge = 'Selección Barista';
  if (winner.isFrozen && days !== null && days >= winnerDegasWindow.readyFrom && days <= winnerDegasWindow.peakUntil) {
    badge = `Cava -18°C · Pico Día ${days}`;
  } else if (days !== null && days >= winnerDegasWindow.readyFrom && days <= winnerDegasWindow.peakUntil) {
    badge = `En Pico de Sabor / Día ${days}`;
  } else if (winner.isFrozen) {
    badge = 'Cava Criogénica -18°C';
  } else if (isMorning) {
    badge = 'Despertar Balanceado';
  } else if (isAfternoon) {
    badge = 'Explosión Aromática';
  } else if (isNight) {
    badge = 'Taza Serena Nocturna';
  }

  // Headline formulation
  let headline = 'Taza recomendada para tu momento';
  if (isMorning) {
    headline = 'Cuerpo balanceado y dulzor para iniciar el día';
  } else if (isAfternoon) {
    headline = 'Perfil vibrante con acidez brillante y notas exóticas';
  } else if (isNight) {
    headline = 'Extracción suave y reconfortante para la noche';
  }

  // Reason formulation
  let reason = '';
  if (isMorning) {
    reason = `${b.name} ofrece un proceso ${b.process || 'lavado'} equilibrado con tueste ${b.roast_level || 'medio'}, ideal para un inicio de jornada limpio, reconfortante y de dulzor persistente.`;
  } else if (isAfternoon) {
    reason = `${b.name} despliega acidez vivaz y perfil aromático ${b.process || 'frutal/floral'}, perfecto para revitalizar la tarde con alta definición de matices.`;
  } else if (isNight) {
    reason = `${b.name} brinda una extracción sedosa, balanceada y ligera, ideal para disfrutar una taza de alta calidad sin alterar tu descanso nocturno.`;
  }

  // Suggested method
  let suggestedMethod = b.method || 'V60 (Filtrado)';
  if (!b.method) {
    if (isMorning) {
      suggestedMethod = 'V60 (Filtrado)';
    } else if (isAfternoon) {
      const proc = String(b.process || '').toLowerCase();
      suggestedMethod = proc.includes('anaerob') ? 'NextLevel Pulsar Mini' : 'V60 (Filtrado)';
    } else if (isNight) {
      suggestedMethod = 'AeroPress';
    }
  }

  const flavorHighlight = b.roaster_notes || (String(b.process || '').toLowerCase().includes('lavad') ? 'Caramelo, chocolate con leche y acidez dulce' : 'Frutas rojas maduras y flores blancas');

  return {
    recommended_batch_id: b.id,
    recommended_batch_name: b.name,
    badge,
    headline,
    reason,
    suggested_method: suggestedMethod,
    flavor_highlight: flavorHighlight,
    flavor_focus: flavorHighlight,
    _source: 'barista_fallback'
  };
}

/**
 * Barista IA V2 System Prompt — Hybrid Physics + Culinary Strategy
 * Grinder click tables are computed deterministically in normalizeRecipe() from grind_microns.
 * The LLM focuses 100% on extraction science, pour structure, agitation, flow rate, and sensory notes.
 */
const BARISTA_SYSTEM_PROMPT = `Eres Head Barista especialista en extracción de BeanTag (Rao, Gagné, Hedrick, Hoffmann).

REGLAS:
1. Responde 100% en español técnico natural de café de especialidad.
2. NO calcules ni menciones clics, rotaciones ni nombres de molinos: solo fija "grind_microns" dentro del rango indicado.
3. COHERENCIA: La suma de "water_g" en "pours" debe igualar exactamente el agua caliente indicada (en Flash Brew / Bypass respeta el agua de cámara indicada). "duration_sec" son segundos reales de cada fase.
4. DESCRIPCIONES: 12-22 palabras útiles por paso (altura de vertido, patrón, caudal g/s, swirl/agitación y señal visual del lecho). Respeta el perfil de agua e historial previo si existen.

Devuelve EXCLUSIVAMENTE un objeto JSON válido con estas claves:
{
  "grind_microns": number,
  "temperature": number,
  "water_total_g": number,
  "dose_in_g": number (opcional, solo si se pide optimizar dosis mínima),
  "notes": string (2 frases concisas conectando grano, tueste, agua e historial con esta receta),
  "pours": [
    {
      "phase_type": "bloom" | "pour" | "agitation" | "steep" | "drawdown" | "press" | "preinfusion" | "extraction",
      "label": string,
      "water_g": number,
      "duration_sec": number,
      "valve": "closed" | "half" | "open" | "none",
      "description": string
    }
  ]
}`;

function getMethodBlueprint(targetMethod, cupStyle, dose, anchorWater, bypassWaterG) {
  const m = String(targetMethod || '').toLowerCase();
  if (m.includes('espresso')) {
    return `PROTOCOLO ESPRESSO (2 fases):
- Paso 1 (preinfusion, 5-8s): saturación suave a 2-3 bar (~20% del yield).
- Paso 2 (extraction, hasta 26-34s total): rampa a 9 bar (o perfil descendente en tueste claro) hasta ${anchorWater}g. valve: "none".`;
  }
  if (m.includes('pulsar')) {
    const pulsarChamber = Math.min(anchorWater, 400);
    const pulsarBypass = Math.max(0, Number(bypassWaterG) || Math.max(0, anchorWater - 400));
    const pulsarInChamber = pulsarBypass > 0 ? Math.max(0, anchorWater - pulsarBypass) : pulsarChamber;
    return `PROTOCOLO NEXTLEVEL PULSAR MINI (cámara máx 400 ml, filtro plano 45mm, rango estricto 740-850 µm):
- Paso 1 (bloom, valve: "closed", 00:00-00:45 o 00:55 si <7d): vierte ~3x la dosis (${Math.round((dose * 3) / 5) * 5}g) a través del dispersor con válvula cerrada y swirl suave.
- Paso 2 (pour, valve: "half", ~45-55s): abre válvula al 50% (flujo ~2-2.5 ml/s) y vierte ~45-50% del agua restante manteniendo 1-2 cm sobre el dispersor.
- Paso 3 (pour, valve: "half" o "open", ~45-55s): completa hasta ${pulsarInChamber}g en cámara manteniendo la columna de agua constante sin agitar bruscamente.
- Paso 4 (drawdown, valve: "open", water_g: 0, ~40-55s): abre válvula al 100% para drenado libre por gravedad hasta cama plana (tiempo total ~3:05-3:35 min).${pulsarBypass > 0 ? `\n- Paso 5 (pour, valve: "none", ~15s): bypass en taza/servidor añadiendo +${pulsarBypass}g de agua caliente hasta ${anchorWater}g totales sin desbordar los 400 ml de cámara.` : ''}`;
  }
  if (m.includes('aeropress') || IS_AEROPRESS_GO_RE.test(m)) {
    return `PROTOCOLO ${IS_AEROPRESS_GO_RE.test(m) ? 'AEROPRESS GO (cámara compacta máx 210g)' : 'AEROPRESS (cámara máx 250g)'} (4 fases):
- Paso 1 (pour, 00:00-00:15): verter todo el agua de cámara${bypassWaterG ? ` (${anchorWater - bypassWaterG}g en cámara)` : ` (${anchorWater}g)`}.
- Paso 2 (agitation, water_g: 0, 00:15-00:25): 4-5 remociones suaves en cruz con paleta.
- Paso 3 (steep, water_g: 0, 00:25-01:20): colocar émbolo para sello de vacío y reposar.
- Paso 4 (press, water_g: 0, 01:20-01:50): prensar suave durante 30s deteniendo al primer siseo.${bypassWaterG ? ` Añade un paso 5 (pour) de bypass con +${bypassWaterG}g de agua caliente en la taza.` : ''}`;
  }
  if (m.includes('prensa') || m.includes('french')) {
    return `PROTOCOLO PRENSA FRANCESA (4 fases estilo Hoffmann):
- Paso 1 (pour, 00:00-00:30): verter los ${anchorWater}g mojando toda la molienda gruesa.
- Paso 2 (steep, water_g: 0, 00:30-04:00): inmersión en reposo sin bajar émbolo.
- Paso 3 (agitation, water_g: 0, 04:00-05:00): romper costra con 2 cucharas, desespumar y dejar decantar finos.
- Paso 4 (press, water_g: 0, 05:00-05:45): bajar émbolo apenas hasta la superficie y servir despacio.`;
  }
  if (m.includes('chemex')) {
    return `PROTOCOLO CHEMEX (4 fases obligatorias):
- Paso 1 (bloom, 00:00-00:45): ~3x dosis para saturar filtro grueso.
- Paso 2 (pour, 00:45-01:45): 1º vertido espiral continuo ~55% del resto.
- Paso 3 (pour, 01:45-02:45): 2º vertido central completando ${anchorWater}g totales.
- Paso 4 (drawdown, water_g: 0, 02:45-03:55): drenado completo sin agitar hasta cama plana.`;
  }
  if (m.includes('switch')) {
    return `PROTOCOLO HARIO SWITCH HÍBRIDO (4 fases con válvula):
- Paso 1 (bloom, valve: "open", 00:00-00:45): saturar ~3x dosis con válvula abierta.
- Paso 2 (pour, valve: "open", 00:45-01:30): verter ~50% restante con válvula abierta.
- Paso 3 (steep, valve: "closed", 01:30-02:30): cerrar válvula, completar hasta ${anchorWater}g y dejar infusionar.
- Paso 4 (drawdown, valve: "open", water_g: 0, 02:30-03:05): abrir válvula para drenado completo.`;
  }
  if (m.includes('kalita')) {
    return `PROTOCOLO KALITA WAVE FONDO PLANO (4-5 fases):
- Paso 1 (bloom, 00:00-00:40): ~3x dosis para saturar parejo el fondo plano.
- Pasos 2-4 (pour): 3 pulsos centrados de caudal suave hasta ${anchorWater}g sin mojar las ondas.
- Paso 5 (drawdown, water_g: 0): drenado nivelado.`;
  }
  if (m.includes('origami')) {
    return `PROTOCOLO ORIGAMI 20 CANALES (4 fases rápidas):
- Paso 1 (bloom, 00:00-00:35): ~3x dosis.
- Pasos 2-3 (pour): 2 vertidos laminares centrados completando ${anchorWater}g totales.
- Paso 4 (drawdown, water_g: 0, ~35s): drenado limpio.`;
  }
  // V60 / Filtrado cónico
  if (cupStyle === 'clarity') {
    return `PROTOCOLO V60 CLARIDAD / FLORAL (4 fases, baja agitación estilo Lance Hedrick):
- Paso 1 (bloom, 00:00-00:45): ~3x dosis (${Math.round((dose * 3) / 5) * 5}g) con vertido suave y swirl ligero.
- Paso 2 (pour, 00:45-01:25): 1º vertido espiral laminar a baja altura (~55% del resto, 4-5 g/s, sin tocar papel).
- Paso 3 (pour, 01:25-02:00): 2º vertido central suave completando ${anchorWater}g sin swirl brusco.
- Paso 4 (drawdown, water_g: 0, 02:00-02:40): drenado limpio por gravedad hasta cama plana (total ~2:30-2:50 min).`;
  }
  if (cupStyle === 'body') {
    return `PROTOCOLO V60 CUERPO / DULZOR (5 fases, pulsos estructurados tipo 4:6):
- Paso 1 (bloom, 00:00-00:40): ~3x dosis (${Math.round((dose * 3) / 5) * 5}g) para abrir dulzor.
- Paso 2 (pour, 00:40-01:15): 1º pulso espiral (~35% del resto, caudal 5 g/s).
- Paso 3 (pour, 01:15-01:50): 2º pulso concéntrico (~35% del resto) dejando bajar ligeramente el nivel antes de verter.
- Paso 4 (pour, 01:50-02:20): 3º pulso final completando ${anchorWater}g con swirl suave para nivelar.
- Paso 5 (drawdown, water_g: 0, 02:20-02:55): drenado completo hasta cama plana (total ~2:45-3:05 min).`;
  }
  return `PROTOCOLO V60 BALANCEADO (4 fases obligatorias):
- Paso 1 (bloom, 00:00-00:40): ~3x dosis (${Math.round((dose * 3) / 5) * 5}g) en espiral suave + swirl ligero para saturación total.
- Paso 2 (pour, 00:40-01:25): 1º vertido concéntrico a baja altura (~55% del resto, 4-5 g/s, evitando paredes de papel).
- Paso 3 (pour, 01:25-02:05): 2º vertido al centro completando ${anchorWater}g totales + micro-swirl nivelador.
- Paso 4 (drawdown, water_g: 0, 02:05-02:45): drenado final por gravedad sin agitar hasta cama plana (total ~2:35-2:55 min).`;
}

/**
 * Generates Barista IA V2 structured prompt ({ system, user }) grounded by deterministic extraction physics.
 */
function generateAiRecipePrompt(batch, precomputedAnchor = null) {
  const origin = batch.origin || 'Origen Especialidad';
  const variety = batch.variety || 'Variedad Arábica';
  const process = batch.process || 'Lavado';
  const altitude = batch.altitude || '1500m';
  const roast_level = batch.roast_level || 'Medio';
  const roast_date = batch.roast_date || null;
  const freeze_date = batch.freeze_date || null;
  const sca_score = batch.sca_score || null;
  const roaster_notes = batch.roaster_notes || '';
  const targetMethod = batch.method || 'V60 (Filtrado)';
  const cupStyle = ['clarity', 'balanced', 'body'].includes(String(batch.cup_style || '').toLowerCase())
    ? String(batch.cup_style).toLowerCase()
    : 'balanced';
  const cupStyleLabel = cupStyle === 'clarity'
    ? 'Claridad floral/cítrica (baja astringencia)'
    : cupStyle === 'body'
      ? 'Cuerpo sedoso y dulzor intenso'
      : 'Balance óptimo (dulzor, acidez y claridad)';
  const waterProfileId = normalizeWaterProfileId(batch.water_profile_id || batch.water_profile);
  const waterProfileCfg = WATER_PROFILES[waterProfileId];
  const isIced = batch.brew_mode === 'iced' && !String(targetMethod || '').toLowerCase().includes('espresso');

  const anchor = precomputedAnchor || computeOfflineRecipe({ ...batch, cup_style: cupStyle, water_profile_id: waterProfileId, brew_mode: isIced ? 'iced' : 'hot' });
  const anchorMicrons = parseInt(String(anchor.grind_microns || '720').replace(/[^\d]/g, ''), 10) || 720;
  const minM = Math.max(200, anchorMicrons - 45);
  const maxM = Math.min(1250, anchorMicrons + 45);
  const dose = anchor.dose_in_g || parseFloat(batch.dose_in_g) || 15;
  const anchorWater = batch.optimize_min_dose && batch.target_water_g
    ? Math.round(parseFloat(batch.target_water_g))
    : (anchor.water_total_g || Math.round(dose * 16));
  const hotTargetForPrompt = isIced ? Math.max(40, anchorWater - Math.round(anchorWater * 0.38)) : anchorWater;
  const iceTargetForPrompt = isIced ? Math.round(anchorWater * 0.38) : 0;
  const activeBurrType = anchor.active_grinder_dial?.burr_type || 'Muelas cónicas';
  const daysSinceRoast = calculateDaysSinceRoast(roast_date, freeze_date);
  const isFrozen = isFrozenBatch(batch);
  const degasWindow = getDegassingWindow(roast_level);

  const recentBrews = Array.isArray(batch.recent_brews) ? batch.recent_brews : [];
  const hasBatchHistory = recentBrews.some(r => !r?.isUserPalateFallback);
  const historyBlock = recentBrews.length > 0
    ? `\n${hasBatchHistory ? 'HISTORIAL EN ESTE LOTE (ajusta si hubo defecto)' : 'REFERENCIA PALADAR USUARIO'}:\n${recentBrews.map((r, i) =>
        `${i + 1}. ${r.method || targetMethod} | ${r.next_grind ? `usó ${r.grind || '—'}, siguiente ${r.next_grind}` : (r.grind || '—')} | ${r.temperature || '—'} | ${r.brew_time || '—'} | ${r.sensory_extraction || '—'}${r.notes ? ` | ${r.notes}` : ''}`
      ).join('\n')}\n`
    : '';

  const methodBlueprint = getMethodBlueprint(targetMethod, cupStyle, dose, hotTargetForPrompt, batch.bypass_water_g);

  const [leanRatio, strongRatio] = /espresso/i.test(targetMethod) ? [2.4, 1.9] : (/moka/i.test(targetMethod) ? [10, 8] : [17.5, 15.5]);

  const user = `CAFÉ: ${batch.batch_name || 'Especialidad'} | ${origin} | ${variety} (${process}, ${altitude}) | Tueste ${roast_level} | Reposo: ${daysSinceRoast !== null ? `${daysSinceRoast}d${isFrozen ? ' congelado' : ''} (óptimo ${degasWindow.readyFrom}-${degasWindow.peakUntil}d)` : 'óptimo'}${sca_score ? ` | SCA ${sca_score}` : ''} | Notas: ${roaster_notes || 'Clásico'}
EQUIPO: ${targetMethod}${isIced ? ` [FLASH BREW: ${iceTargetForPrompt}g hielo + ${hotTargetForPrompt}g caliente = ${anchorWater}g]` : ''} | Dosis: ${batch.optimize_min_dose && batch.target_water_g ? `optimizar entre ${Math.max(5, Math.round((anchorWater / leanRatio) * 2) / 2)}-${Math.round((anchorWater / strongRatio) * 2) / 2}g` : `${dose}g`} | Muelas: ${activeBurrType} | Agua: ${waterProfileCfg.label} (${waterProfileCfg.desc}) | Objetivo: ${cupStyleLabel}
ANCLA FÍSICA: Molienda ${anchorMicrons} µm (${anchor._from_last_brew ? 'FIJA: sale de la última taza del usuario, no la cambies' : `${minM}-${maxM} µm`}) | Agua ${anchorWater}g (${anchor.ratio})${isIced ? ` [pours = ${hotTargetForPrompt}g calientes]` : ''} | Temp ${anchor.temperature}°C (${anchor._from_last_brew ? 'fija' : '±2°C'}) | Tiempo ref ${anchor.brew_time}
${historyBlock}${methodBlueprint}`;

  return { system: BARISTA_SYSTEM_PROMPT, user };
}

/**
 * Executes a Gemini prompt or multimodal request with retry on 503/429 and automatic cascading fallback across active models.
 */
async function callGeminiWithRetry(contentsOrPrompt, apiKey, initialModel, enableThinking = false, customTimeoutMs = null, opts = {}) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new Error('No se ha configurado una clave API de Gemini válida.');
  }

  const cleanKey = apiKey.trim();
  const hasExplicitModel = typeof initialModel === 'string' && initialModel.trim() !== '';
  const modelToTry = hasExplicitModel ? sanitizeModel(initialModel) : null;
  const deadlineMs = opts && Number.isFinite(Number(opts.deadlineMs)) ? Number(opts.deadlineMs) : null;

  const models = [...new Set([modelToTry || DEFAULT_GEMINI_MODEL, DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL])];

  // Normalize contents structure (support string, { system, user }, or multimodal array)
  let systemInstruction = null;
  let contents;
  if (typeof contentsOrPrompt === 'string') {
    contents = [{ parts: [{ text: contentsOrPrompt }] }];
  } else if (contentsOrPrompt && typeof contentsOrPrompt === 'object' && !Array.isArray(contentsOrPrompt) && typeof contentsOrPrompt.user === 'string') {
    if (contentsOrPrompt.system) {
      systemInstruction = { parts: [{ text: contentsOrPrompt.system }] };
    }
    contents = [{ parts: [{ text: contentsOrPrompt.user }] }];
  } else if (Array.isArray(contentsOrPrompt)) {
    if (contentsOrPrompt.length > 0 && contentsOrPrompt[0]?.parts) {
      contents = contentsOrPrompt;
    } else {
      contents = [{ parts: contentsOrPrompt }];
    }
  } else if (contentsOrPrompt && contentsOrPrompt.parts) {
    contents = [contentsOrPrompt];
  } else {
    contents = [{ parts: [{ text: String(contentsOrPrompt || '') }] }];
  }

  const isMultimodal = contents.some(c => Array.isArray(c?.parts) && c.parts.some(p => p.inlineData || p.fileData));
  const defaultTimeout = isMultimodal ? 15000 : 6500;
  const baseTimeoutMs = customTimeoutMs || (process.env.GEMINI_TIMEOUT_MS ? parseInt(process.env.GEMINI_TIMEOUT_MS, 10) : defaultTimeout);

  let lastError = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const currentModel = models[mIdx];
    const hasNextModel = mIdx < models.length - 1;
    if (deadlineMs && Date.now() >= deadlineMs - 400) break;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${cleanKey}`;
    const generationConfig = {
      responseMimeType: 'application/json',
      // Lo que el modelo piensa también gasta de este límite: sin margen, el JSON llega cortado
      maxOutputTokens: ((opts && opts.maxOutputTokens) || (opts?.responseSchema ? 950 : 1400)) + 1500
    };

    if (opts && opts.responseSchema && !isMultimodal) {
      generationConfig.responseSchema = opts.responseSchema;
    }

    // gemini-3.8-flash no admite 'minimal'; Gemini 3 usa niveles, no thinkingBudget
    const quickLevel = currentModel === FALLBACK_GEMINI_MODEL ? 'minimal' : 'low';
    generationConfig.thinkingConfig = { thinkingLevel: enableThinking ? 'medium' : quickLevel };

    const payload = JSON.stringify({
      ...(systemInstruction ? { systemInstruction } : {}),
      contents,
      generationConfig
    });

    const maxAttempts = hasNextModel ? 1 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const remainingMs = deadlineMs ? Math.max(1500, deadlineMs - Date.now()) : baseTimeoutMs;
      const attemptTimeoutMs = Math.min(baseTimeoutMs, remainingMs);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, attemptTimeoutMs);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const candidate = data.candidates?.[0];
          const candidateParts = candidate?.content?.parts || [];
          const textPart = candidateParts.find(p => p.text && !p.thought);
          const rawText = typeof textPart?.text === 'string' ? textPart.text.trim() : '';
          if (!rawText) {
            throw new Error(`Respuesta vacía o truncada de Gemini (${currentModel})`);
          }
          let parsed;
          try {
            parsed = safeParseJsonObject(rawText);
          } catch (parseErr) {
            const reason = candidate?.finishReason ? ` [${candidate.finishReason}]` : '';
            throw new Error(`JSON inválido/truncado de Gemini (${currentModel}${reason}): ${parseErr.message}`);
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length === 0) {
            throw new Error(`Respuesta JSON vacía de Gemini (${currentModel})`);
          }
          parsed._source = 'gemini';
          parsed._model = currentModel;
          return parsed;
        }

        const errData = await response.json().catch(() => ({}));
        const errMsg = errData.error?.message || `HTTP ${response.status} (${currentModel})`;
        console.warn(`[Gemini Attempt] Model ${currentModel} (attempt ${attempt}) returned ${response.status}: ${errMsg}`);

        const isKeyInvalid = response.status === 401 || response.status === 403 ||
          (response.status === 400 && (errMsg.toLowerCase().includes('api key') || errMsg.toLowerCase().includes('api_key')));

        if (isKeyInvalid) {
          const err = new Error(`Error de autenticación con Google AI (${response.status}): ${errMsg}`);
          err.status = response.status;
          throw err;
        }

        // Only abort cascade immediately if limit: 0 global quota or no fallback model remains
        const lowerMsg = errMsg.toLowerCase();
        const isZeroLimitQuota = response.status === 429 && lowerMsg.includes('limit: 0');
        const isExhaustedLast = response.status === 429 && !hasNextModel && lowerMsg.includes('quota');
        if (isZeroLimitQuota || isExhaustedLast) {
          console.warn(`[Gemini Quota] Quota exhausted (${errMsg}). Aborting cascade.`);
          const quotaErr = new Error(`Cuota de Google AI agotada (429): ${errMsg}`);
          quotaErr.status = 429;
          quotaErr.isQuota = true;
          throw quotaErr;
        }

        if (response.status === 404 || response.status === 429) {
          lastError = new Error(errMsg);
          break;
        }

        if (response.status === 503 && attempt === 1 && !hasNextModel) {
          if (!deadlineMs || deadlineMs - Date.now() > 1600) {
            await new Promise(r => setTimeout(r, 400));
            continue;
          }
        }

        lastError = new Error(errMsg);
        break;
      } catch (networkErr) {
        clearTimeout(timeoutId);
        if (networkErr.name === 'AbortError' || controller.signal.aborted) {
          console.warn(`[Gemini Timeout] Request for ${currentModel} timed out after ${attemptTimeoutMs}ms.`);
          lastError = new Error(`Timeout de ${attemptTimeoutMs}ms excedido para ${currentModel}`);
          break;
        }
        if (networkErr.status === 400 || networkErr.status === 401 || networkErr.status === 403 || (networkErr.status === 429 && networkErr.isQuota)) {
          throw networkErr;
        }
        lastError = networkErr;
        if (attempt === 1 && !hasNextModel && (!deadlineMs || deadlineMs - Date.now() > 1600)) {
          await new Promise(r => setTimeout(r, 400));
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error('No fue posible contactar los servicios de Google AI');
}

/**
 * Executes a Groq chat completion request with low-latency reasoning config, system/user separation,
 * retry on 503/429, and realistic timeouts (20s text, 25s vision).
 */
async function callGroqWithRetry(
  promptOrMessages,
  apiKey,
  model = null,
  isVision = false,
  timeoutMs = null,
  imageBase64OrUrl = null,
  extraOpts = null
) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new Error('No se ha configurado una clave API de Groq válida.');
  }

  let effectiveModel = model;
  let effectiveIsVision = isVision;
  let effectiveTimeoutMs = timeoutMs;
  let effectiveImage = imageBase64OrUrl;
  let opts = extraOpts && typeof extraOpts === 'object' ? extraOpts : {};

  if (imageBase64OrUrl && typeof imageBase64OrUrl === 'object' && !Array.isArray(imageBase64OrUrl)) {
    opts = { ...imageBase64OrUrl, ...opts };
    effectiveImage = imageBase64OrUrl.imageBase64OrUrl || imageBase64OrUrl.image_url || imageBase64OrUrl.image || null;
  }

  if (typeof model === 'object' && model !== null) {
    effectiveModel = model.model || null;
    effectiveIsVision = model.isVision ?? isVision;
    effectiveTimeoutMs = model.timeoutMs ?? timeoutMs;
    effectiveImage = model.imageBase64OrUrl || model.image_url || model.image || effectiveImage;
    opts = { ...model, ...opts };
  }

  let systemText = '';
  let promptText = '';
  if (typeof promptOrMessages === 'string') {
    promptText = promptOrMessages;
  } else if (typeof promptOrMessages === 'object' && promptOrMessages !== null && !Array.isArray(promptOrMessages)) {
    if (typeof promptOrMessages.system === 'string') systemText = promptOrMessages.system;
    promptText = promptOrMessages.user || promptOrMessages.prompt || JSON.stringify(promptOrMessages);
    if (promptOrMessages.imageBase64OrUrl || promptOrMessages.image_url || promptOrMessages.image) {
      effectiveImage = effectiveImage || promptOrMessages.imageBase64OrUrl || promptOrMessages.image_url || promptOrMessages.image;
      effectiveIsVision = true;
    }
    if (promptOrMessages.isVision !== undefined) {
      effectiveIsVision = promptOrMessages.isVision;
    }
  }

  function normalizeGroqModel(m, isVis = false) {
    if (isVis) {
      if (!m || typeof m !== 'string' || m.toLowerCase().includes('llama') || m.toLowerCase().includes('11b')) {
        return 'qwen/qwen3.8-27b';
      }
      return m;
    }
    // Groq retiró llama-3.3-70b-versatile el 2026-08-16
    if (!m || typeof m !== 'string' || m.trim() === '' || m.trim() === 'llama-3.3-70b-versatile') {
      return DEFAULT_GROQ_MODEL;
    }
    return m.trim();
  }

  const rawModel = effectiveModel || (effectiveIsVision ? 'qwen/qwen3.8-27b' : DEFAULT_GROQ_MODEL);
  const selectedModel = normalizeGroqModel(rawModel, effectiveIsVision);
  const baseTimeout = typeof effectiveTimeoutMs === 'number'
    ? effectiveTimeoutMs
    : (effectiveIsVision ? 15000 : 6500);
  const deadlineMs = Number.isFinite(Number(opts.deadlineMs)) ? Number(opts.deadlineMs) : null;

  let messages;
  if (Array.isArray(promptOrMessages)) {
    messages = promptOrMessages;
  } else if (effectiveIsVision) {
    let formattedImageUrl = effectiveImage || '';
    if (formattedImageUrl && !formattedImageUrl.startsWith('data:') && !formattedImageUrl.startsWith('http')) {
      formattedImageUrl = `data:image/jpeg;base64,${formattedImageUrl}`;
    }
    messages = [
      ...(systemText ? [{ role: 'system', content: systemText }] : []),
      {
        role: 'user',
        content: [
          { type: 'text', text: promptText },
          { type: 'image_url', image_url: { url: formattedImageUrl } }
        ]
      }
    ];
  } else {
    messages = [
      ...(systemText ? [{ role: 'system', content: systemText }] : []),
      { role: 'user', content: promptText }
    ];
  }

  const cleanKey = apiKey.trim();
  const headers = {
    'Authorization': `Bearer ${cleanKey}`,
    'Content-Type': 'application/json'
  };

  const groqCascade = effectiveIsVision
    ? [selectedModel]
    : [...new Set([selectedModel, 'openai/gpt-oss-20b'])];

  let lastError = null;

  for (let mIdx = 0; mIdx < groqCascade.length; mIdx++) {
    const currentModel = groqCascade[mIdx];
    const hasNextGroqModel = mIdx < groqCascade.length - 1;
    if (deadlineMs && Date.now() >= deadlineMs - 400) break;

    const payloadObj = {
      model: currentModel,
      messages
    };

    if (!effectiveIsVision) {
      payloadObj.response_format = { type: 'json_object' };
      payloadObj.temperature = 0.35;
      if (currentModel.startsWith('openai/gpt-oss')) {
        payloadObj.reasoning_effort = 'low';
        payloadObj.max_completion_tokens = 2800;
      } else {
        payloadObj.max_completion_tokens = Number(opts.maxCompletionTokens) || 1000;
      }
    } else {
      payloadObj.max_tokens = 1200;
    }

    const maxAttempts = hasNextGroqModel ? 1 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const remainingMs = deadlineMs ? Math.max(1500, deadlineMs - Date.now()) : baseTimeout;
      const attemptTimeout = Math.min(baseTimeout, remainingMs);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, attemptTimeout);

      try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify(payloadObj),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const choice = data.choices?.[0];
          const rawContent = typeof choice?.message?.content === 'string'
            ? choice.message.content.trim()
            : '';
          if (choice?.finish_reason === 'length' && !rawContent) {
            throw new Error(`Respuesta truncada por límite de tokens en Groq (${currentModel})`);
          }
          if (!rawContent) {
            throw new Error(`Respuesta vacía o truncada de Groq (${currentModel})`);
          }
          let parsed;
          try {
            parsed = safeParseJsonObject(rawContent);
          } catch (parseErr) {
            const lenHint = choice?.finish_reason === 'length' ? ' [finish_reason=length]' : '';
            throw new Error(`JSON inválido/truncado de Groq (${currentModel}${lenHint}): ${parseErr.message}`);
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length === 0) {
            throw new Error(`Respuesta JSON vacía de Groq (${currentModel})`);
          }
          parsed._source = 'groq';
          parsed._model = currentModel;
          return parsed;
        }

        const errData = await response.json().catch(() => ({}));
        const errMsg = errData.error?.message || `HTTP ${response.status} (${currentModel})`;
        console.warn(`[Groq Attempt] Model ${currentModel} (attempt ${attempt}) returned ${response.status}: ${errMsg}`);

        const isKeyInvalid = response.status === 401 || response.status === 403 ||
          (response.status === 400 && (errMsg.toLowerCase().includes('api key') || errMsg.toLowerCase().includes('api_key')));

        if (isKeyInvalid) {
          const err = new Error(`Error de autenticación con Groq (${response.status}): ${errMsg}`);
          err.status = response.status;
          throw err;
        }

        if (response.status === 429 && hasNextGroqModel) {
          console.warn(`[Groq Cascade] HTTP 429 (${errMsg}) on ${currentModel}, switching immediately to ${groqCascade[mIdx + 1]}...`);
          lastError = new Error(errMsg);
          break;
        }

        const lowerMsg = errMsg.toLowerCase();
        const isQuotaExhausted = response.status === 429 && (lowerMsg.includes('quota') || lowerMsg.includes('limit: 0'));
        if (isQuotaExhausted) {
          console.warn(`[Groq Quota] Quota exhausted (${errMsg}) with no fallback model remaining. Aborting.`);
          const quotaErr = new Error(`Cuota de Groq agotada (429): ${errMsg}`);
          quotaErr.status = 429;
          throw quotaErr;
        }

        if ((response.status === 503 || response.status === 429) && attempt === 1 && !hasNextGroqModel) {
          if (!deadlineMs || deadlineMs - Date.now() > 1600) {
            await new Promise(r => setTimeout(r, 400));
            continue;
          }
        }

        lastError = new Error(errMsg);
        break;
      } catch (networkErr) {
        clearTimeout(timeoutId);
        if (networkErr.name === 'AbortError' || controller.signal.aborted) {
          console.warn(`[Groq Timeout] Request for ${currentModel} timed out after ${attemptTimeout}ms.`);
          lastError = new Error(`Timeout de ${attemptTimeout}ms excedido para Groq (${currentModel})`);
          break;
        }
        if (networkErr.status === 400 || networkErr.status === 401 || networkErr.status === 403 || networkErr.status === 429) {
          throw networkErr;
        }
        lastError = networkErr;
        if (attempt === 1 && !hasNextGroqModel && (!deadlineMs || deadlineMs - Date.now() > 1600)) {
          await new Promise(r => setTimeout(r, 400));
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error(`No fue posible contactar el servicio de Groq (${selectedModel})`);
}

module.exports = {
  isDrinkableRatio,
  VALID_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  BARISTA_SYSTEM_PROMPT,
  generateAiRecipePrompt,
  sanitizeModel,
  clicksToJMax,
  jMaxToClicks,
  getDegassingWindow,
  calculateDaysSinceRoast,
  isFrozenBatch,
  micronsToJMax,
  micronsToKUltra,
  micronsToOdeGen2,
  micronsToDF54,
  micronsToComandante,
  micronsToFemobook,
  micronsToKingrinder,
  micronsToTimemore,
  micronsToTimemoreC3,
  micronsToBaratza,
  computeOfflineRecipe,
  computeOfflineTuning,
  dialToMicrons,
  DEFAULT_GROQ_MODEL,
  computeOfflineSommelier,
  computeWaterProfile,
  WATER_PROFILES,
  callGeminiWithRetry,
  callGroqWithRetry,
  callGeminiTts,
  wrapPcmAsWav,
  VALID_TTS_VOICES,
  GEMINI_TTS_MODEL,
  normalizeRecipe,
  RECIPE_RESPONSE_SCHEMA,
  safeParseJsonObject
};
