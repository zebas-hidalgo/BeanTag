const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// 1. Load environment variables immediately before initializing dependencies
try { require('dotenv').config({ path: path.join(__dirname, '.env') }); } catch (e) {}
try { require('dotenv').config({ path: path.join(__dirname, '../.env') }); } catch (e) {}

// Fallback zero-dependency .env loader in case dotenv is not yet installed
[path.join(__dirname, '.env'), path.join(__dirname, '../.env')].forEach(envFile => {
  try {
    if (fs.existsSync(envFile)) {
      const content = fs.readFileSync(envFile, 'utf8');
      content.split('\n').forEach(line => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.slice(0, eqIdx).trim();
            const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
            if (!process.env[key]) process.env[key] = val;
          }
        }
      });
    }
  } catch (e) {}
});

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const { getDb, initDb, withTransaction } = require('./database');
const {
  VALID_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  FALLBACK_GEMINI_MODEL,
  sanitizeModel,
  clicksToJMax,
  jMaxToClicks,
  calculateDaysSinceRoast,
  isFrozenBatch,
  computeOfflineRecipe,
  computeOfflineTuning,
  computeOfflineSommelier,
  generateAiRecipePrompt,
  callGeminiWithRetry,
  callGroqWithRetry,
  callGeminiTts,
  normalizeRecipe,
  isDrinkableRatio,
  RECIPE_RESPONSE_SCHEMA
} = require('./aiEngine');
const backendPkg = require('./package.json');

const app = express();

// Express 4 does not catch rejected promises from async handlers: without this, one
// malformed request ends the Node process. Forward them to the error middleware instead.
const forwardAsyncErrors = (handler) => (typeof handler !== 'function' ? handler : (req, res, next) => {
  const result = handler(req, res, next);
  if (result && typeof result.catch === 'function') result.catch(next);
});
['get', 'post', 'put', 'patch', 'delete'].forEach((verb) => {
  const register = app[verb].bind(app);
  app[verb] = (route, ...handlers) => register(route, ...handlers.map(forwardAsyncErrors));
});

app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;
// JWT secret: never use a hardcoded default. Load existing or generate and persist cleanly.
function resolveJwtSecret() {
  const envPath = path.join(__dirname, '.env');
  let secret = process.env.JWT_SECRET;

  // If environment variable is missing, default, or suspiciously short, check .env file directly
  if (!secret || secret === 'beantag_secret_jwt_key_2026' || secret.length < 32) {
    if (fs.existsSync(envPath)) {
      try {
        const lines = fs.readFileSync(envPath, 'utf8').split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('JWT_SECRET=')) {
            const candidate = trimmed.slice('JWT_SECRET='.length).trim().replace(/^["']|["']$/g, '');
            if (candidate && candidate !== 'beantag_secret_jwt_key_2026' && candidate.length >= 32) {
              secret = candidate;
              break;
            }
          }
        }
      } catch (e) {}
    }
  }

  // If still missing or invalid, generate one and update .env cleanly without duplicating keys
  if (!secret || secret === 'beantag_secret_jwt_key_2026' || secret.length < 32) {
    secret = require('crypto').randomBytes(48).toString('hex');
    try {
      let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
      if (content.includes('JWT_SECRET=')) {
        content = content.replace(/^JWT_SECRET=.*$/gm, `JWT_SECRET=${secret}`);
      } else {
        content = `${content.trim()}\nJWT_SECRET=${secret}\n`;
      }
      fs.writeFileSync(envPath, content, { mode: 0o600 });
      console.warn('[security] JWT_SECRET generado y actualizado en backend/.env');
    } catch (e) {
      console.warn('[security] JWT_SECRET temporal: no se pudo guardar en .env. Las sesiones caducan al reiniciar.');
    }
  }

  process.env.JWT_SECRET = secret;
  return secret;
}

const JWT_SECRET = resolveJwtSecret();
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);

const ALLOWED_ORIGINS = new Set([
  'https://5.189.152.68.nip.io',
  'https://beantag.app',
  'https://www.beantag.app',
  'capacitor://localhost',
  'ionic://localhost',
  ...(process.env.CORS_ALLOWED_ORIGINS ? process.env.CORS_ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean) : [])
]);

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  }
}));
app.use((req, res, next) => {
  // Required by Google Identity Services (gsi/client) so OAuth popups can postMessage back to opener
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-DNS-Pref-Control', 'off');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
const jsonParserDefault = express.json({ limit: '2mb' });
const jsonParserScanBag = express.json({ limit: '12mb' });
app.use((req, res, next) => {
  if (req.path === '/api/ai/scan-bag' || req.path === '/beantag/api/ai/scan-bag') {
    return jsonParserScanBag(req, res, next);
  }
  return jsonParserDefault(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Strip optional /beantag prefix so both local server and Nginx reverse proxy serve identically
app.use((req, _res, next) => {
  if (req.url === '/beantag' || req.url.startsWith('/beantag/') || req.url.startsWith('/beantag?')) {
    req.url = req.url.slice('/beantag'.length) || '/';
  }
  next();
});

// Serve static files from compiled React app (index: false so '/' & '/beantag/' route through dynamic OG injection)
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Authentication Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    req.user = null;
    return next();
  }
  jwt.verify(token, JWT_SECRET, async (err, session) => {
    req.user = null;
    if (err) return next();
    try {
      const db = await getDb();
      // Sin cuenta, o con una versión anterior, la sesión ya no vale
      const account = await db.get('SELECT email, token_version FROM users WHERE id = ?', [session.id]);
      if (account && account.token_version === Number(session.token_version || 0)) {
        req.user = { ...session, email: account.email };
      }
      next();
    } catch (dbErr) {
      next(dbErr);
    }
  });
}

function issueSession(user) {
  const userData = { id: user.id, email: user.email, name: user.name, picture: user.picture || null, is_owner: isOwnerUser(user) };
  const token = jwt.sign({ ...userData, token_version: user.token_version || 0 }, JWT_SECRET, { expiresIn: '30d' });
  return { token, user: userData };
}

app.use(authenticateToken);

// Hard gate: route needs a logged-in user
function requireAuth(req, res, next) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Debes iniciar sesión.' });
  }
  next();
}

// Recognized Cellar Owners (configured via ADMIN_EMAILS or default owner accounts)
const DEFAULT_ADMIN_EMAILS = ['zebas.gpt@gmail.com', 'zeba.hidalgo@gmail.com'];
const OWNER_EMAILS = new Set(
  process.env.ADMIN_EMAILS
    ? process.env.ADMIN_EMAILS.toLowerCase().split(',').map(s => s.trim()).filter(Boolean)
    : DEFAULT_ADMIN_EMAILS
);

function getOwnerEmailsSqlClause(alias = 'u') {
  const emails = Array.from(OWNER_EMAILS);
  if (emails.length === 0) return { clause: '0 = 1', params: [] };
  const placeholders = emails.map(() => '?').join(', ');
  return { clause: `LOWER(${alias}.email) IN (${placeholders})`, params: emails };
}

function isOwnerUser(user) {
  if (!user) return false;
  const email = String(user.email || '').toLowerCase().trim();
  return OWNER_EMAILS.has(email);
}

const rateLimitBuckets = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitBuckets.entries()) {
    if (now >= entry.resetAt) rateLimitBuckets.delete(key);
  }
}, 5 * 60 * 1000).unref();

function createAiRateLimiter({ windowMs = 60 * 1000, max = 20, message = 'Demasiadas solicitudes. Espera unos segundos e inténtalo de nuevo.' } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const subject = (req.user && req.user.id)
      ? `user:${req.user.id}`
      : `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
    const key = `${req.path}:${subject}`;
    let bucket = rateLimitBuckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
    }
    bucket.count += 1;
    rateLimitBuckets.set(key, bucket);
    if (bucket.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

const authRateLimit = createAiRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Demasiados intentos de acceso. Espera unos minutos e inténtalo de nuevo.'
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendServerError(res, context, err, message = 'Error interno del servidor.') {
  console.error(`[${context}]`, err);
  return res.status(500).json({ error: message });
}

async function canAccessResource(db, user, resourceUserId) {
  if (!user || !user.id) return false;
  if (user.id === resourceUserId) return true;
  if (isOwnerUser(user)) {
    if (resourceUserId === null || resourceUserId === undefined) return true;
    const ownerRow = await db.get('SELECT email FROM users WHERE id = ?', [resourceUserId]);
    return Boolean(ownerRow && isOwnerUser(ownerRow));
  }
  return false;
}

function isResourceOwner(user, resourceUserId) {
  if (!user || !user.id) return false;
  if (user.id === resourceUserId) return true;
  if (isOwnerUser(user) && (resourceUserId === null || resourceUserId === undefined)) return true;
  return false;
}

// --- AUTHENTICATION ENDPOINTS ---

// Register with Email & Password
app.post('/api/auth/register', authRateLimit, async (req, res) => {
  const { email, password, name } = req.body || {};
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  }
  if (!password || String(password).length < 8) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
  }
  // El correo no se verifica aquí, así que una cuenta de administrador solo puede nacer con Google
  if (isOwnerUser({ email: cleanEmail })) {
    return res.status(400).json({ error: 'Este correo solo puede entrar con Google.' });
  }
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM users WHERE email = ?', [cleanEmail]);
    if (existing) {
      if (!existing.password_hash) {
        return res.status(400).json({ error: 'Ya existe una cuenta registrada con Google para este correo. Inicia sesión con Google.' });
      }
      return res.status(400).json({ error: 'Ya existe una cuenta con este correo electrónico.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const userName = String(name || '').trim() || cleanEmail.split('@')[0];

    const result = await db.run(
      'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)',
      [cleanEmail, passwordHash, userName]
    );

    res.status(201).json({ success: true, ...issueSession({ id: result.lastID, email: cleanEmail, name: userName }) });
  } catch (err) {
    return sendServerError(res, 'auth/register', err, 'Error al registrar usuario.');
  }
});

// Login with Email & Password
app.post('/api/auth/login', authRateLimit, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
  }
  try {
    const db = await getDb();
    const user = await db.get('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
    if (!user) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    if (!user.password_hash) {
      return res.status(401).json({ error: 'Esta cuenta usa acceso con Google. Inicia sesión con Google.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Contraseña incorrecta.' });
    }

    res.json({ success: true, ...issueSession(user) });
  } catch (err) {
    return sendServerError(res, 'auth/login', err, 'Error al iniciar sesión.');
  }
});

// Set or change the password of the signed-in account (closes every other session)
app.post('/api/auth/password', requireAuth, authRateLimit, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof new_password !== 'string' || new_password.length < 8) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
  }
  try {
    const db = await getDb();
    const user = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (user.password_hash && !await bcrypt.compare(String(current_password || ''), user.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
    }
    const passwordHash = await bcrypt.hash(new_password, 10);
    await db.run('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, user.id]);
    const updated = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
    res.json({ success: true, ...issueSession(updated) });
  } catch (err) {
    return sendServerError(res, 'auth/password', err, 'No se pudo cambiar la contraseña.');
  }
});

// Delete Authenticated User Account and All Owned Data
app.delete('/api/auth/account', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const userId = req.user.id;
    await withTransaction(db, async () => {
      await db.run(
        'DELETE FROM recipes WHERE user_id = ? OR batch_id IN (SELECT id FROM batches WHERE user_id = ?)',
        [userId, userId]
      );
      await db.run('DELETE FROM tube_racks WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM batches WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM user_preferences WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM ai_usage_daily WHERE subject_key = ?', [`user:${userId}`]);
      await db.run('DELETE FROM users WHERE id = ?', [userId]);
    });
    res.json({ success: true, message: 'Cuenta y datos eliminados permanentemente.' });
  } catch (err) {
    return sendServerError(res, 'auth/delete-account', err, 'No se pudo eliminar la cuenta.');
  }
});

// Legal endpoints (Privacy Policy & Terms of Use)
app.get('/api/legal/privacy', (_req, res) => res.redirect('/beantag/privacidad.html'));
app.get('/api/legal/terms', (_req, res) => res.redirect('/beantag/terminos.html'));

// Helper: Verify Google ID Token and upsert user in SQLite
async function verifyGoogleCredentialAndIssueJwt(credential) {
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID || undefined
    });
    payload = ticket.getPayload();
  } catch (e) {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!response.ok) throw new Error('Token de Google no válido.');
    payload = await response.json();
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    const audMatches = !GOOGLE_CLIENT_ID || payload.aud === GOOGLE_CLIENT_ID;
    if (!emailVerified || !audMatches) {
      throw new Error('Token de Google no válido o correo no verificado.');
    }
  }

  if (payload && (payload.email_verified === false || payload.email_verified === 'false')) {
    throw new Error('Token de Google no válido o correo no verificado.');
  }

  const user = await upsertGoogleUser(await getDb(), payload);
  const session = issueSession(user);
  return { token: session.token, userData: session.user };
}

async function upsertGoogleUser(db, { email, name, picture, sub: googleId }) {
  if (!email) {
    throw new Error('No se pudo obtener el correo de Google.');
  }

  let user = await db.get('SELECT * FROM users WHERE google_id = ? OR email = ?', [googleId, email.toLowerCase().trim()]);

  if (!user) {
    const result = await db.run(
      'INSERT INTO users (email, name, picture, google_id) VALUES (?, ?, ?, ?)',
      [email.toLowerCase().trim(), name || 'Usuario de Google', picture || null, googleId]
    );
    user = { id: result.lastID, email: email.toLowerCase().trim(), name: name || 'Usuario de Google', picture: picture || null };
  } else if (!user.google_id) {
    // Quien creó la contraseña pudo no ser el dueño del correo: Google sí lo prueba
    await db.run(
      'UPDATE users SET google_id = ?, picture = COALESCE(picture, ?), password_hash = NULL, token_version = token_version + 1 WHERE id = ?',
      [googleId, picture || null, user.id]
    );
    user = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
  }
  return user;
}

// Google OAuth Login / Register (JSON API for popup mode)
app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential) {
    return res.status(400).json({ error: 'Token de Google no proporcionado.' });
  }
  try {
    const { token, userData } = await verifyGoogleCredentialAndIssueJwt(credential);
    res.json({ success: true, token, user: userData });
  } catch (err) {
    console.error("Google Auth error:", err);
    res.status(401).json({ error: 'Autenticación con Google fallida: ' + err.message });
  }
});

// Google OAuth Same-Window Redirect Callback (for iOS Capacitor WKWebView & Standalone PWA)
const handleGoogleRedirectCallback = async (req, res) => {
  const credential = req.body?.credential || req.query?.credential;
  if (!credential) {
    return res.redirect('/beantag/');
  }
  try {
    const { token, userData } = await verifyGoogleCredentialAndIssueJwt(credential);
    const safeToken = JSON.stringify(token);
    const safeUser = JSON.stringify(JSON.stringify(userData));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Iniciando sesión...</title></head><body style="background:#120F0D;color:#EEECE8;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><script>
      try {
        localStorage.setItem('beantag-token', ${safeToken});
        localStorage.setItem('beantag-user', ${safeUser});
      } catch (e) {}
      window.location.replace('/beantag/?auth_token=' + encodeURIComponent(${safeToken}));
    </script><p>Conectando tu cuenta con BeanTag...</p></body></html>`);
  } catch (err) {
    console.error("Google Redirect Auth error:", err);
    res.redirect('/beantag/?auth_error=' + encodeURIComponent(err.message || 'Error de autenticación'));
  }
};
app.post('/api/auth/google/redirect', handleGoogleRedirectCallback);
app.post('/beantag/api/auth/google/redirect', handleGoogleRedirectCallback);

// Current User Profile
app.get('/api/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'No autenticado.' });
  }
  res.json({
    user: {
      ...req.user,
      is_owner: isOwnerUser(req.user)
    }
  });
});

// Auth Configuration Endpoint
app.get('/api/auth/config', (req, res) => {
  res.json({
    googleClientId: GOOGLE_CLIENT_ID
  });
});

// Health Endpoint
app.get('/api/health', async (req, res) => {
  try {
    const db = await getDb();
    await db.get('SELECT 1');
    return res.json({ ok: true, version: backendPkg.version || '4.0.0', db: 'ok' });
  } catch (err) {
    return res.status(500).json({ ok: false, version: backendPkg.version || '4.0.0', db: 'error' });
  }
});

const VALID_WATER_PROFILES = new Set(['soft_purified', 'sca_balanced', 'filtered_medium', 'hard_tap']);

// User Preferences (theme, grinder, water_profile, card_style)
app.get('/api/user/preferences', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const row = await db.get(
      'SELECT theme, default_grinder, water_profile, preferred_card_style, updated_at FROM user_preferences WHERE user_id = ?',
      [req.user.id]
    );
    return res.json(row || {
      theme: null,
      default_grinder: null,
      water_profile: 'soft_purified',
      preferred_card_style: null
    });
  } catch (err) {
    return sendServerError(res, 'user/preferences/get', err, 'Error al cargar preferencias.');
  }
});

