import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import app from '../backend/server.js';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');

console.log('🧪 Running AI Endpoints E2E Integration Tests...\n');

const server = http.createServer(app);
await new Promise(resolve => server.listen(0, resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;
const testToken = jwt.sign({ id: 'qa-e2e-user', email: 'qa-e2e@beantag.test' }, process.env.JWT_SECRET, { expiresIn: '1h' });

async function request(method, path, headers = {}, body = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers
    },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  return { status: res.status, json: () => data };
}

try {
  // Test 1: POST /api/recommend-recipe with NO API key
  console.log('Test 1: POST /api/recommend-recipe with NO API key (Offline Barista Mode)');
  const res1 = await request('POST', '/api/recommend-recipe', {}, {
    origin: 'Huila Colombia',
    variety: 'Pink Bourbon',
    process: 'Lavado',
    altitude: '1850m',
    roast_level: 'Claro',
    method: 'V60 (Filtrado)',
    dose_in_g: 20
  });

  assert.equal(res1.status, 200, 'Should return HTTP 200 even without API key');
  const data1 = res1.json();
  assert.equal(data1.method, 'V60 (Filtrado)');
  assert.equal(data1.water_total_g, 330, 'Light roast washed rounds 332g to nearest 5g multiple (330g)');
  assert.ok(data1.grinders?.jmax, 'Should include J-Max grind dial');
  assert.ok(data1.notes.includes('Modo Barista Offline'), 'Notes should indicate offline mode');
  console.log('✅ Passed: Offline recipe returned with 200 OK without API key.\n');

  // Test 2: POST /api/recommend-recipe with simulated invalid/unreachable API key
  console.log('Test 2: POST /api/recommend-recipe with Invalid API key (Graceful Fallback on Upstream Failure)');
  const res2 = await request('POST', '/api/recommend-recipe', {
    'x-gemini-key': 'AIzaSyFakeKeyInvalid1234567890',
    'x-gemini-model': 'gemini-3.7-flash' // Obsolete model, should be sanitized automatically
  }, {
    origin: 'Geisha Hacienda La Esmeralda',
    variety: 'Geisha',
    process: 'Natural',
    altitude: '1900m',
    roast_level: 'Claro',
    method: 'NextLevel Pulsar Mini',
    dose_in_g: 15
  });

  assert.equal(res2.status, 200, 'Should return HTTP 200 with fallback recipe instead of failing with 500/400');
  const data2 = res2.json();
  assert.equal(data2.method, 'NextLevel Pulsar Mini');
  assert.equal(data2.water_total_g, 240);
  assert.equal(data2._source, 'barista_fallback');
  assert.ok(data2.grinders?.jmax, 'Should calculate J-Max grind');
  console.log('✅ Passed: Graceful fallback recipe returned with 200 OK on invalid upstream key.\n');

  // Test 3: POST /api/recommend-recipe for AeroPress Go
  console.log('Test 3: POST /api/recommend-recipe for AeroPress Go');
  const resGo = await request('POST', '/api/recommend-recipe', {}, {
    origin: 'Ethiopia Sidama',
    variety: 'Heirloom',
    process: 'Lavado',
    altitude: '2000m',
    roast_level: 'Claro',
    method: 'AeroPress Go',
    dose_in_g: 14
  });
  assert.equal(resGo.status, 200);
  const dataGo = resGo.json();
  assert.equal(dataGo.method, 'AeroPress Go');
  assert.equal(dataGo.water_total_g, 205, 'AeroPress Go water rounds 203g to 5g multiple (205g)');
  assert.ok(dataGo.water_total_g <= 215, 'AeroPress Go water within 215ml safety limit');
  console.log('✅ Passed: AeroPress Go endpoint test returned with 200 OK.\n');

  // Test 4: POST /api/ai/tune-recipe requires JWT (401 without token) and serves offline tuning with JWT
  console.log('Test 4: POST /api/ai/tune-recipe auth gate + NO API key fallback');
  const resTuneUnauth = await request('POST', '/api/ai/tune-recipe', {}, {
    method: 'V60 (Filtrado)',
    dose_in_g: 20,
    sensory_extraction: 'Sub (Agrio)'
  });
  assert.equal(resTuneUnauth.status, 401, 'Unauthenticated /api/ai/tune-recipe must return 401');

  const res3 = await request('POST', '/api/ai/tune-recipe', {
    Authorization: `Bearer ${testToken}`
  }, {
    method: 'V60 (Filtrado)',
    dose_in_g: 20,
    ratio: '1:15',
    temperature: 92,
    jmax_rot: 2,
    jmax_num: 5,
    jmax_click: 0,
    sensory_extraction: 'Sub (Agrio)',
    batch_name: 'Huila Pink Bourbon'
  });

  assert.equal(res3.status, 200, 'Should return HTTP 200 with offline tuning');
  const data3 = res3.json();
  assert.ok(data3.correction_reason, 'Should provide correction explanation');
  assert.ok(data3.temperature >= 93, 'Should adjust temperature');
  console.log('✅ Passed: /api/ai/tune-recipe enforces 401 and returns offline sensory tuning with JWT.\n');

  // Test 5: POST /api/recommend-recipe with full multivariable payload (Ode Gen 2, Frozen, SCA 90)
  console.log('Test 5: POST /api/recommend-recipe with Multivariable Payload (Ode Gen 2 + Frozen + SCA 90)');
  const resMulti = await request('POST', '/api/recommend-recipe', {}, {
    batch_name: 'Geisha Reserva La Palma',
    origin: 'Colombia Cundinamarca',
    producer: 'La Palma & El Tucán',
    variety: 'Geisha',
    process: 'Láctico Anaeróbico',
    altitude: '1740m',
    roast_level: 'Claro',
    roast_date: '2026-09-20',
    freeze_date: '2026-09-22',
    sca_score: 90.5,
    method: 'V60 (Filtrado)',
    dose_in_g: 15,
    grinder: 'ode_gen2'
  });

  assert.equal(resMulti.status, 200);
  const dataMulti = resMulti.json();
  assert.equal(dataMulti.active_grinder_dial?.grinder_id, 'ode_gen2', 'Endpoint should identify active grinder ode_gen2');
  assert.ok(dataMulti.active_grinder_dial?.burr_type.includes('Plana 64mm'), 'Endpoint should specify flat burrs');
  assert.ok(dataMulti.physics_analysis?.degas_and_rest, 'Endpoint should return degassing physics');
  assert.ok(dataMulti.physics_analysis?.burr_and_fines, 'Endpoint should return burr physics');
  assert.equal(dataMulti.is_frozen, true, 'Endpoint should flag frozen batch');
  assert.ok(dataMulti.grinders?.ode_gen2, 'Endpoint should include Ode Gen 2 dial');
  assert.ok(dataMulti.grinders?.k_ultra, 'Endpoint should include K-Ultra dial');
  assert.ok(dataMulti.grinders?.kingrinder_k6, 'Endpoint should include Kingrinder K6 dial');
  console.log('✅ Passed: Multivariable endpoint test returned complete physics analysis and active grinder dial.\n');

  // Test 6: POST /api/ai/scan-bag requires JWT (401) and rejects missing API key (400)
  console.log('Test 6: POST /api/ai/scan-bag auth gate + Missing API Key');
  const resScanUnauth = await request('POST', '/api/ai/scan-bag', {}, {
    imageBase64: 'data:image/jpeg;base64,dGVzdA=='
  });
  assert.equal(resScanUnauth.status, 401, 'Unauthenticated /api/ai/scan-bag must return 401');

  const resScanNoKey = await request('POST', '/api/ai/scan-bag', {
    Authorization: `Bearer ${testToken}`
  }, {
    imageBase64: 'data:image/jpeg;base64,dGVzdA=='
  });
  assert.equal(resScanNoKey.status, 400, 'Should return 400 when API key is missing');
  assert.ok(resScanNoKey.json().error.includes('clave API'), 'Error should mention missing API key');
  console.log('✅ Passed: /api/ai/scan-bag enforces 401 and rejects missing API key with 400.\n');

  // Test 7: POST /api/ai/scan-bag with missing or empty image payload
  console.log('Test 7: POST /api/ai/scan-bag with Missing Image Payload');
  const resScanNoImage = await request('POST', '/api/ai/scan-bag', {
    Authorization: `Bearer ${testToken}`,
    'x-gemini-key': 'AIzaSyTestKeyDummy12345'
  }, {
    imageBase64: ''
  });
  assert.equal(resScanNoImage.status, 400, 'Should return 400 when image is missing');
  assert.ok(resScanNoImage.json().error.includes('imagen'), 'Error should mention missing image');
  console.log('✅ Passed: /api/ai/scan-bag correctly rejects empty image payload with 400.\n');

  console.log('🎉 ALL END-TO-END AI ENDPOINT INTEGRATION TESTS PASSED!\n');
} finally {
  await new Promise(resolve => server.close(resolve));
}
