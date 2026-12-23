// Compara modelos de IA con los mismos cafés: tiempo, respuestas válidas y cuánto hubo que corregir.
// Gasta cuota de tus claves. Uso: GROQ_API_KEY=... GEMINI_API_KEY=... node scripts/compare_ai_models.mjs
import engine from '../backend/aiEngine.js';

const { computeOfflineRecipe, generateAiRecipePrompt, callGroqWithRetry, callGeminiWithRetry, RECIPE_RESPONSE_SCHEMA } = engine;
const groq = process.env.GROQ_API_KEY;
const gemini = process.env.GEMINI_API_KEY;
const MODELS = [
  ...(groq ? ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] : []),
  ...(gemini ? ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] : [])
];
if (MODELS.length === 0) {
  console.error('Falta GROQ_API_KEY o GEMINI_API_KEY.');
  process.exit(1);
}

const COFFEES = [
  { batch_name: 'Huila lavado', origin: 'Colombia', variety: 'Caturra', process: 'Lavado', altitude: '1750m', roast_level: 'Medio', method: 'V60 (Filtrado)', dose_in_g: 15 },
  { batch_name: 'Guji natural', origin: 'Etiopía', variety: 'Heirloom', process: 'Natural', altitude: '2100m', roast_level: 'Claro', method: 'AeroPress', dose_in_g: 15 },
  { batch_name: 'Cerrado', origin: 'Brasil', variety: 'Catuai', process: 'Natural', altitude: '1100m', roast_level: 'Oscuro', method: 'Espresso', dose_in_g: 18 },
  { batch_name: 'Tarrazú', origin: 'Costa Rica', variety: 'Catuai', process: 'Honey', altitude: '1600m', roast_level: 'Medio', method: 'Prensa Francesa', dose_in_g: 20 }
];
const num = (v) => parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : NaN);

async function ask(model, coffee) {
  const params = { ...coffee, grinder: 'jmax' };
  const anchor = computeOfflineRecipe(params);
  const prompt = generateAiRecipePrompt(params, anchor);
  const start = Date.now();
  const opts = { deadlineMs: start + 11000 };
  const raw = model.startsWith('gemini')
    ? await callGeminiWithRetry(prompt, gemini, model, false, 11000, { ...opts, maxOutputTokens: 950, responseSchema: RECIPE_RESPONSE_SCHEMA })
    : await callGroqWithRetry(prompt, groq, model, false, 11000, null, opts);
  // La cascada puede contestar con otro modelo: eso cuenta como fallo de este
  if (raw._model !== model) throw new Error(`contestó ${raw._model}`);
  const poured = (raw.pours || []).reduce((sum, p) => sum + (Number(p.water_g) || 0), 0);
  return {
    ms: Date.now() - start,
    microns: Math.abs(num(raw.grind_microns) - num(anchor.grind_microns)),
    water: Math.abs(poured - anchor.water_total_g),
    notes: raw.notes
  };
}

const reports = await Promise.all(MODELS.map(async (model) => {
  const ok = [];
  const lines = [];
  for (const coffee of COFFEES) {
    try {
      const r = await ask(model, coffee);
      ok.push(r);
      lines.push(`  ${coffee.batch_name}: ${r.notes || '(sin notas)'}`);
    } catch (err) {
      lines.push(`  ${coffee.batch_name}: FALLO, ${err.message}`);
    }
  }
  return { model, ok, lines };
}));

console.table(reports.map(({ model, ok }) => ({
  modelo: model,
  válidas: `${ok.length}/${COFFEES.length}`,
  'ms de media': avg(ok.map((r) => r.ms)),
  'µm lejos de la base': avg(ok.map((r) => r.microns)),
  'g de agua sin cuadrar': avg(ok.map((r) => r.water))
})));
for (const { model, lines } of reports) console.log(`\n${model}\n${lines.join('\n')}`);