app.patch('/api/user/preferences', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const cleanShort = (val) => (typeof val === 'string' ? val.trim().slice(0, 40) : null);
    const theme = body.theme !== undefined ? cleanShort(body.theme) : undefined;
    const defaultGrinder = body.default_grinder !== undefined ? cleanShort(body.default_grinder) : undefined;
    const cardStyle = body.preferred_card_style !== undefined ? cleanShort(body.preferred_card_style) : undefined;
    let waterProfile;
    if (body.water_profile !== undefined) {
      const wp = String(body.water_profile || '').trim();
      waterProfile = VALID_WATER_PROFILES.has(wp) ? wp : 'soft_purified';
    }

    const db = await getDb();
    const existing = await db.get(
      'SELECT theme, default_grinder, water_profile, preferred_card_style FROM user_preferences WHERE user_id = ?',
      [req.user.id]
    );
    const next = {
      theme: theme !== undefined ? theme : (existing?.theme ?? null),
      default_grinder: defaultGrinder !== undefined ? defaultGrinder : (existing?.default_grinder ?? null),
      water_profile: waterProfile !== undefined ? waterProfile : (existing?.water_profile || 'soft_purified'),
      preferred_card_style: cardStyle !== undefined ? cardStyle : (existing?.preferred_card_style ?? null)
    };

    await db.run(
      `INSERT INTO user_preferences (user_id, theme, default_grinder, water_profile, preferred_card_style, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         theme = excluded.theme,
         default_grinder = excluded.default_grinder,
         water_profile = excluded.water_profile,
         preferred_card_style = excluded.preferred_card_style,
         updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, next.theme, next.default_grinder, next.water_profile, next.preferred_card_style]
    );

    return res.json({ success: true, ...next });
  } catch (err) {
    return sendServerError(res, 'user/preferences/patch', err, 'Error al guardar preferencias.');
  }
});

// --- API ROUTES ---

// Helper: Fetch rack locations for one or more batches
async function getRackSlotsForBatch(db, batchId) {
  if (!batchId) return [];
  return db.all(
    `SELECT s.rack_id, r.name as rack_name, s.position
     FROM tube_rack_slots s
     JOIN tube_racks r ON s.rack_id = r.id
     WHERE s.batch_id = ?
     ORDER BY r.order_index ASC, r.created_at ASC, s.position ASC`,
    [batchId]
  );
}

async function attachRackSlotsToBatches(db, batches) {
  if (!Array.isArray(batches) || batches.length === 0) return batches || [];
  const ids = batches.map(b => b.id).filter(Boolean);
  if (ids.length === 0) return batches.map(b => ({ ...b, rack_slots: [] }));
  const placeholders = ids.map(() => '?').join(',');
  const rows = await db.all(
    `SELECT s.batch_id, s.rack_id, r.name as rack_name, s.position
     FROM tube_rack_slots s
     JOIN tube_racks r ON s.rack_id = r.id
     WHERE s.batch_id IN (${placeholders})
     ORDER BY r.order_index ASC, r.created_at ASC, s.position ASC`,
    ids
  );
  const byBatch = new Map();
  for (const row of rows) {
    if (!byBatch.has(row.batch_id)) byBatch.set(row.batch_id, []);
    byBatch.get(row.batch_id).push({
      rack_id: row.rack_id,
      rack_name: row.rack_name,
      position: row.position
    });
  }
  return batches.map(b => ({ ...b, rack_slots: byBatch.get(b.id) || [] }));
}

function isFrozenRackName(name) {
  return /cava|congelador|freezer/i.test(String(name || ''));
}

// Get all active batches (Scoped strictly to the authenticated user)
app.get('/api/batches', async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.json([]);
    }
    const db = await getDb();
    let batches;
    if (isOwnerUser(req.user)) {
      const ownerSql = getOwnerEmailsSqlClause('u');
      batches = await db.all(
        `SELECT b.* FROM batches b 
         LEFT JOIN users u ON b.user_id = u.id 
         WHERE b.user_id = ? OR b.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY b.created_at DESC`,
        [req.user.id, ...ownerSql.params]
      );
    } else {
      batches = await db.all(
        'SELECT * FROM batches WHERE user_id = ? ORDER BY created_at DESC',
        [req.user.id]
      );
    }
    const enriched = await attachRackSlotsToBatches(db, batches);
    const ids = enriched.map(b => b.id).filter(Boolean);
    if (ids.length === 0) {
      return res.json(enriched);
    }
    const placeholders = ids.map(() => '?').join(',');
    const topRecipesRows = await db.all(
      `SELECT id, batch_id, method, ratio, grind, temperature, next_grind, next_temperature, brew_time, rating, dose_in_g, dose_out_g, is_favorite, created_at
       FROM recipes
       WHERE batch_id IN (${placeholders})
       ORDER BY is_favorite DESC, COALESCE(rating, 0) DESC, created_at DESC`,
      ids
    );
    const topByBatch = new Map();
    for (const row of topRecipesRows) {
      if (!topByBatch.has(row.batch_id)) {
        topByBatch.set(row.batch_id, row);
      }
    }
    const withOfficial = enriched.map(b => {
      const top = topByBatch.get(b.id) || null;
      return {
        ...b,
        official_recipe: top,
        recipes: top ? [top] : []
      };
    });
    res.json(withOfficial);
  } catch (err) {
    return sendServerError(res, 'batches/list', err, 'Error al cargar los cafés.');
  }
});

// Get batch details (Public NFC guest view strips private user_id, rack_slots, and recipe notes)
app.get('/api/batches/:id', async (req, res) => {
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM batches WHERE id = ?', req.params.id);
    if (!batch) {
      return res.status(404).json({ error: 'Lote no encontrado' });
    }
    let host_name = null;
    if (batch.user_id) {
      const ownerRow = await db.get('SELECT name, email FROM users WHERE id = ?', batch.user_id);
      if (ownerRow) {
        // Sin nombre elegido se guarda la parte local del correo: no se enseña a otros
        const isEmailName = String(ownerRow.name || '').toLowerCase() === ownerRow.email.split('@')[0].toLowerCase();
        host_name = (!isEmailName && ownerRow.name) || 'Barista BeanTag';
      }
    }
    const isOwner = await canAccessResource(db, req.user, batch.user_id);
    if (!isOwner) {
      const isPublicBatch = batch.is_public === null || batch.is_public === undefined || Number(batch.is_public) !== 0;
      const providedShareToken = String(req.query?.share || '').trim();
      const hasValidShareToken = Boolean(batch.share_token && providedShareToken && providedShareToken === String(batch.share_token));
      if (!isPublicBatch && !hasValidShareToken) {
        return res.status(404).json({ error: 'Lote no encontrado' });
      }
      const { user_id: _omitUserId, share_token: _omitShareToken, ...publicBatch } = batch;
      const publicRecipes = await db.all(
        `SELECT id, batch_id, method, ratio, grind, temperature, next_grind, next_temperature, brew_time, rating, dose_in_g, dose_out_g, sensory_balance, sensory_body, is_favorite, created_at
         FROM recipes
         WHERE batch_id = ?
         ORDER BY is_favorite DESC, created_at DESC`,
        req.params.id
      );
      return res.json({ ...publicBatch, host_name, recipes: publicRecipes, rack_slots: [] });
    }
    const recipes = await db.all(
      'SELECT * FROM recipes WHERE batch_id = ? ORDER BY is_favorite DESC, created_at DESC',
      req.params.id
    );
    const rack_slots = await getRackSlotsForBatch(db, req.params.id);
    res.json({ ...batch, host_name, recipes, rack_slots });
  } catch (err) {
    return sendServerError(res, 'batches/detail', err, 'Error al obtener el detalle del lote.');
  }
});

// Helper: Reconcile tube_rack_slots when a batch's remaining_doses or storage_type changes.
// Prioritizes preferredRackId -> non-frozen racks -> front row (#01-#03) before back row (#04-#06).
async function reconcileRackSlotsForBatch(db, batchId, newRemainingDoses, storageType = 'tubes', opts = {}) {
  if (!batchId) return [];
  const { preferredRackId = null, releaseAtLeast = 0 } = opts || {};
  const maxAllowed = storageType === 'bag' ? 0 : Math.max(0, parseInt(newRemainingDoses, 10) || 0);

  const assignedSlots = await db.all(
    `SELECT s.id, s.rack_id, s.position, r.name as rack_name, r.order_index
     FROM tube_rack_slots s
     JOIN tube_racks r ON s.rack_id = r.id
     WHERE s.batch_id = ?`,
    [batchId]
  );

  if (assignedSlots.length === 0) return [];

  // Sort physically: preferred rack first, then non-frozen racks first, then front row (1..3) before back (4..6)
  assignedSlots.sort((a, b) => {
    if (preferredRackId) {
      const aPref = a.rack_id === preferredRackId ? 0 : 1;
      const bPref = b.rack_id === preferredRackId ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
    }
    const aFrozen = isFrozenRackName(a.rack_name) ? 1 : 0;
    const bFrozen = isFrozenRackName(b.rack_name) ? 1 : 0;
    if (aFrozen !== bFrozen) return aFrozen - bFrozen;
    if ((a.order_index || 0) !== (b.order_index || 0)) return (a.order_index || 0) - (b.order_index || 0);
    return (a.position || 0) - (b.position || 0);
  });

  const excessCount = Math.max(0, assignedSlots.length - maxAllowed);
  const toFreeCount = maxAllowed <= 0
    ? assignedSlots.length
    : Math.min(assignedSlots.length, Math.max(excessCount, releaseAtLeast));

  if (toFreeCount <= 0) return [];

  const slotsToFree = assignedSlots.slice(0, toFreeCount);
  for (const s of slotsToFree) {
    await db.run(
      'UPDATE tube_rack_slots SET batch_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [s.id]
    );
  }
  return slotsToFree.map(s => ({
    rack_id: s.rack_id,
    rack_name: s.rack_name,
    position: s.position
  }));
}

// Create new batch
app.post('/api/batches', async (req, res) => {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Debes iniciar sesión para registrar un café.' });
  }
  const { id, name, producer, altitude, variety, process, roaster, roaster_notes, dose_weight, total_doses, origin, roast_level, roast_date, freeze_date, sca_score, storage_type, total_weight_g, is_public } = req.body;
  if (!id || !name) {
    return res.status(400).json({ error: 'Faltan campos obligatorios (nombre del café)' });
  }
  const safeProducer = (producer && String(producer).trim()) || (roaster && String(roaster).trim()) || (origin && String(origin).trim()) || 'Especialidad';
  const storageType = storage_type === 'bag' ? 'bag' : 'tubes';
  const isPublicFlag = (is_public === 0 || is_public === false || is_public === '0' || is_public === 'false') ? 0 : 1;
  const shareToken = crypto.randomBytes(12).toString('hex');
  const doseWeightNum = parseFloat(dose_weight) || (storageType === 'bag' ? 18.0 : 20.0);
  let totalDosesNum = parseInt(total_doses, 10);
  let totalWeightGNum = parseFloat(total_weight_g);

  if (storageType === 'bag') {
    if (!totalWeightGNum || totalWeightGNum <= 0) {
      totalWeightGNum = 250.0; // Standard specialty bag default
    }
    if (isNaN(totalDosesNum) || totalDosesNum <= 0) {
      totalDosesNum = Math.max(1, Math.round(totalWeightGNum / doseWeightNum));
    }
  } else {
    if (isNaN(totalDosesNum) || totalDosesNum <= 0) {
      totalDosesNum = 12;
    }
    if (isNaN(totalWeightGNum) || totalWeightGNum <= 0) {
      totalWeightGNum = doseWeightNum * totalDosesNum;
    }
  }

  try {
    const db = await getDb();
    const userId = req.user.id;
    const scaScoreNum = (sca_score !== undefined && sca_score !== null && sca_score !== '' && !isNaN(parseFloat(sca_score))) ? parseFloat(sca_score) : null;

    let finalId = id;
    const existingBatch = await db.get('SELECT id FROM batches WHERE id = ?', finalId);
    if (existingBatch) {
      finalId = `${id}-${userId}-${Date.now().toString(36).slice(-4)}`;
    }

    await db.run(
      `INSERT INTO batches (id, name, producer, altitude, variety, process, roaster, roaster_notes, dose_weight, total_doses, remaining_doses, origin, roast_level, roast_date, freeze_date, total_weight_g, remaining_weight_g, user_id, sca_score, storage_type, is_public, share_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [finalId, name, safeProducer, altitude, variety, process, roaster, roaster_notes, `${doseWeightNum.toFixed(1)}g`, totalDosesNum, totalDosesNum, origin, roast_level, roast_date, freeze_date, totalWeightGNum, totalWeightGNum, userId, scaScoreNum, storageType, isPublicFlag, shareToken]
    );
    res.status(201).json({ success: true, id: finalId, share_token: shareToken, is_public: isPublicFlag });
  } catch (err) {
    return sendServerError(res, 'batches/create', err, 'Error al crear el lote.');
  }
});

// Show or hide a coffee to people opening its link
app.patch('/api/batches/:id/visibility', requireAuth, async (req, res) => {
  const { is_public } = req.body || {};
  if (typeof is_public !== 'boolean') {
    return res.status(400).json({ error: 'Indica si el café es público o privado.' });
  }
  try {
    const db = await getDb();
    const batch = await db.get('SELECT user_id FROM batches WHERE id = ?', req.params.id);
    if (!batch) return res.status(404).json({ error: 'Lote no encontrado' });
    if (!await canAccessResource(db, req.user, batch.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede cambiar la privacidad de este café.' });
    }
    await db.run('UPDATE batches SET is_public = ? WHERE id = ?', [is_public ? 1 : 0, req.params.id]);
    res.json({ success: true, is_public: is_public ? 1 : 0 });
  } catch (err) {
    return sendServerError(res, 'batches/visibility', err, 'Error al cambiar la privacidad.');
  }
});

// Update doses or weight remaining (Subtract or Add/Undo)
app.patch('/api/batches/:id/doses', async (req, res) => {
  const { change, weight_change, preferred_rack_id, restore_slot } = req.body; // change: -1 / 1, or weight_change: e.g. -18.0
  const parsedWeightChange = weight_change !== undefined && weight_change !== null && weight_change !== ''
    ? parseFloat(weight_change)
    : NaN;
  if (change !== -1 && change !== 1 && !Number.isFinite(parsedWeightChange)) {
    return res.status(400).json({ error: 'Cambio inválido' });
  }
  try {
    const db = await getDb();
    const payload = await withTransaction(db, async () => {
      const batch = await db.get('SELECT * FROM batches WHERE id = ?', req.params.id);
      if (!batch) {
        throw new HttpError(404, 'Lote no encontrado');
      }

      if (!await canAccessResource(db, req.user, batch.user_id)) {
        throw new HttpError(403, 'Solo el propietario de este café puede modificar el inventario.');
      }

      const doseWeightNum = parseFloat(batch.dose_weight) || 18.0;
      const isBag = batch.storage_type === 'bag';
      const prevWeight = batch.remaining_weight_g !== null && batch.remaining_weight_g !== undefined
        ? batch.remaining_weight_g
        : (doseWeightNum * (batch.remaining_doses || 0));
      const prevDoses = batch.remaining_doses || 0;
      let newWeight = prevWeight;
      let newDoses = prevDoses;

      if (Number.isFinite(parsedWeightChange)) {
        newWeight = Math.max(0, Math.round((newWeight + parsedWeightChange) * 10) / 10);
        newDoses = Math.max(0, Math.round(newWeight / doseWeightNum));
      } else if (change === -1 || change === 1) {
        if (isBag) {
          const deltaW = change * doseWeightNum;
          newWeight = Math.max(0, Math.round((newWeight + deltaW) * 10) / 10);
          newDoses = Math.max(0, Math.round(newWeight / doseWeightNum));
        } else {
          newDoses = Math.max(0, Math.min(Math.max(batch.total_doses || 99, prevDoses + 1), newDoses + change));
          newWeight = Math.max(0, Math.round((newDoses * doseWeightNum) * 10) / 10);
        }
      }

      await db.run('UPDATE batches SET remaining_doses = ?, remaining_weight_g = ? WHERE id = ?', [newDoses, newWeight, req.params.id]);

      let freedSlots = [];
      if (!isBag && change === -1) {
        freedSlots = await reconcileRackSlotsForBatch(db, req.params.id, newDoses, batch.storage_type, {
          preferredRackId: preferred_rack_id || null,
          releaseAtLeast: 1
        });
      } else if (!isBag && change === 1 && restore_slot && restore_slot.rack_id && restore_slot.position) {
        const rack = await db.get('SELECT id, user_id FROM tube_racks WHERE id = ?', restore_slot.rack_id);
        const pos = parseInt(restore_slot.position, 10);
        if (rack && await canAccessResource(db, req.user, rack.user_id) && pos >= 1 && pos <= 6) {
          const existingSlot = await db.get(
            'SELECT id, batch_id FROM tube_rack_slots WHERE rack_id = ? AND position = ?',
            [rack.id, pos]
          );
          if (existingSlot && !existingSlot.batch_id) {
            await db.run(
              'UPDATE tube_rack_slots SET batch_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
              [req.params.id, existingSlot.id]
            );
          }
        }
      } else {
        freedSlots = await reconcileRackSlotsForBatch(db, req.params.id, newDoses, batch.storage_type);
      }

      const rack_slots = await getRackSlotsForBatch(db, req.params.id);
      return {
        success: true,
        remaining_doses: newDoses,
        remaining_weight_g: newWeight,
        previous_doses: prevDoses,
        previous_weight_g: prevWeight,
        actual_weight_delta: Math.round((newWeight - prevWeight) * 10) / 10,
        freed_slots: freedSlots,
        rack_slots
      };
    });

    res.json(payload);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'batches/doses', err, 'Error al actualizar el inventario del lote.');
  }
});

// Save brew recipe
app.post('/api/recipes', async (req, res) => {
  const { 
    batch_id, method, ratio, grind, temperature, brew_time, rating, notes, 
    sensory_balance, sensory_body, sensory_extraction,
    dose_in_g, dose_out_g, espresso_pressure, espresso_preinfusion,
    next_grind, next_temperature, grinder, brew_mode,
    skip_deduction, preferred_rack_id
  } = req.body;
  if (!batch_id || !method) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' });
  }
  try {
    const db = await getDb();
    
    // Fetch batch to get user_id, storage_type, and default dose weight if needed
    const batch = await db.get('SELECT * FROM batches WHERE id = ?', batch_id);
    if (!batch) {
      return res.status(404).json({ error: 'Lote no encontrado' });
    }

    if (!await canAccessResource(db, req.user, batch.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario de este café puede registrar extracciones.' });
    }

    const isBag = batch.storage_type === 'bag';
    const defaultDose = parseFloat(batch.dose_weight) || (isBag ? 18.0 : 20.0);
    const hasCustomDose = dose_in_g !== undefined && dose_in_g !== null && dose_in_g !== '';
    const doseInVal = hasCustomDose ? parseFloat(dose_in_g) : defaultDose;
    if (!Number.isFinite(doseInVal) || doseInVal <= 0) {
      return res.status(400).json({ error: 'La dosis de entrada (dose_in_g) debe ser un número mayor que 0.' });
    }
    const userId = req.user ? req.user.id : (batch.user_id || null);

    const { insertedRecipeId, freedSlots, updatedBatch, rack_slots } = await withTransaction(db, async () => {
      const freshBatch = await db.get('SELECT * FROM batches WHERE id = ?', batch_id);
      if (!freshBatch) {
        throw new HttpError(404, 'Lote no encontrado');
      }
      const currentWeight = freshBatch.remaining_weight_g !== null && freshBatch.remaining_weight_g !== undefined 
        ? freshBatch.remaining_weight_g 
        : (defaultDose * (freshBatch.remaining_doses || 0));
      const newWeight = skip_deduction
        ? currentWeight
        : Math.max(0, Math.round((currentWeight - doseInVal) * 10) / 10);
      const newDoses = skip_deduction
        ? (freshBatch.remaining_doses || 0)
        : (isBag
            ? Math.max(0, Math.round(newWeight / defaultDose))
            : Math.max(0, (freshBatch.remaining_doses || 0) - 1));

      const insertResult = await db.run(
        `INSERT INTO recipes (batch_id, method, ratio, grind, temperature, brew_time, rating, notes, sensory_balance, sensory_body, sensory_extraction, dose_in_g, dose_out_g, espresso_pressure, espresso_preinfusion, user_id, next_grind, next_temperature, grinder, brew_mode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [batch_id, method, ratio, grind, temperature, brew_time, rating, notes, sensory_balance, sensory_body, sensory_extraction, doseInVal, dose_out_g, espresso_pressure, espresso_preinfusion, userId, next_grind || null, next_temperature || null, grinder || null, brew_mode || null]
      );
      const recipeId = insertResult ? insertResult.lastID : null;

      let freed = [];
      if (!skip_deduction) {
        await db.run(
          'UPDATE batches SET remaining_doses = ?, remaining_weight_g = ? WHERE id = ?',
          [newDoses, newWeight, batch_id]
        );
        freed = await reconcileRackSlotsForBatch(db, batch_id, newDoses, freshBatch.storage_type, {
          preferredRackId: preferred_rack_id || null,
          releaseAtLeast: isBag ? 0 : 1
        });
      }

      const nextBatch = await db.get('SELECT remaining_doses, remaining_weight_g FROM batches WHERE id = ?', batch_id);
      const nextSlots = await getRackSlotsForBatch(db, batch_id);
      return { insertedRecipeId: recipeId, freedSlots: freed, updatedBatch: nextBatch, rack_slots: nextSlots };
    });

    res.status(201).json({ 
      success: true, 
      recipe_id: insertedRecipeId,
      deducted: !skip_deduction,
      remaining_doses: updatedBatch ? updatedBatch.remaining_doses : 0, 
      remaining_weight_g: updatedBatch ? updatedBatch.remaining_weight_g : 0,
      freed_slots: freedSlots,
      rack_slots
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'recipes/create', err, 'Error al guardar la receta.');
  }
});

// Save a QuickBrew recipe directly to Bitácora (and optionally create an active bag in Cava)
app.post('/api/quick-recipes', async (req, res) => {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Debes iniciar sesión para guardar en tu bitácora.' });
  }
  const { batch_id, save_to_cava = false, bean = {}, recipe = {} } = req.body || {};
  if (!recipe || !recipe.method) {
    return res.status(400).json({ error: 'Falta el método de la receta rápida.' });
  }

  const hasCustomQuickDose = recipe.dose_in_g !== undefined && recipe.dose_in_g !== null && recipe.dose_in_g !== '';
  const doseInVal = hasCustomQuickDose ? parseFloat(recipe.dose_in_g) : 15.0;
  if (!Number.isFinite(doseInVal) || doseInVal <= 0) {
    return res.status(400).json({ error: 'La dosis de entrada (dose_in_g) debe ser un número mayor que 0.' });
  }

  try {
    const db = await getDb();
    const userId = req.user.id;
    const waterOutVal = parseFloat(recipe.dose_out_g || recipe.water_total_g) || null;
    const tempStr = typeof recipe.temperature === 'number'
      ? `${recipe.temperature}°C`
      : String(recipe.temperature || '93°C');

    let targetBatchId = null;
    if (batch_id) {
      const existing = await db.get('SELECT * FROM batches WHERE id = ?', batch_id);
      if (existing && await canAccessResource(db, req.user, existing.user_id)) {
        targetBatchId = existing.id;
      }
    }

    const insertedRecipeId = await withTransaction(db, async () => {
      if (!targetBatchId) {
        const cleanName = String(bean.name || 'Preparación Rápida').trim() || 'Preparación Rápida';
        const slugBase = cleanName
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'rapida';
        targetBatchId = `${save_to_cava ? '' : 'qb-'}${slugBase}-${userId}-${Date.now().toString(36).slice(-4)}`;

        const safeRoaster = String(bean.roaster || '').trim() || 'Tueste de especialidad';
        const safeProducer = String(bean.producer || '').trim() || safeRoaster || 'Especialidad';
        const rawNotes = String(bean.roaster_notes || '').trim();
        const formattedNotes = rawNotes && !rawNotes.includes('[Notas:') ? `[Notas: ${rawNotes}]` : rawNotes;
        const scaScoreNum = (bean.sca_score !== undefined && bean.sca_score !== null && bean.sca_score !== '' && !isNaN(parseFloat(bean.sca_score)))
          ? parseFloat(bean.sca_score)
          : null;

        const totalWeight = save_to_cava ? 250.0 : doseInVal;
        const remainingWeight = save_to_cava ? 250.0 : 0;
        const totalDoses = save_to_cava ? Math.max(1, Math.round(totalWeight / doseInVal)) : 1;
        const remainingDoses = save_to_cava ? totalDoses : 0;

        await db.run(
          `INSERT INTO batches (id, name, producer, altitude, variety, process, roaster, roaster_notes, dose_weight, total_doses, remaining_doses, origin, roast_level, roast_date, freeze_date, total_weight_g, remaining_weight_g, user_id, sca_score, storage_type, is_public)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetBatchId,
            cleanName,
            safeProducer,
            String(bean.altitude || '').trim(),
            String(bean.variety || '').trim(),
            String(bean.process || '').trim(),
            safeRoaster,
            formattedNotes,
            `${doseInVal.toFixed(1)}g`,
            totalDoses,
            remainingDoses,
            String(bean.origin || '').trim(),
            String(bean.roast_level || 'Medio').trim(),
            null,
            null,
            totalWeight,
            remainingWeight,
            userId,
            scaScoreNum,
            'bag',
            save_to_cava ? 1 : 0
          ]
        );
      }

      const insertResult = await db.run(
        `INSERT INTO recipes (batch_id, method, ratio, grind, temperature, brew_time, rating, notes, sensory_balance, sensory_body, sensory_extraction, dose_in_g, dose_out_g, espresso_pressure, espresso_preinfusion, user_id, next_grind, next_temperature, grinder, brew_mode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          targetBatchId,
          recipe.method,
          String(recipe.ratio || ''),
          String(recipe.grind || ''),
          tempStr,
          String(recipe.brew_time || ''),
          parseInt(recipe.rating, 10) || 5,
          String(recipe.notes || '').trim(),
          recipe.sensory_balance || null,
          recipe.sensory_body || null,
          recipe.sensory_extraction || null,
          doseInVal,
          waterOutVal,
          null,
          null,
          userId,
          recipe.next_grind || null,
          recipe.next_temperature || null,
          recipe.grinder || null,
          recipe.brew_mode || null
        ]
      );
      return insertResult.lastID;
    });

    res.status(201).json({
      success: true,
      batch_id: targetBatchId,
      recipe_id: insertedRecipeId,
      saved_to_cava: Boolean(save_to_cava)
    });
  } catch (err) {
    return sendServerError(res, 'quick-recipes/create', err, 'Error al guardar la receta rápida.');
  }
});

// Get recipe history (Scoped strictly to the authenticated user)
app.get('/api/recipes', async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.json([]);
    }
    const db = await getDb();
    let history;
    if (isOwnerUser(req.user)) {
      const ownerSql = getOwnerEmailsSqlClause('u');
      history = await db.all(`
        SELECT r.*, 
               b.name as batch_name, 
               b.variety as batch_variety,
               b.producer as batch_producer,
               b.altitude as batch_altitude,
               b.origin as batch_origin,
               b.roaster as batch_roaster,
               b.roast_level as batch_roast_level,
               b.roaster_notes as batch_roaster_notes,
               b.roast_date as batch_roast_date,
               b.process as batch_process,
               b.sca_score as batch_sca_score,
               b.dose_weight as batch_dose_weight
        FROM recipes r 
        JOIN batches b ON r.batch_id = b.id
        LEFT JOIN users u ON b.user_id = u.id
        WHERE b.user_id = ? OR r.user_id = ? OR b.user_id IS NULL OR ${ownerSql.clause}
        ORDER BY r.created_at DESC
      `, [req.user.id, req.user.id, ...ownerSql.params]);
    } else {
      history = await db.all(`
        SELECT r.*, 
               b.name as batch_name, 
               b.variety as batch_variety,
               b.producer as batch_producer,
               b.altitude as batch_altitude,
               b.origin as batch_origin,
               b.roaster as batch_roaster,
               b.roast_level as batch_roast_level,
               b.roaster_notes as batch_roaster_notes,
               b.roast_date as batch_roast_date,
               b.process as batch_process,
               b.sca_score as batch_sca_score,
               b.dose_weight as batch_dose_weight
        FROM recipes r 
        JOIN batches b ON r.batch_id = b.id
        WHERE b.user_id = ? OR r.user_id = ?
        ORDER BY r.created_at DESC
      `, [req.user.id, req.user.id]);
    }
    res.json(history);
  } catch (err) {
    return sendServerError(res, 'recipes/list', err, 'Error al cargar el historial.');
  }
});

// Update batch details
app.put('/api/batches/:id', async (req, res) => {
  const { name, producer, altitude, variety, process, roaster, roaster_notes, dose_weight, total_doses, remaining_doses, origin, roast_level, roast_date, freeze_date, sca_score, storage_type, total_weight_g, remaining_weight_g } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'El nombre del café es obligatorio' });
  }
  const parseDecimal = (val) => {
    if (val === undefined || val === null || val === '') return NaN;
    const num = parseFloat(String(val).replace(',', '.'));
    return Number.isFinite(num) ? num : NaN;
  };
  const parseIntStrict = (val) => {
    if (val === undefined || val === null || val === '') return NaN;
    const num = parseInt(String(val).trim(), 10);
    return Number.isFinite(num) ? num : NaN;
  };
  try {
    const db = await getDb();
    const current = await db.get('SELECT * FROM batches WHERE id = ?', req.params.id);
    if (!current) {
      return res.status(404).json({ error: 'Lote no encontrado' });
    }

    if (!await canAccessResource(db, req.user, current.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede editar este lote.' });
    }
    
    const safeProducer = (producer && String(producer).trim()) || current.producer || (roaster && String(roaster).trim()) || (origin && String(origin).trim()) || 'Especialidad';
    const storageType = storage_type === 'bag' ? 'bag' : (storage_type === 'tubes' ? 'tubes' : (current.storage_type || 'tubes'));
    const parsedDose = parseDecimal(dose_weight);
    const currentDose = parseDecimal(current.dose_weight);
    const doseWeightNum = Number.isFinite(parsedDose) && parsedDose > 0
      ? parsedDose
      : (Number.isFinite(currentDose) && currentDose > 0 ? currentDose : (storageType === 'bag' ? 18.0 : 20.0));

    const parsedTotalWeight = parseDecimal(total_weight_g);
    const parsedRemWeight = parseDecimal(remaining_weight_g);
    const parsedTotal = parseIntStrict(total_doses);
    const parsedRemaining = parseIntStrict(remaining_doses);

    let newTotalWeight;
    let newRemainingWeight;
    let newTotalDoses;
    let newRemaining;

    if (storageType === 'bag') {
      const currentTotalW = Number.isFinite(Number(current.total_weight_g)) && Number(current.total_weight_g) > 0
        ? Number(current.total_weight_g)
        : 250;
      newTotalWeight = Number.isFinite(parsedTotalWeight) && parsedTotalWeight > 0 ? parsedTotalWeight : currentTotalW;
      const currentRemW = current.remaining_weight_g !== null && current.remaining_weight_g !== undefined && Number.isFinite(Number(current.remaining_weight_g))
        ? Math.max(0, Number(current.remaining_weight_g))
        : newTotalWeight;
      newRemainingWeight = Number.isFinite(parsedRemWeight) && parsedRemWeight >= 0 ? parsedRemWeight : currentRemW;
      if (newRemainingWeight > newTotalWeight) {
        newTotalWeight = newRemainingWeight;
      }
      newTotalDoses = Math.max(1, Math.round(newTotalWeight / doseWeightNum));
      newRemaining = Math.max(0, Math.min(newTotalDoses, Math.round(newRemainingWeight / doseWeightNum)));
    } else {
      const currentTotal = Math.max(1, parseIntStrict(current.total_doses) || 12);
      const currentRem = Math.max(0, Number.isFinite(parseIntStrict(current.remaining_doses)) ? parseIntStrict(current.remaining_doses) : currentTotal);
      newTotalDoses = Number.isFinite(parsedTotal) && parsedTotal > 0 ? Math.min(999, parsedTotal) : currentTotal;

      if (Number.isFinite(parsedRemaining)) {
        newRemaining = Math.max(0, Math.min(999, parsedRemaining));
      } else if (current.storage_type === 'bag') {
        const refWeight = Number.isFinite(parsedRemWeight) && parsedRemWeight >= 0
          ? parsedRemWeight
          : Math.max(0, Number(current.remaining_weight_g) || 0);
        newRemaining = Math.min(newTotalDoses, Math.max(0, Math.round(refWeight / doseWeightNum)));
      } else if (newTotalDoses !== currentTotal) {
        const diff = newTotalDoses - currentTotal;
        newRemaining = Math.max(0, Math.min(newTotalDoses, currentRem + diff));
      } else {
        newRemaining = currentRem;
      }

      if (newRemaining > newTotalDoses) {
        newTotalDoses = newRemaining;
      }
      newTotalWeight = Number((doseWeightNum * newTotalDoses).toFixed(1));
      newRemainingWeight = Number((doseWeightNum * newRemaining).toFixed(1));
    }

    const parsedSca = parseDecimal(sca_score);
    const scaScoreNum = Number.isFinite(parsedSca) ? parsedSca : null;

    await db.run(
      `UPDATE batches 
       SET name = ?, producer = ?, altitude = ?, variety = ?, process = ?, roaster = ?, roaster_notes = ?, 
           dose_weight = ?, total_doses = ?, remaining_doses = ?, origin = ?, roast_level = ?, roast_date = ?, freeze_date = ?,
           total_weight_g = ?, remaining_weight_g = ?, sca_score = ?, storage_type = ?
       WHERE id = ?`,
      [name, safeProducer, altitude, variety, process, roaster, roaster_notes, `${doseWeightNum.toFixed(1)}g`, newTotalDoses, newRemaining, origin, roast_level, roast_date, freeze_date, newTotalWeight, newRemainingWeight, scaScoreNum, storageType, req.params.id]
    );
    await reconcileRackSlotsForBatch(db, req.params.id, newRemaining, storageType);
    res.json({
      success: true,
      total_doses: newTotalDoses,
      remaining_doses: newRemaining,
      total_weight_g: newTotalWeight,
      remaining_weight_g: newRemainingWeight
    });
  } catch (err) {
    return sendServerError(res, 'batches/update', err, 'Error al actualizar el lote.');
  }
});

// Update brew recipe
app.put('/api/recipes/:id', async (req, res) => {
  const {
    method, ratio, grind, temperature, brew_time, rating, notes,
    sensory_balance, sensory_body, sensory_extraction,
    dose_in_g, dose_out_g, espresso_pressure, espresso_preinfusion
  } = req.body;

  if (!method) {
    return res.status(400).json({ error: 'El método es obligatorio' });
  }

  const parseNum = (val) => (val !== undefined && val !== null && val !== '' && !isNaN(parseFloat(val))) ? parseFloat(val) : null;
  const parseRating = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const r = parseInt(val, 10);
    return (!isNaN(r) && r >= 1 && r <= 5) ? r : null;
  };

  try {
    const db = await getDb();
    const recipe = await db.get(
      'SELECT r.*, b.user_id FROM recipes r JOIN batches b ON r.batch_id = b.id WHERE r.id = ?',
      req.params.id
    );

    if (!recipe) {
      return res.status(404).json({ error: 'Receta no encontrada' });
    }

    if (!await canAccessResource(db, req.user, recipe.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede editar esta receta.' });
    }

    // La recomendación salió del ajuste y el sabor anotados: si cambian, ya no vale
    const same = (a, b) => String(a ?? '') === String(b ?? '');
    const keepsNext = same(method, recipe.method) && same(grind, recipe.grind)
      && same(temperature, recipe.temperature) && same(sensory_extraction, recipe.sensory_extraction);

    await db.run(
      `UPDATE recipes 
       SET method = ?, ratio = ?, grind = ?, temperature = ?, brew_time = ?, 
           rating = ?, notes = ?, sensory_balance = ?, sensory_body = ?, sensory_extraction = ?,
           dose_in_g = ?, dose_out_g = ?, espresso_pressure = ?, espresso_preinfusion = ?,
           next_grind = ?, next_temperature = ?, grinder = ?
       WHERE id = ?`,
      [
        method, ratio, grind, temperature, brew_time,
        parseRating(rating),
        notes, sensory_balance, sensory_body, sensory_extraction,
        parseNum(dose_in_g),
        parseNum(dose_out_g),
        parseNum(espresso_pressure),
        parseNum(espresso_preinfusion),
        keepsNext ? recipe.next_grind : null,
        keepsNext ? recipe.next_temperature : null,
        // '' marca una fila corregida a mano: su molienda es la usada (ver isOldGuideBrew)
        keepsNext ? recipe.grinder : (recipe.grinder || ''),
        req.params.id
      ]
    );

    const updatedRecipe = await db.get(`
      SELECT r.*, 
             b.name as batch_name, 
             b.variety as batch_variety,
             b.producer as batch_producer,
             b.altitude as batch_altitude,
             b.origin as batch_origin,
             b.roaster as batch_roaster,
             b.roast_level as batch_roast_level,
             b.roaster_notes as batch_roaster_notes,
             b.roast_date as batch_roast_date,
             b.process as batch_process
      FROM recipes r 
      JOIN batches b ON r.batch_id = b.id 
      WHERE r.id = ?
    `, req.params.id);

    res.json({ success: true, recipe: updatedRecipe });
  } catch (err) {
    return sendServerError(res, 'recipes/update', err, 'Error al actualizar la receta.');
  }
});

// Toggle official/favorite recipe for a batch (only one official per batch)
app.patch('/api/recipes/:id/favorite', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const recipe = await db.get(
      'SELECT r.id, r.batch_id, r.is_favorite, b.user_id FROM recipes r JOIN batches b ON r.batch_id = b.id WHERE r.id = ?',
      [req.params.id]
    );
    if (!recipe) {
      return res.status(404).json({ error: 'Receta no encontrada' });
    }
    if (!await canAccessResource(db, req.user, recipe.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede marcar una receta oficial en este lote.' });
    }
    const nextFav = req.body && req.body.is_favorite !== undefined
      ? (req.body.is_favorite ? 1 : 0)
      : (recipe.is_favorite ? 0 : 1);

    await withTransaction(db, async () => {
      if (nextFav === 1) {
        await db.run('UPDATE recipes SET is_favorite = 0 WHERE batch_id = ?', [recipe.batch_id]);
        await db.run('UPDATE recipes SET is_favorite = 1 WHERE id = ?', [recipe.id]);
      } else {
        await db.run('UPDATE recipes SET is_favorite = 0 WHERE id = ?', [recipe.id]);
      }
    });

    return res.json({
      success: true,
      id: recipe.id,
      batch_id: recipe.batch_id,
      is_favorite: nextFav
    });
  } catch (err) {
    return sendServerError(res, 'recipes/favorite', err, 'Error al actualizar la receta oficial.');
  }
});

// Delete recipe
app.delete('/api/recipes/:id', async (req, res) => {
  try {
    const db = await getDb();
    const recipe = await db.get('SELECT r.id, b.user_id FROM recipes r JOIN batches b ON r.batch_id = b.id WHERE r.id = ?', req.params.id);
    if (!recipe) {
      return res.status(404).json({ error: 'Receta no encontrada' });
    }
    if (!await canAccessResource(db, req.user, recipe.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede eliminar recetas de este lote.' });
    }
    await db.run('DELETE FROM recipes WHERE id = ?', req.params.id);
    res.json({ success: true });
  } catch (err) {
    return sendServerError(res, 'recipes/delete', err, 'Error al eliminar la receta.');
  }
});


// R10: Delete batch and its recipes
app.delete('/api/batches/:id', async (req, res) => {
  try {
    const db = await getDb();
    await withTransaction(db, async () => {
      const batch = await db.get('SELECT id, user_id FROM batches WHERE id = ?', req.params.id);
      if (!batch) {
        throw new HttpError(404, 'Lote no encontrado');
      }

      if (!await canAccessResource(db, req.user, batch.user_id)) {
        throw new HttpError(403, 'Solo el propietario puede eliminar este lote.');
      }

      await db.run('DELETE FROM recipes WHERE batch_id = ?', req.params.id);
      await db.run('DELETE FROM batches WHERE id = ?', req.params.id);
    });
    res.json({ success: true });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'batches/delete', err, 'Error al eliminar el lote.');
  }
});

// --- TUBE RACKS (PORTATUBOS 2X3) ENDPOINTS ---

// Helper: Ensure a rack has its 6 slots
async function ensureRackSlots(db, rackId) {
  const existingSlots = await db.all('SELECT position FROM tube_rack_slots WHERE rack_id = ?', rackId);
  const existingPositions = new Set(existingSlots.map(s => s.position));
  for (let pos = 1; pos <= 6; pos++) {
    if (!existingPositions.has(pos)) {
      await db.run(
        'INSERT OR IGNORE INTO tube_rack_slots (rack_id, position, batch_id) VALUES (?, ?, NULL)',
        [rackId, pos]
      );
    }
  }
}

// Get all tube racks with their 6 slots and joined batch info (Scoped strictly to the authenticated user)
app.get('/api/racks', async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.json([]);
    }
    const db = await getDb();
    let racks;
    if (isOwnerUser(req.user)) {
      const ownerSql = getOwnerEmailsSqlClause('u');
      racks = await db.all(
        `SELECT r.* FROM tube_racks r
         LEFT JOIN users u ON r.user_id = u.id
         WHERE r.user_id = ? OR r.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY r.order_index ASC, r.created_at ASC`,
        [req.user.id, ...ownerSql.params]
      );
    } else {
      racks = await db.all(
        'SELECT * FROM tube_racks WHERE user_id = ? ORDER BY order_index ASC, created_at ASC',
        [req.user.id]
      );
    }

    if (racks.length === 0) {
      return res.json([]);
    }

    const rackIds = racks.map(r => r.id);
    const placeholders = rackIds.map(() => '?').join(', ');
    const allSlots = await db.all(`
      SELECT 
        s.id, s.rack_id, s.position, s.batch_id, s.updated_at,
        b.name as batch_name, b.roaster, b.origin, b.process, b.variety,
        b.dose_weight, b.remaining_doses, b.total_doses, b.roast_date, b.freeze_date
      FROM tube_rack_slots s
      LEFT JOIN batches b ON s.batch_id = b.id
      WHERE s.rack_id IN (${placeholders})
      ORDER BY s.rack_id ASC, s.position ASC
    `, rackIds);

    const slotsByRack = new Map();
    for (const slot of allSlots) {
      if (!slotsByRack.has(slot.rack_id)) slotsByRack.set(slot.rack_id, []);
      slotsByRack.get(slot.rack_id).push(slot);
    }

    const racksWithSlots = racks.map(rack => ({
      ...rack,
      slots: slotsByRack.get(rack.id) || []
    }));

    res.json(racksWithSlots);
  } catch (err) {
    return sendServerError(res, 'racks/list', err, 'Error al cargar portatubos.');
  }
});

// Create new tube rack
app.post('/api/racks', async (req, res) => {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Debes iniciar sesión para crear un portatubos.' });
  }
  const { name } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'El nombre del portatubos es obligatorio.' });
  }
  try {
    const db = await getDb();
    const id = 'rack_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const userId = req.user.id;
    
    // Determine next order_index
    const maxOrder = await db.get(
      'SELECT MAX(order_index) as max_ord FROM tube_racks WHERE user_id = ?',
      [userId]
    );
    const nextOrder = (maxOrder && maxOrder.max_ord !== null ? maxOrder.max_ord : -1) + 1;

    await db.run(
      'INSERT INTO tube_racks (id, user_id, name, order_index) VALUES (?, ?, ?, ?)',
      [id, userId, name.trim(), nextOrder]
    );

    // Initialize the 6 slots (positions 1 to 6)
    for (let pos = 1; pos <= 6; pos++) {
      await db.run(
        'INSERT INTO tube_rack_slots (rack_id, position, batch_id) VALUES (?, ?, NULL)',
        [id, pos]
      );
    }

    const createdRack = await db.get('SELECT * FROM tube_racks WHERE id = ?', id);
    const slots = await db.all('SELECT * FROM tube_rack_slots WHERE rack_id = ? ORDER BY position ASC', id);

    res.status(201).json({ success: true, rack: { ...createdRack, slots } });
  } catch (err) {
    return sendServerError(res, 'racks/create', err, 'Error al crear el portatubos.');
  }
});

// Rename or reorder tube rack
app.put('/api/racks/:id', async (req, res) => {
  const { name, order_index } = req.body;
  try {
    const db = await getDb();
    const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
    if (!rack) {
      return res.status(404).json({ error: 'Portatubos no encontrado.' });
    }
    if (!await canAccessResource(db, req.user, rack.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede modificar este portatubos.' });
    }

    const updatedName = name !== undefined ? name.trim() : rack.name;
    const updatedOrder = order_index !== undefined ? parseInt(order_index) : rack.order_index;

    await db.run(
      'UPDATE tube_racks SET name = ?, order_index = ? WHERE id = ?',
      [updatedName, updatedOrder, req.params.id]
    );

    res.json({ success: true, id: req.params.id, name: updatedName, order_index: updatedOrder });
  } catch (err) {
    return sendServerError(res, 'racks/update', err, 'Error al actualizar el portatubos.');
  }
});

// Delete tube rack
app.delete('/api/racks/:id', async (req, res) => {
  try {
    const db = await getDb();
    const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
    if (!rack) {
      return res.status(404).json({ error: 'Portatubos no encontrado.' });
    }
    if (!await canAccessResource(db, req.user, rack.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede eliminar este portatubos.' });
    }

    await db.run('DELETE FROM tube_rack_slots WHERE rack_id = ?', req.params.id);
    await db.run('DELETE FROM tube_racks WHERE id = ?', req.params.id);

    res.json({ success: true });
  } catch (err) {
    return sendServerError(res, 'racks/delete', err, 'Error al eliminar el portatubos.');
  }
});

// Assign or unassign batch to a specific slot (position 1..6)
app.put('/api/racks/:id/slots/:position', async (req, res) => {
  const position = parseInt(req.params.position);
  if (isNaN(position) || position < 1 || position > 6) {
    return res.status(400).json({ error: 'Posición inválida (debe ser entre 1 y 6).' });
  }
  const { batch_id } = req.body; // batch_id or null
  try {
    const db = await getDb();
    const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
    if (!rack) {
      return res.status(404).json({ error: 'Portatubos no encontrado.' });
    }
    if (!await canAccessResource(db, req.user, rack.user_id)) {
      return res.status(403).json({ error: 'No tienes permiso para editar este portatubos.' });
    }

    if (batch_id) {
      const batch = await db.get('SELECT id, user_id, remaining_doses, storage_type FROM batches WHERE id = ?', batch_id);
      if (!batch) {
        return res.status(404).json({ error: 'El lote seleccionado no existe.' });
      }
      if (!await canAccessResource(db, req.user, batch.user_id)) {
        return res.status(403).json({ error: 'No tienes permiso para usar este lote.' });
      }
      if (batch.storage_type === 'bag') {
        return res.status(400).json({ error: 'Los cafés guardados en bolsa no se asignan a portatubos. Cambia el formato a tubos si los dosificaste.' });
      }

      // Check how many slots already hold this batch (excluding current slot if it already had this batch)
      const assignedCountRow = await db.get(
        'SELECT COUNT(*) as count FROM tube_rack_slots WHERE batch_id = ? AND NOT (rack_id = ? AND position = ?)',
        [batch_id, req.params.id, position]
      );
      const assignedOtherSlots = assignedCountRow ? assignedCountRow.count : 0;
      const availableDoses = (batch.remaining_doses || 0) - assignedOtherSlots;

      if (availableDoses <= 0) {
        return res.status(400).json({ 
          error: `No quedan dosis disponibles de este café en inventario (${assignedOtherSlots} ya asignadas en portatubos).` 
        });
      }
    }

    await ensureRackSlots(db, rack.id);
    await db.run(
      'UPDATE tube_rack_slots SET batch_id = ?, updated_at = CURRENT_TIMESTAMP WHERE rack_id = ? AND position = ?',
      [batch_id || null, req.params.id, position]
    );

    const updatedSlot = await db.get(`
      SELECT 
        s.id, s.rack_id, s.position, s.batch_id, s.updated_at,
        b.name as batch_name, b.roaster, b.origin, b.process, b.variety,
        b.dose_weight, b.remaining_doses, b.total_doses, b.roast_date, b.freeze_date
      FROM tube_rack_slots s
      LEFT JOIN batches b ON s.batch_id = b.id
      WHERE s.rack_id = ? AND s.position = ?
    `, [req.params.id, position]);

    res.json({ success: true, slot: updatedSlot });
  } catch (err) {
    return sendServerError(res, 'racks/assign-slot', err, 'Error al actualizar la ranura.');
  }
});

// Sync a batch's assigned tube rack slots across all user racks in a single transaction
app.put('/api/batches/:id/rack-slots', async (req, res) => {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Debes iniciar sesión para asignar tubos.' });
  }
  const rawSlots = Array.isArray(req.body?.slots) ? req.body.slots : null;
  if (!rawSlots) {
    return res.status(400).json({ error: 'Formato inválido: se esperaba una lista de ranuras.' });
  }
  try {
    const db = await getDb();
    const batch = await db.get('SELECT * FROM batches WHERE id = ?', req.params.id);
    if (!batch) {
      return res.status(404).json({ error: 'Lote no encontrado.' });
    }
    if (!await canAccessResource(db, req.user, batch.user_id)) {
      return res.status(403).json({ error: 'Solo el propietario puede ubicar este café en portatubos.' });
    }
    if (batch.storage_type === 'bag') {
      return res.status(400).json({ error: 'Los cafés en bolsa no se asignan a portatubos.' });
    }

    // Deduplicate and validate requested slots
    const uniqueMap = new Map();
    for (const item of rawSlots) {
      const rackId = item && item.rack_id ? String(item.rack_id) : '';
      const pos = parseInt(item && item.position, 10);
      if (!rackId || isNaN(pos) || pos < 1 || pos > 6) {
        return res.status(400).json({ error: 'Posición de tubo inválida (debe ser entre 1 y 6).' });
      }
      uniqueMap.set(`${rackId}::${pos}`, { rack_id: rackId, position: pos });
    }
    const desiredSlots = Array.from(uniqueMap.values());
    const maxDoses = Math.max(0, parseInt(batch.remaining_doses, 10) || 0);
    if (desiredSlots.length > maxDoses) {
      return res.status(400).json({
        error: `Solo tienes ${maxDoses} ${maxDoses === 1 ? 'tubo disponible' : 'tubos disponibles'} en inventario para este lote.`
      });
    }

    // Verify ownership of all referenced racks and check for conflicts with other batches
    const rackIds = [...new Set(desiredSlots.map(s => s.rack_id))];
    for (const rackId of rackIds) {
      const rack = await db.get('SELECT id, user_id, name FROM tube_racks WHERE id = ?', rackId);
      if (!rack) {
        return res.status(404).json({ error: 'Uno de los portatubos seleccionados no existe.' });
      }
      if (!await canAccessResource(db, req.user, rack.user_id)) {
        return res.status(403).json({ error: `No tienes permiso para modificar "${rack.name}".` });
      }
      await ensureRackSlots(db, rack.id);
    }

    await withTransaction(db, async () => {
      for (const s of desiredSlots) {
        const existing = await db.get(
          'SELECT batch_id FROM tube_rack_slots WHERE rack_id = ? AND position = ?',
          [s.rack_id, s.position]
        );
        if (existing && existing.batch_id && existing.batch_id !== req.params.id) {
          throw new HttpError(409, `La ranura #${String(s.position).padStart(2, '0')} ya está ocupada por otro café.`);
        }
      }

      // Clear current assignments for this batch
      await db.run(
        'UPDATE tube_rack_slots SET batch_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE batch_id = ?',
        [req.params.id]
      );
      // Apply desired assignments
      for (const s of desiredSlots) {
        await db.run(
          'UPDATE tube_rack_slots SET batch_id = ?, updated_at = CURRENT_TIMESTAMP WHERE rack_id = ? AND position = ?',
          [req.params.id, s.rack_id, s.position]
        );
      }
    });

    const rack_slots = await getRackSlotsForBatch(db, req.params.id);
    res.json({ success: true, rack_slots });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'batches/rack-slots', err, 'Error al sincronizar ranuras de portatubos.');
  }
});

// Bulk fill rack slots with a batch (supports optional exact `count` & preferred `start_position`)
app.post('/api/racks/:id/fill', async (req, res) => {
  const { batch_id, only_empty, count, start_position } = req.body;
  if (!batch_id) {
    return res.status(400).json({ error: 'Debe especificar el lote para llenar el rack.' });
  }
  try {
    const db = await getDb();
    const { slots, filled_count } = await withTransaction(db, async () => {
      const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
      if (!rack) {
        throw new HttpError(404, 'Portatubos no encontrado.');
      }
      if (!await canAccessResource(db, req.user, rack.user_id)) {
        throw new HttpError(403, 'No tienes permiso para editar este portatubos.');
      }

      const batch = await db.get('SELECT id, user_id, remaining_doses, storage_type FROM batches WHERE id = ?', batch_id);
      if (!batch) {
        throw new HttpError(404, 'El lote seleccionado no existe.');
      }
      if (!await canAccessResource(db, req.user, batch.user_id)) {
        throw new HttpError(403, 'No tienes permiso para usar este lote.');
      }
      if (batch.storage_type === 'bag') {
        throw new HttpError(400, 'Los cafés guardados en bolsa no se asignan a portatubos. Cambia el formato a tubos si los dosificaste.');
      }

      // Count how many slots in ALL racks already hold this batch
      const assignedCountRow = await db.get(
        'SELECT COUNT(*) as count FROM tube_rack_slots WHERE batch_id = ?',
        [batch_id]
      );
      const currentlyAssigned = assignedCountRow ? assignedCountRow.count : 0;
      const availableDoses = Math.max(0, (batch.remaining_doses || 0) - currentlyAssigned);

      if (availableDoses <= 0) {
        throw new HttpError(
          400,
          `No quedan dosis disponibles de este café para asignar (${currentlyAssigned} ya asignadas en portatubos).`
        );
      }

      await ensureRackSlots(db, rack.id);

      // Find slots in target rack
      const targetSlots = await db.all(
        only_empty === false
          ? 'SELECT id, position, batch_id FROM tube_rack_slots WHERE rack_id = ? ORDER BY position ASC'
          : 'SELECT id, position, batch_id FROM tube_rack_slots WHERE rack_id = ? AND batch_id IS NULL ORDER BY position ASC',
        [req.params.id]
      );

      const startPos = parseInt(start_position, 10);
      if (!isNaN(startPos) && startPos >= 1 && startPos <= 6) {
        const idx = targetSlots.findIndex(s => s.position === startPos);
        if (idx > 0) {
          const [picked] = targetSlots.splice(idx, 1);
          targetSlots.unshift(picked);
        }
      }

      const requestedCount = count !== undefined && count !== null ? parseInt(count, 10) : null;
      const maxToFill = (requestedCount && requestedCount > 0)
        ? Math.min(availableDoses, requestedCount)
        : availableDoses;

      const slotsToFill = targetSlots.slice(0, maxToFill);
      if (only_empty === false) {
        const conflictingSlot = slotsToFill.find(s => s.batch_id && s.batch_id !== batch_id);
        if (conflictingSlot) {
          throw new HttpError(
            409,
            `La ranura #${String(conflictingSlot.position).padStart(2, '0')} ya está ocupada por otro café. Vacía el portatubos o usa solo ranuras libres.`
          );
        }
      }

      for (const s of slotsToFill) {
        await db.run(
          'UPDATE tube_rack_slots SET batch_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [batch_id, s.id]
        );
      }

      const updatedSlots = await db.all(`
        SELECT 
          s.id, s.rack_id, s.position, s.batch_id, s.updated_at,
          b.name as batch_name, b.roaster, b.origin, b.process, b.variety,
          b.dose_weight, b.remaining_doses, b.total_doses, b.roast_date, b.freeze_date
        FROM tube_rack_slots s
        LEFT JOIN batches b ON s.batch_id = b.id
        WHERE s.rack_id = ?
        ORDER BY s.position ASC
      `, [req.params.id]);

      return { slots: updatedSlots, filled_count: slotsToFill.length };
    });

    res.json({ success: true, slots, filled_count });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'racks/fill', err, 'Error al llenar el portatubos.');
  }
});

// Empty all slots in a rack
app.post('/api/racks/:id/empty', async (req, res) => {
  try {
    const db = await getDb();
    const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
    if (!rack) {
      return res.status(404).json({ error: 'Portatubos no encontrado.' });
    }
    if (!await canAccessResource(db, req.user, rack.user_id)) {
      return res.status(403).json({ error: 'No tienes permiso para editar este portatubos.' });
    }

    await db.run('UPDATE tube_rack_slots SET batch_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE rack_id = ?', req.params.id);
    res.json({ success: true });
  } catch (err) {
    return sendServerError(res, 'racks/empty', err, 'Error al vaciar el portatubos.');
  }
});

// Consume a tube: atomically empty slot and decrement batch doses/weight
app.post('/api/racks/:id/slots/:position/consume', async (req, res) => {
  const position = parseInt(req.params.position);
  if (isNaN(position) || position < 1 || position > 6) {
    return res.status(400).json({ error: 'Posición inválida (debe ser entre 1 y 6).' });
  }
  try {
    const db = await getDb();
    const result = await withTransaction(db, async () => {
      const rack = await db.get('SELECT * FROM tube_racks WHERE id = ?', req.params.id);
      if (!rack) {
        throw new HttpError(404, 'Portatubos no encontrado.');
      }
      if (!await canAccessResource(db, req.user, rack.user_id)) {
        throw new HttpError(403, 'No tienes permiso para modificar este portatubos.');
      }

      const slot = await db.get('SELECT * FROM tube_rack_slots WHERE rack_id = ? AND position = ?', [req.params.id, position]);
      if (!slot || !slot.batch_id) {
        throw new HttpError(400, 'La ranura seleccionada está vacía.');
      }

      const batch = await db.get('SELECT * FROM batches WHERE id = ?', slot.batch_id);
      if (!batch) {
        // Clear dangling slot and commit cleanup
        await db.run('UPDATE tube_rack_slots SET batch_id = NULL WHERE id = ?', slot.id);
        return { dangling: true };
      }

      if (!await canAccessResource(db, req.user, batch.user_id)) {
        throw new HttpError(403, 'No tienes permiso para consumir dosis de este lote.');
      }

      if ((batch.remaining_doses || 0) <= 0) {
        throw new HttpError(400, 'No quedan dosis disponibles en este lote.');
      }

      // Decrement dose & weight
      const newDoses = Math.max(0, (batch.remaining_doses || 0) - 1);
      const doseWeight = parseFloat(batch.dose_weight) || 20.0;
      const currentWeight = batch.remaining_weight_g !== null && batch.remaining_weight_g !== undefined 
        ? batch.remaining_weight_g 
        : (batch.total_weight_g || (doseWeight * batch.total_doses));
      const newWeight = Math.max(0, Math.round((currentWeight - doseWeight) * 10) / 10);

      await db.run('UPDATE batches SET remaining_doses = ?, remaining_weight_g = ? WHERE id = ?', [newDoses, newWeight, batch.id]);
      await db.run('UPDATE tube_rack_slots SET batch_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?', slot.id);

      const updatedBatch = await db.get('SELECT * FROM batches WHERE id = ?', batch.id);
      return { dangling: false, updatedBatch };
    });

    if (result.dangling) {
      return res.status(404).json({ error: 'El lote asignado a esta ranura no existe.' });
    }

    res.json({
      success: true,
      position,
      consumed_batch: result.updatedBatch
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    return sendServerError(res, 'racks/consume', err, 'Error al consumir el tubo.');
  }
});

// JSON Backup: Export all database tables
app.get('/api/backup/export', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    let batches, recipes, tube_racks, tube_rack_slots;
    if (isOwnerUser(req.user)) {
      const ownerSql = getOwnerEmailsSqlClause('u');
      batches = await db.all(
        `SELECT b.* FROM batches b 
         LEFT JOIN users u ON b.user_id = u.id 
         WHERE b.user_id = ? OR b.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY b.created_at DESC`,
        [req.user.id, ...ownerSql.params]
      );
      recipes = await db.all(
        `SELECT r.* FROM recipes r 
         JOIN batches b ON r.batch_id = b.id 
         LEFT JOIN users u ON b.user_id = u.id 
         WHERE b.user_id = ? OR b.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY r.created_at DESC`,
        [req.user.id, ...ownerSql.params]
      );
      tube_racks = await db.all(
        `SELECT tr.* FROM tube_racks tr
         LEFT JOIN users u ON tr.user_id = u.id
         WHERE tr.user_id = ? OR tr.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY tr.order_index ASC`,
        [req.user.id, ...ownerSql.params]
      );
      tube_rack_slots = await db.all(
        `SELECT trs.* FROM tube_rack_slots trs
         JOIN tube_racks tr ON trs.rack_id = tr.id
         LEFT JOIN users u ON tr.user_id = u.id
         WHERE tr.user_id = ? OR tr.user_id IS NULL OR ${ownerSql.clause}
         ORDER BY trs.position ASC`,
        [req.user.id, ...ownerSql.params]
      );
    } else {
      batches = await db.all('SELECT * FROM batches WHERE user_id = ?', [req.user.id]);
      recipes = await db.all(
        'SELECT r.* FROM recipes r JOIN batches b ON r.batch_id = b.id WHERE b.user_id = ?',
        [req.user.id]
      );
      tube_racks = await db.all('SELECT * FROM tube_racks WHERE user_id = ? ORDER BY order_index ASC', [req.user.id]);
      tube_rack_slots = await db.all(
        'SELECT trs.* FROM tube_rack_slots trs JOIN tube_racks tr ON trs.rack_id = tr.id WHERE tr.user_id = ? ORDER BY trs.position ASC',
        [req.user.id]
      );
    }
    const user_preferences = await db.all('SELECT * FROM user_preferences WHERE user_id = ?', [req.user.id]);
    res.json({ success: true, batches, recipes, tube_racks, tube_rack_slots, user_preferences });
  } catch (err) {
    return sendServerError(res, 'backup/export', err, 'Error al exportar respaldo.');
  }
});

// CSV Export: Export all recipes joined with batch information
app.get('/api/backup/export/csv', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    let rows;
    if (isOwnerUser(req.user)) {
      const ownerSql = getOwnerEmailsSqlClause('u');
      rows = await db.all(`
        SELECT 
          r.id, r.created_at, b.name as batch_name, b.roaster, b.origin, b.variety, b.process,
          r.method, r.ratio, r.grind, r.temperature, r.brew_time, r.sensory_balance, r.sensory_body,
          r.sensory_extraction, r.dose_in_g, r.dose_out_g, r.notes
        FROM recipes r
        JOIN batches b ON r.batch_id = b.id
        LEFT JOIN users u ON b.user_id = u.id
        WHERE b.user_id = ? OR b.user_id IS NULL OR ${ownerSql.clause}
        ORDER BY r.created_at DESC
      `, [req.user.id, ...ownerSql.params]);
    } else {
      rows = await db.all(`
        SELECT 
          r.id, r.created_at, b.name as batch_name, b.roaster, b.origin, b.variety, b.process,
          r.method, r.ratio, r.grind, r.temperature, r.brew_time, r.sensory_balance, r.sensory_body,
          r.sensory_extraction, r.dose_in_g, r.dose_out_g, r.notes
        FROM recipes r
        JOIN batches b ON r.batch_id = b.id
        WHERE b.user_id = ?
        ORDER BY r.created_at DESC
      `, [req.user.id]);
    }

    const headers = [
      'ID', 'Fecha', 'Lote', 'Tostador', 'Origen', 'Variedad', 'Proceso',
      'Método', 'Ratio', 'Molienda (J-Max)', 'Temperatura', 'Tiempo Extracción',
      'Balance', 'Cuerpo', 'Resultado Sensorial', 'Dosis Entrada (g)', 'Dosis Salida (g)', 'Notas de Cata'
    ];

    const escapeCsv = (str) => {
      if (str === null || str === undefined) return '""';
      let cleanStr = String(str);
      if (/^[=+\-@\t\r]/.test(cleanStr)) {
        cleanStr = `'${cleanStr}`;
      }
      cleanStr = cleanStr.replace(/"/g, '""');
      return `"${cleanStr}"`;
    };

    let csvContent = '\uFEFF'; // UTF-8 BOM para compatibilidad con Excel
    csvContent += headers.map(escapeCsv).join(',') + '\n';

    rows.forEach(r => {
      const rowData = [
        r.id, r.created_at, r.batch_name, r.roaster, r.origin, r.variety, r.process,
        r.method, r.ratio, r.grind, r.temperature, r.brew_time, r.sensory_balance, r.sensory_body,
        r.sensory_extraction, r.dose_in_g, r.dose_out_g, r.notes
      ];
      csvContent += rowData.map(escapeCsv).join(',') + '\n';
    });

    const filename = `beantag_bitacora_${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (err) {
    return sendServerError(res, 'backup/export-csv', err, 'Error al exportar CSV.');
  }
});

// JSON Backup: Import (replace or merge) database tables
app.post('/api/backup/import', requireAuth, async (req, res) => {
  const { batches, recipes, tube_racks, tube_rack_slots, user_preferences, mode = 'replace' } = req.body;
  if (!Array.isArray(batches) || !Array.isArray(recipes) || !['replace', 'merge'].includes(mode)) {
    return res.status(400).json({ error: 'Formato de backup inválido' });
  }
  const userId = req.user.id;
  try {
    const db = await getDb();
    const skipped = await withTransaction(db, async () => {
      if (mode === 'replace') {
        // Only wipe the caller's own data, never other users'
        await db.run('DELETE FROM tube_rack_slots WHERE rack_id IN (SELECT id FROM tube_racks WHERE user_id = ?)', [userId]);
        await db.run('DELETE FROM tube_racks WHERE user_id = ?', [userId]);
        await db.run('DELETE FROM recipes WHERE batch_id IN (SELECT id FROM batches WHERE user_id = ?)', [userId]);
        await db.run('DELETE FROM batches WHERE user_id = ?', [userId]);
      }

      const verb = mode === 'merge' ? 'INSERT OR IGNORE' : 'INSERT';
      const insertBatchSql = `${verb} INTO batches (id, name, producer, altitude, variety, process, roaster, roaster_notes, dose_weight, total_doses, remaining_doses, origin, roast_level, roast_date, freeze_date, total_weight_g, remaining_weight_g, sca_score, storage_type, is_public, share_token, created_at, user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      for (const b of batches) {
        await db.run(insertBatchSql, [
          b.id, b.name, b.producer || 'Especialidad', b.altitude, b.variety, b.process, b.roaster, b.roaster_notes,
          b.dose_weight, b.total_doses, b.remaining_doses, b.origin, b.roast_level, b.roast_date, b.freeze_date,
          b.total_weight_g !== undefined ? b.total_weight_g : 0,
          b.remaining_weight_g !== undefined ? b.remaining_weight_g : 0,
          b.sca_score !== undefined && b.sca_score !== null && !isNaN(parseFloat(b.sca_score)) ? parseFloat(b.sca_score) : null,
          b.storage_type === 'bag' ? 'bag' : 'tubes',
          // Los respaldos antiguos traen las preparaciones rápidas (qb-) como públicas
          (b.is_public === 0 || String(b.id).startsWith('qb-')) ? 0 : 1,
          b.share_token || null,
          b.created_at,
          userId
        ]);
      }

      // Recipes may only attach to batches owned by the caller
      const ownedRows = await db.all('SELECT id FROM batches WHERE user_id = ?', [userId]);
      const owned = new Set(ownedRows.map(r => String(r.id)));

      const insertRecipeSql = `${verb} INTO recipes (id, batch_id, method, ratio, grind, temperature, brew_time, rating, notes, sensory_balance, sensory_body, sensory_extraction, dose_in_g, dose_out_g, espresso_pressure, espresso_preinfusion, is_favorite, created_at, user_id, next_grind, next_temperature, grinder, brew_mode)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      let skipped = 0;
      for (const r of recipes) {
        if (!owned.has(String(r.batch_id))) { skipped++; continue; }
        await db.run(insertRecipeSql, [
          r.id, r.batch_id, r.method, r.ratio, r.grind, r.temperature, r.brew_time, r.rating, r.notes,
          r.sensory_balance, r.sensory_body, r.sensory_extraction,
          r.dose_in_g, r.dose_out_g, r.espresso_pressure, r.espresso_preinfusion,
          r.is_favorite ? 1 : 0,
          r.created_at,
          userId,
          r.next_grind ?? null, r.next_temperature ?? null, r.grinder ?? null, r.brew_mode ?? null
        ]);
      }

      if (Array.isArray(tube_racks)) {
        const insertRackSql = `${verb} INTO tube_racks (id, user_id, name, order_index, created_at) VALUES (?, ?, ?, ?, ?)`;
        for (const rack of tube_racks) {
          await db.run(insertRackSql, [
            rack.id,
            userId,
            rack.name || 'Rack',
            rack.order_index !== undefined ? rack.order_index : 0,
            rack.created_at || new Date().toISOString()
          ]);
        }
      }

      if (Array.isArray(tube_rack_slots)) {
        const rackRows = await db.all('SELECT id FROM tube_racks WHERE user_id = ?', [userId]);
        const ownedRacks = new Set(rackRows.map(r => String(r.id)));
        const insertSlotSql = `${verb} INTO tube_rack_slots (id, rack_id, position, batch_id, updated_at) VALUES (?, ?, ?, ?, ?)`;
        for (const slot of tube_rack_slots) {
          if (!ownedRacks.has(String(slot.rack_id))) continue;
          const validBatchId = slot.batch_id && owned.has(String(slot.batch_id)) ? slot.batch_id : null;
          await db.run(insertSlotSql, [
            slot.id,
            slot.rack_id,
            slot.position,
            validBatchId,
            slot.updated_at || new Date().toISOString()
          ]);
        }
      }

      const prefsList = Array.isArray(user_preferences)
        ? user_preferences
        : (user_preferences && typeof user_preferences === 'object' ? [user_preferences] : []);
      if (prefsList.length > 0) {
        const pref = prefsList[0];
        await db.run(
          `INSERT INTO user_preferences (user_id, theme, default_grinder, water_profile, preferred_card_style, updated_at)
           VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id) DO UPDATE SET
             theme = COALESCE(excluded.theme, user_preferences.theme),
             default_grinder = COALESCE(excluded.default_grinder, user_preferences.default_grinder),
             water_profile = COALESCE(excluded.water_profile, user_preferences.water_profile),
             preferred_card_style = COALESCE(excluded.preferred_card_style, user_preferences.preferred_card_style),
             updated_at = CURRENT_TIMESTAMP`,
          [
            userId,
            pref.theme ?? null,
            pref.default_grinder ?? null,
            pref.water_profile ?? null,
            pref.preferred_card_style ?? null
          ]
        );
      }

      return skipped;
    });
    res.json({ success: true, skipped });
  } catch (err) {
    const conflict = /UNIQUE|PRIMARY KEY/i.test(err.message || '');
    res.status(conflict ? 409 : 500).json({
      error: conflict ? 'Conflicto de IDs con datos existentes. Usa el modo "merge".' : 'Error al importar el respaldo.'
    });
  }
});


// R7: PWA manifest
const sendManifest = (req, res) => {
  const manifestPath = path.join(__dirname, 'public', 'manifest.json');
  const contentType = 'application/manifest+json; charset=utf-8';
  if (fs.existsSync(manifestPath)) {
    return res.sendFile(manifestPath, { headers: { 'Content-Type': contentType } });
  }
  res.setHeader('Content-Type', contentType);
  return res.send(JSON.stringify({
    name: 'BeanTag',
    short_name: 'BeanTag',
    description: 'Bitácora y laboratorio de café de especialidad con NFC.',
    start_url: '/beantag/',
    scope: '/beantag/',
    display: 'standalone',
    background_color: '#EBF5F5',
    theme_color: '#EBF5F5',
    icons: [
      { src: 'logo-192.png', type: 'image/png', sizes: '192x192', purpose: 'any maskable' },
      { src: 'logo-512.png', type: 'image/png', sizes: '512x512', purpose: 'any maskable' },
      { src: 'logo.svg', type: 'image/svg+xml', sizes: 'any' }
    ]
  }));
};
app.get('/manifest.json', sendManifest);
app.get('/beantag/manifest.json', sendManifest);

// --- UNIFIED MULTI-PROVIDER AI DISPATCHER (GROQ & GEMINI) ---

const DAILY_AI_LIMITS = {
  auth: { recommend: 15, scan: 6, sommelier: 5, tune: 10, tts: 25 },
  anon: { recommend: 0, scan: 2, sommelier: 0, tune: 0, tts: 0 }
};

function getAiQuotaSubject(req) {
  if (req.user && req.user.id) return `user:${req.user.id}`;
  const rawIp = String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  return `ip:${rawIp || 'unknown'}`;
}

async function consumeDailyAiQuota(db, req, action, hasClientKey = false) {
  if (hasClientKey || isOwnerUser(req.user)) {
    return { allowed: true, bypassed: true, limit: Infinity, remaining: Infinity };
  }
  const tier = (req.user && req.user.id) ? DAILY_AI_LIMITS.auth : DAILY_AI_LIMITS.anon;
  const limit = Number(tier[action] ?? 0);
  if (limit <= 0) {
    return { allowed: false, limit: 0, remaining: 0, count: 0 };
  }
  const subjectKey = getAiQuotaSubject(req);
  const usageDate = new Date().toISOString().slice(0, 10);
  try {
    return await withTransaction(db, async () => {
      const existing = await db.get(
        'SELECT count FROM ai_usage_daily WHERE subject_key = ? AND action = ? AND usage_date = ?',
        [subjectKey, action, usageDate]
      );
      const current = Number(existing?.count || 0);
      if (current >= limit) {
        return { allowed: false, limit, remaining: 0, count: current };
      }
      await db.run(
        `INSERT INTO ai_usage_daily (subject_key, action, usage_date, count)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(subject_key, action, usage_date)
         DO UPDATE SET count = count + 1, updated_at = CURRENT_TIMESTAMP`,
        [subjectKey, action, usageDate]
      );
      return {
        allowed: true,
        limit,
        count: current + 1,
        remaining: Math.max(0, limit - (current + 1))
      };
    });
  } catch (err) {
    console.warn(`[AI Quota] Failed check for ${action}: ${err.message}`);
    return { allowed: true, bypassed: true, limit, remaining: limit };
  }
}

function sanitizeSommelierBatches(rawBatches) {
  if (!Array.isArray(rawBatches)) return [];
  const clip = (val, maxLen = 80) => {
    if (val === null || val === undefined) return '';
    return String(val).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
  };
  return rawBatches.slice(0, 20).map(b => ({
    id: clip(b?.id, 64),
    name: clip(b?.name, 80),
    producer: clip(b?.producer, 80),
    origin: clip(b?.origin, 80),
    variety: clip(b?.variety, 80),
    process: clip(b?.process, 80),
    altitude: clip(b?.altitude, 40),
    roast_level: clip(b?.roast_level, 40),
    roast_date: clip(b?.roast_date, 20),
    freeze_date: clip(b?.freeze_date, 20),
    remaining_doses: Number.isFinite(Number(b?.remaining_doses)) ? Number(b.remaining_doses) : 1,
    roaster_notes: clip(b?.roaster_notes, 120)
  }));
}

const aiRateLimit = createAiRateLimiter({ windowMs: 60 * 1000, max: 20 });
const aiScanRateLimit = createAiRateLimiter({ windowMs: 60 * 1000, max: 10 });
const aiTtsRateLimit = createAiRateLimiter({ windowMs: 60 * 1000, max: 40 });
const ttsCache = new Map();
const TTS_CACHE_MAX = 100;

// Deterministic LRU Recipe Cache (30 min TTL, max 300 entries) + Single-flight in-progress Map
const recipeCache = new Map();
const RECIPE_CACHE_MAX = 300;
const RECIPE_CACHE_TTL_MS = 30 * 60 * 1000;
const inFlightRecipes = new Map();

// Lightweight circuit breaker per provider (2 consecutive failures -> 45s cooldown)
const providerHealth = {
  groq: { failures: 0, openUntil: 0 },
  gemini: { failures: 0, openUntil: 0 }
};

function isProviderHealthy(name) {
  const st = providerHealth[name];
  if (!st) return true;
  if (st.openUntil > Date.now()) return false;
  if (st.openUntil > 0 && st.openUntil <= Date.now()) {
    st.openUntil = 0;
    st.failures = 0;
  }
  return true;
}

function recordProviderSuccess(name) {
  if (!providerHealth[name]) return;
  providerHealth[name].failures = 0;
  providerHealth[name].openUntil = 0;
}

function recordProviderFailure(name, err) {
  const st = providerHealth[name];
  if (!st) return;
  // Do not penalize server health for client-supplied bad key (401/403)
  if (err && (err.status === 401 || err.status === 403)) return;
  st.failures += 1;
  if (st.failures >= 2 || err?.status === 429) {
    st.openUntil = Date.now() + 45 * 1000;
  }
}

function buildRecipeCacheKey(userId, params) {
  const d = params.days_since_roast;
  const daysBucket = d === null || d === undefined ? 'none' : (d < 7 ? 'fresh' : d <= 28 ? 'peak' : d <= 45 ? 'mature' : 'aged');
  const burrFamily = (params.grinder === 'ode_gen2' || params.grinder === 'df54') ? 'flat' : 'conical';
  const recents = Array.isArray(params.recent_brews)
    ? params.recent_brews.map(r => `${r.method || ''}|${r.grind || ''}|${r.temperature || ''}|${r.next_grind || ''}|${r.next_temperature || ''}|${r.grinder || ''}|${r.sensory_extraction || ''}|${r.brew_time || ''}`).join(';')
    : '';
  const payload = JSON.stringify([
    recents ? (userId || 'anon') : 'shared',
    params.batch_name || '',
    params.origin || '',
    params.variety || '',
    params.process || '',
    params.altitude || '',
    params.roast_level || '',
    params.roaster_notes || '',
    params.is_frozen ? 1 : 0,
    daysBucket,
    params.method || '',
    params.dose_in_g || 0,
    params.target_water_g || 0,
    params.cup_style || 'balanced',
    params.brew_mode || 'hot',
    params.water_profile_id || 'soft',
    params.optimize_min_dose ? 1 : 0,
    params.cups || 1,
    params.chamber_max_g || 0,
    params.bypass_water_g || 0,
    burrFamily,
    recents
  ]);
  return crypto.createHash('sha1').update(payload).digest('hex').slice(0, 24);
}

function getCachedAiRecipe(key) {
  const entry = recipeCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > RECIPE_CACHE_TTL_MS) {
    recipeCache.delete(key);
    return null;
  }
  // Refresh LRU order
  recipeCache.delete(key);
  recipeCache.set(key, entry);
  return entry.data;
}

function setCachedAiRecipe(key, data) {
  if (!data || typeof data !== 'object') return;
  if (recipeCache.size >= RECIPE_CACHE_MAX) {
    const oldest = recipeCache.keys().next().value;
    if (oldest !== undefined) recipeCache.delete(oldest);
  }
  recipeCache.set(key, { ts: Date.now(), data });
}

function hasUsefulAiKeys(obj, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  if (Array.isArray(keys) && keys.includes('pours')) {
    const hasPours = Array.isArray(obj.pours) && obj.pours.length >= 1;
    const hasMicrons = Number.isFinite(Number(obj.grind_microns));
    const hasTemp = Number.isFinite(Number(obj.temperature));
    return hasPours && hasMicrons && hasTemp;
  }
  return keys.some((k) => {
    const v = obj[k];
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.trim().length > 0;
    return v !== undefined && v !== null;
  });
}

function cleanKeyValue(val) {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return '';
  return trimmed;
}

function getAiConfig(req) {
  const clientGroqKey = cleanKeyValue(req.headers['x-groq-key']) || cleanKeyValue(req.body?.groqKey);
  const clientGeminiKey = cleanKeyValue(req.headers['x-gemini-key']) || cleanKeyValue(req.body?.apiKey);
  const hasClientKey = Boolean(clientGroqKey || clientGeminiKey);
  const groqKey = clientGroqKey || cleanKeyValue(process.env.GROQ_API_KEY);
  const geminiKey = clientGeminiKey || cleanKeyValue(process.env.GEMINI_API_KEY);

  // Prefer Groq whenever a Groq API key is configured unless caller explicitly picks Gemini
  const rawProvider = cleanKeyValue(req.headers['x-ai-provider']) || cleanKeyValue(req.body?.provider) || (groqKey ? 'groq' : 'gemini');
  const provider = String(rawProvider || (groqKey ? 'groq' : 'gemini')).toLowerCase().trim();

  // Only honor arbitrary client model overrides when using client's own API key (or owner)
  const allowCustomModel = hasClientKey || isOwnerUser(req.user);
  let rawModel = allowCustomModel
    ? (cleanKeyValue(req.headers['x-ai-model']) || cleanKeyValue(provider === 'groq' ? req.headers['x-groq-model'] : req.headers['x-gemini-model']) || cleanKeyValue(req.body?.model))
    : '';
  let model;
  if (provider === 'groq') {
    if (!rawModel || String(rawModel).toLowerCase().includes('gemini')) {
      model = DEFAULT_GROQ_MODEL;
    } else {
      model = rawModel;
    }
  } else {
    if (!rawModel || String(rawModel).toLowerCase().includes('llama')) {
      model = DEFAULT_GEMINI_MODEL;
    } else {
      model = sanitizeModel(rawModel);
    }
  }

  const enableThinking = req.headers['x-gemini-thinking'] === 'true';

  return {
    provider,
    groqKey,
    geminiKey,
    hasClientKey,
    model,
    enableThinking
  };
}

// Public AI capability status (never exposes keys)
app.get('/api/ai/status', (req, res) => {
  const groqConfigured = Boolean(cleanKeyValue(process.env.GROQ_API_KEY));
  const geminiConfigured = Boolean(cleanKeyValue(process.env.GEMINI_API_KEY));
  res.json({
    provider: groqConfigured ? 'groq' : (geminiConfigured ? 'gemini' : 'offline'),
    groq_configured: groqConfigured,
    gemini_configured: geminiConfigured,
    default_model: DEFAULT_GROQ_MODEL,
    vision_model: 'qwen/qwen3.8-27b'
  });
});

/**
 * Resilient multi-provider AI call with hard latency budget (<=11s default),
 * circuit breaker per provider, and optional hedged secondary request for low P95.
 */
async function callAiWithCascade(promptOrContents, { provider, groqKey, geminiKey, model, enableThinking }, requiredKeys = null, opts = {}) {
  const budgetMs = Number(opts.budgetMs) > 0 ? Number(opts.budgetMs) : 11000;
  const hedgeAfterMs = opts.hedgeAfterMs !== undefined ? Number(opts.hedgeAfterMs) : 3200;
  const useRecipeSchema = Boolean(opts.useRecipeSchema);
  const deadlineMs = Date.now() + budgetMs;

  const providers = [];
  const makeEntry = (name) => {
    if (name === 'gemini' && geminiKey) {
      return {
        name: 'gemini',
        run: () => {
          const geminiModel = String(model || '').toLowerCase().includes('gemini') ? model : DEFAULT_GEMINI_MODEL;
          return callGeminiWithRetry(promptOrContents, geminiKey, geminiModel, enableThinking, null, {
            deadlineMs,
            maxOutputTokens: useRecipeSchema ? 950 : 1400,
            responseSchema: useRecipeSchema ? RECIPE_RESPONSE_SCHEMA : null
          });
        }
      };
    }
    if (name === 'groq' && groqKey) {
      return {
        name: 'groq',
        run: () => {
          const groqModel = (!model || String(model).toLowerCase().includes('gemini')) ? DEFAULT_GROQ_MODEL : model;
          return callGroqWithRetry(promptOrContents, groqKey, groqModel, false, null, null, {
            deadlineMs,
            maxCompletionTokens: useRecipeSchema ? 1000 : 1400
          });
        }
      };
    }
    return null;
  };

  const orderedNames = provider === 'groq' ? ['groq', 'gemini'] : ['gemini', 'groq'];
  for (const n of orderedNames) {
    const entry = makeEntry(n);
    if (entry) providers.push(entry);
  }
  if (providers.length === 0) return null;

  // Prefer healthy providers first (if all are tripped, try original order anyway)
  const healthy = providers.filter(p => isProviderHealthy(p.name));
  const queue = healthy.length > 0 ? [...healthy, ...providers.filter(p => !isProviderHealthy(p.name))] : providers;

  const invokeAndValidate = async (entry) => {
    const res = await entry.run();
    if (!res || (requiredKeys && !hasUsefulAiKeys(res, requiredKeys))) {
      throw new Error(`Respuesta IA vacía o incompleta (${entry.name})`);
    }
    recordProviderSuccess(entry.name);
    return res;
  };

  // Hedged parallel failover when 2 healthy providers exist & budget permits
  const canHedge = queue.length >= 2 && isProviderHealthy(queue[0].name) && isProviderHealthy(queue[1].name) && hedgeAfterMs > 0 && (deadlineMs - Date.now() > hedgeAfterMs + 1000);
  if (canHedge) {
    const [primary, secondary] = queue;
    let hedgeTimer = null;
    try {
      const primaryPromise = invokeAndValidate(primary).catch((err) => {
        recordProviderFailure(primary.name, err);
        throw err;
      });
      const secondaryPromise = new Promise((resolve, reject) => {
        let settled = false;
        primaryPromise.then(() => {
          settled = true;
          reject(new Error('Primary already resolved'));
        }, () => {
          // Primary failed early: launch secondary right away
          if (!settled && Date.now() < deadlineMs - 500) {
            settled = true;
            clearTimeout(hedgeTimer);
            invokeAndValidate(secondary).then(resolve, (err) => {
              recordProviderFailure(secondary.name, err);
              reject(err);
            });
          } else {
            reject(new Error('Budget exhausted before secondary'));
          }
        });
        hedgeTimer = setTimeout(() => {
          if (!settled && Date.now() < deadlineMs - 500) {
            settled = true;
            invokeAndValidate(secondary).then(resolve, (err) => {
              recordProviderFailure(secondary.name, err);
              reject(err);
            });
          } else if (!settled) {
            settled = true;
            reject(new Error('Hedge skipped due to deadline'));
          }
        }, hedgeAfterMs);
      });
      return await Promise.any([primaryPromise, secondaryPromise]);
    } catch (aggErr) {
      clearTimeout(hedgeTimer);
      const errors = Array.isArray(aggErr?.errors) ? aggErr.errors : [aggErr];
      const realErr = errors.find(e => e && e.message !== 'Primary already resolved') || errors[0];
      throw realErr || new Error('Fallaron todos los proveedores de IA');
    } finally {
      clearTimeout(hedgeTimer);
    }
  }

  let lastErr = null;
  for (const entry of queue) {
    if (Date.now() >= deadlineMs - 300) break;
    try {
      return await invokeAndValidate(entry);
    } catch (err) {
      recordProviderFailure(entry.name, err);
      lastErr = err;
      console.warn(`[AI Cascade] Provider ${entry.name} failed: ${err.message}`);
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

function getGeminiConfig(req) {
  const config = getAiConfig(req);
  const apiKey = config.geminiKey;
  const model = sanitizeModel(config.model);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const generationConfig = {
    responseMimeType: 'application/json'
  };

  if (config.enableThinking && model.includes('thinking')) {
    generationConfig.thinkingConfig = {
      thinkingBudget: 2048
    };
  }

  return { apiKey, model, url, generationConfig, enableThinking: config.enableThinking };
}

// 0a. Gemini AI Connection Diagnostic Probe Endpoint
app.post('/api/test-gemini', requireAuth, aiRateLimit, async (req, res) => {
  const clientKey = cleanKeyValue(req.headers['x-gemini-key']) || cleanKeyValue(req.body?.apiKey);
  if (!clientKey && !isOwnerUser(req.user)) {
    return res.status(403).json({ success: false, error: 'El diagnóstico usa la llave configurada o permisos de administrador.' });
  }
  const apiKey = clientKey || process.env.GEMINI_API_KEY;
  const requestedModel = req.headers['x-gemini-model'] || req.body?.model;

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    return res.status(400).json({ success: false, error: 'No se ingresó ninguna clave API de Gemini.' });
  }

  const model = sanitizeModel(requestedModel);
  try {
    const probePrompt = 'Responde exclusivamente con el JSON: {"status":"ok","echo":"barista_ok"}';
    const result = await callGeminiWithRetry(probePrompt, apiKey.trim(), model, false);
    return res.json({
      success: true,
      model: result._model || model,
      message: 'Conexión exitosa con Google Gemini AI 🧠'
    });
  } catch (err) {
    console.warn(`[Gemini Probe Failed] ${err.message}`);
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'Error al conectar con Google AI Studio'
    });
  }
});

// 0b. Groq AI Connection Diagnostic Probe Endpoint
app.post('/api/test-groq', requireAuth, aiRateLimit, async (req, res) => {
  const { groqKey, model, hasClientKey } = getAiConfig(req);
  if (!hasClientKey && !isOwnerUser(req.user)) {
    return res.status(403).json({ success: false, error: 'El diagnóstico usa tu llave personal o permisos de administrador.' });
  }

  if (!groqKey || typeof groqKey !== 'string' || groqKey.trim() === '') {
    return res.status(400).json({ success: false, error: 'No se ingresó ninguna clave API de Groq.' });
  }

  const targetModel = (model && !String(model).toLowerCase().includes('gemini')) ? model : DEFAULT_GROQ_MODEL;
  try {
    const probePrompt = 'Responde exclusivamente con el JSON: {"status":"ok","echo":"groq_barista_ok"}';
    const result = await callGroqWithRetry(probePrompt, groqKey.trim(), targetModel);
    return res.json({
      success: true,
      provider: 'groq',
      model: result._model || model || targetModel,
      message: '¡Conexión exitosa con Groq! ⚡'
    });
  } catch (err) {
    console.warn(`[Groq Probe Failed] ${err.message}`);
    return res.status(err.status || 400).json({
      success: false,
      error: err.message
    });
  }
});

// 1. AI Recommendation Endpoint (Unified Groq / Gemini + Offline Barista Engine Fallback)
app.post('/api/recommend-recipe', aiRateLimit, async (req, res) => {
  const { provider, groqKey, geminiKey, model, enableThinking } = getAiConfig(req);
  const body = req.body || {};
  const batchData = body.batch || {};

  const hasClientKey = Boolean(
    cleanKeyValue(req.headers['x-groq-key']) ||
    cleanKeyValue(body.groqKey) ||
    cleanKeyValue(req.headers['x-gemini-key']) ||
    cleanKeyValue(body.apiKey)
  );
  const isAuthenticated = Boolean(req.user && req.user.id);

  const origin = body.origin || batchData.origin || 'Origen Especialidad';
  const variety = body.variety || batchData.variety || 'Variedad Arábica';
  const process = body.process || batchData.process || 'Lavado';
  const altitude = body.altitude !== undefined ? body.altitude : (batchData.altitude || '1500m');
  const roast_level = body.roast_level || batchData.roast_level || 'Medio';
  const roaster_notes = body.roaster_notes || batchData.roaster_notes || batchData.notes || '';
  const roast_date = body.roast_date || batchData.roast_date || null;
  const freeze_date = body.freeze_date || batchData.freeze_date || null;
  const sca_score = body.sca_score !== undefined ? body.sca_score : batchData.sca_score;
  const producer = body.producer || batchData.producer || '';
  const batch_name = body.batch_name || batchData.name || 'Café de Especialidad';
  const targetMethod = String(body.method || 'V60 (Filtrado)');
  const optimizeMinDose = Boolean(body.optimize_min_dose);
  const targetWaterG = parseFloat(body.target_water_g) || null;
  const cupsCount = parseInt(body.cups, 10) || null;
  const dose = optimizeMinDose && targetWaterG
    ? Math.max(5, Math.round((targetWaterG / (/espresso/i.test(targetMethod) ? 2.2 : (/moka/i.test(targetMethod) ? 9.0 : 17.0))) * 2) / 2)
    : (parseFloat(body.dose_in_g) || 20.0);
  const grinderType = String(body.grinder || batchData.grinder || 'femobook').toLowerCase();

  const daysSinceRoast = calculateDaysSinceRoast(roast_date, freeze_date);
  const isFrozen = isFrozenBatch({ freeze_date });

  const batchIdForHistory = body.batch_id || batchData.id || null;
  const rawCupStyle = String(body.cup_style || 'balanced').toLowerCase().trim();
  const cupStyle = ['clarity', 'balanced', 'body'].includes(rawCupStyle) ? rawCupStyle : 'balanced';
  const brewMode = body.brew_mode === 'iced' && !String(targetMethod || '').toLowerCase().includes('espresso')
    ? 'iced'
    : 'hot';

  let waterProfileId = body.water_profile_id ? String(body.water_profile_id).trim() : null;
  if ((!waterProfileId || !VALID_WATER_PROFILES.has(waterProfileId)) && isAuthenticated) {
    try {
      const db = await getDb();
      const pref = await db.get('SELECT water_profile FROM user_preferences WHERE user_id = ?', [req.user.id]);
      if (pref?.water_profile && VALID_WATER_PROFILES.has(pref.water_profile)) {
        waterProfileId = pref.water_profile;
      }
    } catch (_) {}
  }
  waterProfileId = VALID_WATER_PROFILES.has(waterProfileId) ? waterProfileId : 'soft_purified';

  const getMethodFamilyFilter = (methodName) => {
    const m = String(methodName || '').toLowerCase();
    if (m.includes('pulsar')) return { clause: "LOWER(r.method) LIKE '%pulsar%'", params: [] };
    if (m.includes('switch')) return { clause: "LOWER(r.method) LIKE '%switch%'", params: [] };
    if (m.includes('kalita')) return { clause: "LOWER(r.method) LIKE '%kalita%'", params: [] };
    if (m.includes('origami')) return { clause: "LOWER(r.method) LIKE '%origami%'", params: [] };
    if (m.includes('aeropress go') || m.includes('aeropress_go')) return { clause: "LOWER(r.method) LIKE '%aeropress go%'", params: [] };
    if (m.includes('aeropress')) return { clause: "(LOWER(r.method) LIKE '%aeropress%' AND LOWER(r.method) NOT LIKE '%aeropress go%')", params: [] };
    if (m.includes('chemex')) return { clause: "LOWER(r.method) LIKE '%chemex%'", params: [] };
    if (m.includes('prensa') || m.includes('french')) return { clause: "(LOWER(r.method) LIKE '%prensa%' OR LOWER(r.method) LIKE '%french%')", params: [] };
    if (m.includes('espresso')) return { clause: "LOWER(r.method) LIKE '%espresso%'", params: [] };
    if (m.includes('v60')) return { clause: "LOWER(r.method) LIKE '%v60%'", params: [] };
    return { clause: 'LOWER(r.method) = ?', params: [m] };
  };

  let recentBrews = [];
  if (isAuthenticated) {
    try {
      const db = await getDb();
      const family = getMethodFamilyFilter(targetMethod);
      // Con hielo se muele mucho más fino: una taza fría no debe decidir la caliente, ni al revés
      const methodFilter = { clause: `${family.clause} AND COALESCE(r.brew_mode, 'hot') = ?`, params: [...family.params, brewMode] };
      const columns = 'r.method, r.grind, r.temperature, r.next_grind, r.next_temperature, r.grinder, r.brew_time, r.sensory_extraction, r.notes';
      if (batchIdForHistory) {
        const batchRow = await db.get('SELECT user_id FROM batches WHERE id = ?', [batchIdForHistory]);
        if (batchRow && await canAccessResource(db, req.user, batchRow.user_id)) {
          recentBrews = await db.all(
            `SELECT ${columns}
             FROM recipes r
             WHERE r.batch_id = ? AND ${methodFilter.clause}
             ORDER BY r.created_at DESC, r.id DESC LIMIT 3`,
            [batchIdForHistory, ...methodFilter.params]
          );
        }
      }
      // Preparar no conoce la ficha del café, pero sí su nombre
      const cleanName = String(batch_name).trim().toLowerCase();
      if (!batchIdForHistory && !['', 'café de especialidad', 'preparación rápida'].includes(cleanName)) {
        const mine = await db.all('SELECT id, name FROM batches WHERE user_id = ?', [req.user.id]);
        const ids = mine.filter(b => String(b.name || '').trim().toLowerCase() === cleanName).map(b => b.id);
        if (ids.length > 0) {
          recentBrews = await db.all(
            `SELECT ${columns}
             FROM recipes r
             WHERE r.batch_id IN (${ids.map(() => '?').join(',')}) AND ${methodFilter.clause}
             ORDER BY r.created_at DESC, r.id DESC LIMIT 3`,
            [...ids, ...methodFilter.params]
          );
        }
      }
      if (recentBrews.length === 0) {
        const palateRows = await db.all(
          `SELECT ${columns}
           FROM recipes r
           JOIN batches b ON r.batch_id = b.id
           WHERE (r.user_id = ? OR b.user_id = ?) AND ${methodFilter.clause}
           ORDER BY r.created_at DESC LIMIT 3`,
          [req.user.id, req.user.id, ...methodFilter.params]
        );
        recentBrews = palateRows.map(row => ({ ...row, isUserPalateFallback: true }));
      }
    } catch (_) {}
  }

  const recipeParams = {
    batch_name,
    origin,
    producer,
    variety,
    process,
    altitude,
    roast_level,
    roaster_notes,
    roast_date,
    freeze_date,
    sca_score,
    method: targetMethod,
    dose_in_g: dose,
    cup_style: cupStyle,
    brew_mode: brewMode,
    water_profile_id: waterProfileId,
    optimize_min_dose: optimizeMinDose,
    target_water_g: targetWaterG,
    cups: cupsCount,
    chamber_max_g: parseFloat(body.chamber_max_g) || null,
    bypass_water_g: parseFloat(body.bypass_water_g) || null,
    grinder: grinderType,
    grinder_mode: body.grinder_mode || null,
    recent_brews: recentBrews
  };

  const anchorRec = computeOfflineRecipe(recipeParams);
  const anchorMicrons = parseInt(String(anchorRec?.grind_microns || '').replace(/[^\d]/g, ''), 10);
  const anchorTemp = Number(anchorRec?.temperature);
  const normOpts = {
    exactWaterG: optimizeMinDose && targetWaterG ? targetWaterG : null,
    bypassWaterG: parseFloat(body.bypass_water_g) || null,
    anchorMicrons: Number.isFinite(anchorMicrons) && anchorMicrons > 0 ? anchorMicrons : null,
    anchorTemp: Number.isFinite(anchorTemp) ? anchorTemp : null,
    anchorExact: Boolean(anchorRec?._from_last_brew),
    roastLevel: roast_level,
    waterProfileId,
    brewMode
  };

  const hasKey = Boolean(groqKey || geminiKey);
  // Anonymous callers without their own API key get the deterministic offline engine without spending server keys
  if ((!isAuthenticated && !hasClientKey) || !hasKey) {
    const offlineRec = anchorRec;
    offlineRec.is_frozen = isFrozen;
    offlineRec.days_since_roast = daysSinceRoast;
    offlineRec._source = 'barista_fallback';
    const normalized = normalizeRecipe(offlineRec, targetMethod, dose, grinderType, normOpts);
    return res.json(normalized);
  }

  const reqStartMs = Date.now();
  const forceRefresh = Boolean(body.force_refresh);
  const cacheKey = buildRecipeCacheKey(req.user?.id, {
    ...recipeParams,
    is_frozen: isFrozen,
    days_since_roast: daysSinceRoast
  });

  const finalizeRecommendation = (recommendation, cacheState) => {
    const recipeToNormalize = recommendation ? { ...recommendation } : computeOfflineRecipe(recipeParams);
    if (recipeToNormalize) {
      recipeToNormalize.is_frozen = isFrozen;
      recipeToNormalize.days_since_roast = daysSinceRoast;
      recipeToNormalize.cup_style = cupStyle;
      recipeToNormalize._source = recommendation ? (recommendation._source || (provider === 'groq' ? 'groq' : 'gemini_ai')) : 'barista_fallback';
    }
    const aiDose = parseFloat(recommendation?.dose_in_g);
    const effectiveDose = (optimizeMinDose && aiDose > 0 && (!targetWaterG || isDrinkableRatio(targetMethod, targetWaterG, aiDose)))
      ? Math.round(aiDose * 10) / 10
      : dose;
    if (optimizeMinDose && targetWaterG && recipeToNormalize && !recipeToNormalize.water_total_g) {
      recipeToNormalize.water_total_g = targetWaterG;
    }
    const normalized = normalizeRecipe(recipeToNormalize, targetMethod, effectiveDose, grinderType, normOpts);
    if (normalized) {
      normalized.dose_in_g = effectiveDose;
      normalized.cup_style = cupStyle;
    }
    res.setHeader('X-Recipe-Cache', cacheState);
    console.log(
      `[AI Recipe] cache=${cacheState} provider=${normalized?._source || provider} model=${recommendation?._model || model} ms=${Date.now() - reqStartMs} fallback=${normalized?._source === 'barista_fallback'}`
    );
    return res.json(normalized);
  };

  if (!forceRefresh) {
    const cachedRaw = getCachedAiRecipe(cacheKey);
    if (cachedRaw) {
      return finalizeRecommendation(cachedRaw, 'HIT');
    }
  }

  let existingInflight = !forceRefresh ? inFlightRecipes.get(cacheKey) : null;
  if (!existingInflight) {
    try {
      const db = await getDb();
      const quota = await consumeDailyAiQuota(db, req, 'recommend', hasClientKey);
      if (!quota.allowed) {
        const quotaRec = { ...anchorRec, is_frozen: isFrozen, days_since_roast: daysSinceRoast, cup_style: cupStyle, _source: 'barista_fallback', _quota_exceeded: true };
        quotaRec.notes = `${quotaRec.notes} (Calculada con motor barista local — límite diario de IA alcanzado)`;
        res.setHeader('X-Recipe-Cache', 'QUOTA_FALLBACK');
        const normalized = normalizeRecipe(quotaRec, targetMethod, dose, grinderType, normOpts);
        if (normalized) {
          normalized._quota_exceeded = true;
          normalized.dose_in_g = dose;
          normalized.cup_style = cupStyle;
        }
        return res.json(normalized);
      }
    } catch (_) {}
  }

  const prompt = generateAiRecipePrompt(recipeParams, anchorRec);

  try {
    let inflight = existingInflight;
    if (!inflight) {
      inflight = callAiWithCascade(
        prompt,
        { provider, groqKey, geminiKey, model, enableThinking },
        ['pours', 'grind_microns', 'water_total_g', 'temperature'],
        { budgetMs: 11000, hedgeAfterMs: 3200, useRecipeSchema: true }
      ).finally(() => {
        if (inFlightRecipes.get(cacheKey) === inflight) {
          inFlightRecipes.delete(cacheKey);
        }
      });
      if (!forceRefresh) inFlightRecipes.set(cacheKey, inflight);
    }

    const recommendation = await inflight;
    if (recommendation) {
      setCachedAiRecipe(cacheKey, recommendation);
    }
    return finalizeRecommendation(recommendation, 'MISS');
  } catch (err) {
    console.warn(`[AI Recommend Fallback] Error with ${provider} (${model}) in ${Date.now() - reqStartMs}ms: ${err.message}. Serving deterministic barista recipe.`);
    const fallbackRec = anchorRec;
    fallbackRec.is_frozen = isFrozen;
    fallbackRec.days_since_roast = daysSinceRoast;
    fallbackRec.cup_style = cupStyle;
    fallbackRec._source = 'barista_fallback';
    fallbackRec._error = err.message;
    if (provider === 'groq') {
      fallbackRec._groq_error = err.message;
    } else {
      fallbackRec._gemini_error = err.message;
    }
    fallbackRec.notes = `${fallbackRec.notes} (Receta calculada localmente: servidores de ${provider === 'groq' ? 'Groq' : 'Google'} no disponibles o saturados)`;
    res.setHeader('X-Recipe-Cache', 'BYPASS');
    const normalized = normalizeRecipe(fallbackRec, targetMethod, dose, grinderType, normOpts);
    return res.json(fallbackRec ? normalized : fallbackRec);
  }
});

// 2. AI Recipe Re-calibration Endpoint (Smart Tuning based on Sensory Feedback)
app.post('/api/ai/tune-recipe', requireAuth, aiRateLimit, async (req, res) => {
  const { provider, groqKey, geminiKey, hasClientKey, model, enableThinking } = getAiConfig(req);
  const {
    method,
    dose_in_g,
    ratio,
    temperature,
    jmax_rot,
    jmax_num,
    jmax_click,
    sensory_extraction,
    sensory_balance,
    sensory_body,
    user_notes,
    batch_name,
    grinder
  } = req.body;
  const dose = parseFloat(dose_in_g) || 20.0;
  const activeGrinder = (grinder || 'jmax').toLowerCase();

  const hasKey = Boolean(groqKey || geminiKey);
  // If no API key is provided, serve offline barista tuning calculation directly
  if (!hasKey) {
    const offlineTune = computeOfflineTuning({ ...req.body, grinder: activeGrinder });
    offlineTune.notes = `${offlineTune.notes} (Recalibración local del motor barista)`;
    return res.json(offlineTune);
  }

  try {
    const db = await getDb();
    const quota = await consumeDailyAiQuota(db, req, 'tune', hasClientKey);
    if (!quota.allowed) {
      const quotaTune = computeOfflineTuning({ ...req.body, grinder: activeGrinder });
      quotaTune._quota_exceeded = true;
      quotaTune.notes = `${quotaTune.notes} (Recalibración local al alcanzar el límite diario de IA)`;
      return res.json(quotaTune);
    }
  } catch (_) {}

  const prompt = {
    system: `Eres Head Barista especialista en calibración sensorial. Responde 100% en español técnico y devuelve EXCLUSIVAMENTE un JSON válido sin comentarios ni nombres/clics de molino.
REGLA DE 1 VARIABLE: ajusta primordialmente la molienda en micrones ("grind_microns") y opcionalmente ±1-2°C en temperatura manteniendo coherencia de vertidos.
Formato JSON exacto:
{
  "correction_reason": string,
  "grind_microns": number,
  "temperature": number,
  "water_total_g": number,
  "notes": string,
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
}`,
    user: `CAFÉ: "${batch_name || 'Especialidad'}" | Método: ${method} | Dosis: ${dose}g | Ratio: ${ratio || '1:15'} | Temp previa: ${temperature || 93}°C | Dial ref: ${jmax_rot || 0}.${jmax_num || 0}.${jmax_click || 0}
EVALUACIÓN: Extracción: ${sensory_extraction || 'Sub (Agrio)'} | Balance: ${sensory_balance || 'Desconocido'} | Cuerpo: ${sensory_body || 'Desconocido'} | Notas: ${user_notes || 'Ninguna'}
Calibra molienda en micrones (Sub-extracción: afinar -25 a -45 µm; Sobre-extracción: abrir +30 a +55 µm) y entrega vertidos corregidos.`
  };

  try {
    const tunedRecommendation = await callAiWithCascade(
      prompt,
      { provider, groqKey, geminiKey, model, enableThinking },
      ['correction_reason', 'grind_microns', 'temperature', 'pours'],
      { budgetMs: 11000, hedgeAfterMs: 3200 }
    );
    const tuneNormOpts = {
      roastLevel: req.body.roast_level,
      waterProfileId: req.body.water_profile_id
    };
    const normalizedTune = tunedRecommendation
      ? normalizeRecipe(tunedRecommendation, method, dose, activeGrinder, tuneNormOpts)
      : null;
    if (normalizedTune) {
      normalizedTune.dose_in_g = dose;
      return res.json(normalizedTune);
    }
    const fallbackTune = computeOfflineTuning({ ...req.body, grinder: activeGrinder });
    return res.json(fallbackTune);
  } catch (err) {
    console.warn(`[AI Tune Fallback] Error with ${provider} (${model}): ${err.message}. Serving deterministic barista tuning.`);
    const fallbackTune = computeOfflineTuning({ ...req.body, grinder: activeGrinder });
    fallbackTune._error = err.message;
    if (provider === 'groq') {
      fallbackTune._groq_error = err.message;
    } else {
      fallbackTune._gemini_error = err.message;
    }
    fallbackTune.notes = `${fallbackTune.notes} (Recalibración calculada localmente: servidores de ${provider === 'groq' ? 'Groq' : 'Google'} no disponibles o saturados)`;
    return res.json(fallbackTune);
  }
});


// 3. AI Multimodal Coffee Bag / Receipt Scanner (Gemini Multimodal Vision OCR / Groq Vision OCR)
app.post('/api/ai/scan-bag', aiScanRateLimit, async (req, res) => {
  const { provider, groqKey, geminiKey, hasClientKey, model, enableThinking } = getAiConfig(req);
  const hasKey = Boolean(groqKey || geminiKey);
  if (!hasKey) {
    return res.status(503).json({ error: 'El escáner inteligente no está disponible en este momento. Puedes ingresar los datos manualmente.' });
  }

  try {
    const db = await getDb();
    const quota = await consumeDailyAiQuota(db, req, 'scan', hasClientKey);
    if (!quota.allowed) {
      return res.status(429).json({
        error: 'Alcanzaste el límite diario de escaneos con IA. Puedes ingresar los datos manualmente o volver mañana.',
        quota_exceeded: true
      });
    }
  } catch (_) {}

  const { imageBase64, mimeType = 'image/jpeg' } = req.body || {};
  if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.trim().length < 20) {
    return res.status(400).json({ error: 'Falta la imagen de la bolsa de café en base64' });
  }

  // Clean base64 string
  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  const validMime = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(mimeType) ? mimeType : 'image/jpeg';

  const prompt = `Eres un sommelier y catador Q-Grader experto en café de especialidad con visión OCR de precisión.
Analiza detenidamente la imagen adjunta de la bolsa, tarjeta o recibo de café de especialidad.
Extrae con la máxima precisión todos los datos técnicos disponibles:
- Nombre del café o lote (name)
- Productor / Finca / Cooperativa (producer)
- Origen (País, Región / Departamento / Municipio) (origin)
- Altitud en msnm con formato 'X,XXX msnm' si está presente (altitude)
- Variedad botánica (Geisha, Caturra, Castillo, Bourbon, Typica, SL28, Heirloom, etc.) (variety)
- Proceso de beneficio (Lavado, Natural, Honey, Anaeróbico, Maceración, Thermal Shock, etc.) (process)
- Tostador o marca de café (roaster)
- Nivel de tueste (Claro, Medio, Oscuro) (roast_level)
- Fecha de tueste en formato AAAA-MM-DD si es legible (roast_date)
- Notas de cata descriptivas del tostador (roaster_notes)
- Puntaje o calificación SCA numérico si figura explícitamente en la bolsa o tarjeta (sca_score: number | null, ej. 87.5)
- Lista de descriptores individuales clasificados según la Rueda de Sabores SCA oficial (sca_flavor_tags: string[])

Devuelve OBLIGATORIAMENTE un JSON estructurado con estas claves:
{
  "name": "Nombre extraído del café",
  "producer": "Productor o Finca",
  "origin": "País, Región",
  "altitude": "1,900 msnm",
  "variety": "Variedad botánica",
  "process": "Proceso de beneficio",
  "roaster": "Nombre del Tostador",
  "roast_level": "Claro / Medio / Oscuro",
  "roast_date": "AAAA-MM-DD",
  "roaster_notes": "Notas completas del tostador",
  "sca_score": 87.5,
  "sca_flavor_tags": ["Nota 1", "Nota 2", "Nota 3"]
}`;

  try {
    const tryGeminiVision = async () => {
      if (!geminiKey) return null;
      const multimodalContents = [
        {
          parts: [
            { text: prompt },
            { inlineData: { mimeType: validMime, data: cleanBase64 } }
          ]
        }
      ];
      const geminiModel = String(model || '').toLowerCase().includes('gemini') ? model : DEFAULT_GEMINI_MODEL;
      return callGeminiWithRetry(multimodalContents, geminiKey, geminiModel, enableThinking);
    };
    const tryGroqVision = async () => {
      if (!groqKey) return null;
      return callGroqWithRetry(prompt, groqKey, 'qwen/qwen3.8-27b', true, 25000, `data:${validMime};base64,${cleanBase64}`);
    };
    const order = provider === 'groq' ? [tryGroqVision, tryGeminiVision] : [tryGeminiVision, tryGroqVision];
    let bagData = null;
    let lastErr = null;
    const scanKeys = ['name', 'roaster', 'origin', 'producer', 'variety', 'process', 'roaster_notes'];
    for (const fn of order) {
      try {
        const candidate = await fn();
        if (candidate && hasUsefulAiKeys(candidate, scanKeys)) {
          bagData = candidate;
          break;
        }
        if (candidate) {
          lastErr = new Error('Respuesta OCR vacía o sin campos de café.');
        }
      } catch (e) {
        lastErr = e;
        console.warn(`[AI Scan-Bag Cascade] Attempt failed: ${e.message}`);
      }
    }
    if (!bagData) {
      if (lastErr) throw lastErr;
      return res.status(503).json({ error: 'No pudimos leer la etiqueta automáticamente. Intenta otra foto o ingrésalo manualmente.' });
    }
    return res.json(bagData);
  } catch (err) {
    console.warn(`[AI Scan-Bag Failed] ${err.message}`);
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) {
      return sendServerError(res, 'ai/scan-bag', err, 'Error al escanear la bolsa de café.');
    }
    return res.status(status).json({ error: err.message });
  }
});

// 4. AI Inventory Sommelier Endpoint (Recommends Peak Coffee from User Inventory)
app.post('/api/ai/sommelier', requireAuth, aiRateLimit, async (req, res) => {
  const { provider, groqKey, geminiKey, hasClientKey, model, enableThinking } = getAiConfig(req);
  const { batches: bodyBatches, timeOfDay = 'mañana' } = req.body || {};

  let safeBatches = [];
  let db = null;
  try {
    db = await getDb();
    const dbRows = await db.all(
      `SELECT id, name, producer, origin, variety, process, altitude, roast_level, roast_date, freeze_date, remaining_doses, roaster_notes
       FROM batches WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`,
      [req.user.id]
    );
    if (Array.isArray(dbRows) && dbRows.length > 0) {
      safeBatches = dbRows;
    } else {
      safeBatches = sanitizeSommelierBatches(bodyBatches);
    }
  } catch (_) {
    safeBatches = sanitizeSommelierBatches(bodyBatches);
  }

  if (!safeBatches || safeBatches.length === 0) {
    return res.status(400).json({ error: 'No hay cafés disponibles en tu inventario para evaluar.' });
  }

  const hasKey = Boolean(groqKey || geminiKey);
  // If no API key is provided, serve deterministic offline sommelier directly
  if (!hasKey) {
    const fallbackResult = computeOfflineSommelier(safeBatches, timeOfDay);
    if (!fallbackResult) {
      return res.json({
        recommended_batch_id: null,
        headline: 'Sin dosis disponibles',
        reason: 'Todos los cafés en tu inventario tienen 0 dosis restantes.',
        badge: 'Sin dosis',
        suggested_method: 'N/A',
        flavor_highlight: 'Agrega o repón un café para recibir sugerencias',
        flavor_focus: 'Agrega o repón un café para recibir sugerencias',
        _source: 'barista_fallback'
      });
    }
    return res.json(fallbackResult);
  }

  if (db) {
    const quota = await consumeDailyAiQuota(db, req, 'sommelier', hasClientKey);
    if (!quota.allowed) {
      const quotaFallback = computeOfflineSommelier(safeBatches, timeOfDay);
      if (quotaFallback) {
        return res.json({ ...quotaFallback, _quota_exceeded: true });
      }
    }
  }

  const prompt = `Eres el Sommelier de Café de Especialidad personal de BeanTag.
El usuario tiene estos cafés disponibles en su inventario:
${JSON.stringify(safeBatches.map(b => ({
  id: b.id,
  name: b.name,
  producer: b.producer,
  origin: b.origin,
  variety: b.variety,
  process: b.process,
  altitude: b.altitude,
  roast_level: b.roast_level,
  roast_date: b.roast_date,
  freeze_date: b.freeze_date,
  remaining_doses: b.remaining_doses,
  roaster_notes: b.roaster_notes
})), null, 2)}

Momento del día para la preparación: "${String(timeOfDay).slice(0, 24)}".

Analiza los días de reposo (degas), notas de cata y perfil aromático.
Selecciona el mejor café para preparar ahora mismo y genera un JSON con esta estructura:
{
  "recommended_batch_id": "ID del café elegido",
  "recommended_batch_name": "Nombre del café elegido",
  "badge": "Badge corto llamativo (ej: En Pico de Sabor / Día 14)",
  "headline": "Titular barístico cautivador (máx 8 palabras)",
  "reason": "Explicación del sommelier de por qué es el momento perfecto para este café (máx 35 palabras)",
  "suggested_method": "V60 (Filtrado) / Espresso / AeroPress / Prensa Francesa",
  "flavor_highlight": "Perfil de sabor destacado en taza"
}`;

  try {
    const sommelierResult = await callAiWithCascade(
      prompt,
      { provider, groqKey, geminiKey, model, enableThinking },
      ['recommended_batch_id', 'recommended_batch_name', 'headline']
    );
    if (sommelierResult) {
      return res.json(sommelierResult);
    }
    const fallbackResult = computeOfflineSommelier(safeBatches, timeOfDay);
    if (!fallbackResult) {
      return res.json({
        recommended_batch_id: null,
        headline: 'Sin dosis disponibles',
        reason: 'Todos los cafés en tu inventario tienen 0 dosis restantes.',
        badge: 'Sin dosis',
        suggested_method: 'N/A',
        flavor_highlight: 'Agrega o repón un café para recibir sugerencias',
        flavor_focus: 'Agrega o repón un café para recibir sugerencias',
        _source: 'barista_fallback'
      });
    }
    return res.json(fallbackResult);
  } catch (err) {
    console.warn(`[AI Sommelier Fallback] Error with ${provider} (${model}): ${err.message}. Serving deterministic sommelier fallback.`);
    const fallbackResult = computeOfflineSommelier(safeBatches, timeOfDay);
    if (!fallbackResult) {
      return res.json({
        recommended_batch_id: null,
        headline: 'Sin dosis disponibles',
        reason: 'Todos los lotes en tu inventario tienen 0 dosis restantes.',
        badge: 'Sin dosis',
        suggested_method: 'N/A',
        flavor_highlight: 'Repón tus dosis para recibir sugerencias',
        flavor_focus: 'Repón tus dosis para recibir sugerencias',
        _source: 'barista_fallback',
        _error: err.message
      });
    }
    fallbackResult._error = err.message;
    return res.json(fallbackResult);
  }
});

// Neural Barista TTS via Gemini TTS with in-memory LRU cache
app.post('/api/ai/tts', requireAuth, aiTtsRateLimit, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const voice = String(req.body?.voice || 'Kore').trim() || 'Kore';

  if (text.length < 2 || text.length > 320) {
    return res.status(400).json({ error: 'El texto para voz debe tener entre 2 y 320 caracteres.' });
  }

  const clientGeminiTtsKey = cleanKeyValue(req.headers['x-gemini-key']);
  const geminiKey = clientGeminiTtsKey || cleanKeyValue(process.env.GEMINI_API_KEY);
  if (!geminiKey) {
    return res.status(503).json({ fallback: true, error: 'TTS neural no disponible en el servidor.' });
  }

  try {
    const db = await getDb();
    const quota = await consumeDailyAiQuota(db, req, 'tts', Boolean(clientGeminiTtsKey));
    if (!quota.allowed) {
      return res.status(503).json({ fallback: true, error: 'Límite diario de voz neural alcanzado; usando voz del dispositivo.' });
    }
  } catch (_) {}

  const cacheKey = `${voice}::${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, cached);
    res.setHeader('Content-Type', cached.contentType || 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-TTS-Cache', 'HIT');
    return res.send(cached.audioBuffer);
  }

  try {
    const result = await callGeminiTts(text, geminiKey, voice);
    if (ttsCache.size >= TTS_CACHE_MAX) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey !== undefined) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, { audioBuffer: result.audioBuffer, contentType: result.contentType });
    res.setHeader('Content-Type', result.contentType || 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-TTS-Cache', 'MISS');
    return res.send(result.audioBuffer);
  } catch (err) {
    console.warn(`[AI TTS Fallback] ${err.message}`);
    return res.status(503).json({ fallback: true, error: 'Error temporal en TTS neural.' });
  }
});

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Serve React front for fallback routing with dynamic OpenGraph metadata on shared batches
app.get('*', async (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const indexPath = path.join(__dirname, 'public', 'index.html');
  const batchId = req.query && req.query.batch ? String(req.query.batch).trim() : '';
  if (!batchId || !fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  try {
    const db = await getDb();
    const batch = await db.get(
      'SELECT id, name, origin, roaster, roaster_notes, process, is_public, share_token FROM batches WHERE id = ?',
      [batchId]
    );
    const isPublicBatch = batch && (batch.is_public === null || batch.is_public === undefined || Number(batch.is_public) !== 0);
    const providedShare = String(req.query?.share || '').trim();
    const canShareOg = batch && (isPublicBatch || (batch.share_token && providedShare && providedShare === String(batch.share_token)));
    if (!canShareOg) {
      return res.sendFile(indexPath);
    }

    const recipe = await db.get(
      'SELECT method, ratio, temperature, dose_in_g FROM recipes WHERE batch_id = ? ORDER BY is_favorite DESC, created_at DESC LIMIT 1',
      [batch.id]
    );
    const titleParts = [batch.name, recipe?.method ? `· ${recipe.method}` : ''].filter(Boolean).join(' ');
    const ogTitle = escapeHtmlAttr(`${titleParts} — Receta en BeanTag`);
    const descPieces = [];
    if (batch.origin) descPieces.push(batch.origin);
    if (batch.roaster) descPieces.push(batch.roaster);
    if (recipe?.ratio) descPieces.push(`Ratio ${recipe.ratio}`);
    if (recipe?.temperature) descPieces.push(`${recipe.temperature}°C`);
    if (batch.roaster_notes) descPieces.push(`Notas: ${batch.roaster_notes}`);
    const ogDesc = escapeHtmlAttr(descPieces.join(' · ') || 'Prepara este café con guía paso a paso y cronómetro en BeanTag.');

    let html = fs.readFileSync(indexPath, 'utf8');
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${ogTitle}</title>`);
    html = html.replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${ogTitle}$2`);
    html = html.replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${ogTitle}$2`);
    html = html.replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${ogDesc}$2`);
    html = html.replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${ogDesc}$2`);
    html = html.replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${ogDesc}$2`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (_) {
    return res.sendFile(indexPath);
  }
});

// Last resort: answer with JSON and keep the process (and its internals) safe
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number(err.status || err.statusCode);
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: status === 413 ? 'La solicitud es demasiado grande.' : 'Solicitud no válida.' });
  }
  return sendServerError(res, `${req.method} ${req.path}`, err);
});

// Initialize DB and start listening
if (require.main === module) {
  initDb().then(() => {
    app.listen(PORT, () => {
      console.log(`Backend de BeanTag corriendo en el puerto ${PORT}`);
    });
  }).catch(err => {
    console.error('Error al inicializar la base de datos:', err);
  });
}

module.exports = app;
module.exports.upsertGoogleUser = upsertGoogleUser;
