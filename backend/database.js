const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');

let dbInstance = null;
let dbInstancePath = null;

// Todos los usuarios comparten una conexión: sin esta cola, un ROLLBACK ajeno desharía
// escrituras ya confirmadas y dos BEGIN simultáneos fallarían.
const insideTransaction = new AsyncLocalStorage();
let writeQueue = Promise.resolve();

function enqueueWrite(task) {
  if (insideTransaction.getStore()) return task();
  const result = writeQueue.then(task);
  writeQueue = result.catch(() => {});
  return result;
}

function serializeWrites(db) {
  for (const method of ['run', 'exec']) {
    const original = db[method].bind(db);
    db[method] = (...args) => enqueueWrite(() => original(...args));
  }
  return db;
}

function withTransaction(db, fn) {
  if (insideTransaction.getStore()) return fn();
  return enqueueWrite(() => insideTransaction.run(true, async () => {
    await db.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      await db.exec('COMMIT');
      return result;
    } catch (err) {
      try { await db.exec('ROLLBACK'); } catch (_) {}
      throw err;
    }
  }));
}

async function getDb() {
  const targetPath = process.env.BEANTAG_DB_PATH || path.join(__dirname, 'database.sqlite');
  if (!dbInstance || dbInstancePath !== targetPath) {
    if (dbInstance) {
      try { await dbInstance.close(); } catch (_) {}
    }
    dbInstance = serializeWrites(await open({
      filename: targetPath,
      driver: sqlite3.Database
    }));
    dbInstancePath = targetPath;
    await dbInstance.run('PRAGMA journal_mode = WAL;');
    await dbInstance.run('PRAGMA busy_timeout = 5000;');
    await dbInstance.run('PRAGMA foreign_keys = ON;');
    await dbInstance.run('PRAGMA synchronous = NORMAL;');
    await dbInstance.run('PRAGMA cache_size = -64000;');
    await dbInstance.run('PRAGMA temp_store = MEMORY;');
  }
  return dbInstance;
}

async function initDb() {
  const db = await getDb();
  
  // Create batches table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      producer TEXT NOT NULL,
      altitude TEXT,
      variety TEXT,
      process TEXT,
      roaster TEXT,
      roaster_notes TEXT,
      dose_weight TEXT DEFAULT '20.0g',
      total_doses INTEGER NOT NULL,
      remaining_doses INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    await db.exec('ALTER TABLE batches ADD COLUMN origin TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN roast_level TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN roast_date TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN freeze_date TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN total_weight_g REAL DEFAULT 0;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN remaining_weight_g REAL DEFAULT 0;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE batches ADD COLUMN sca_score REAL;');
  } catch (e) {}
  try {
    await db.exec("ALTER TABLE batches ADD COLUMN storage_type TEXT DEFAULT 'tubes';");
  } catch (e) {}

  // Create recipes table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT NOT NULL,
      method TEXT NOT NULL,
      ratio TEXT,
      grind TEXT,
      temperature TEXT,
      brew_time TEXT,
      rating INTEGER CHECK(rating BETWEEN 1 AND 5),
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
    )
  `);

  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN sensory_balance TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN sensory_body TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN sensory_extraction TEXT;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN dose_in_g REAL;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN dose_out_g REAL;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN espresso_pressure REAL;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN espresso_preinfusion INTEGER;');
  } catch (e) {}

  // Create users table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      name TEXT,
      picture TEXT,
      google_id TEXT UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    await db.exec('ALTER TABLE batches ADD COLUMN user_id INTEGER;');
  } catch (e) {}
  try {
    await db.exec('ALTER TABLE recipes ADD COLUMN user_id INTEGER;');
  } catch (e) {}

  await db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_batch_id ON recipes(batch_id);');
  await db.exec('CREATE INDEX IF NOT EXISTS idx_batches_user_id ON batches(user_id);');
  await db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON recipes(user_id);');
  
  // Create tube_racks table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS tube_racks (
      id TEXT PRIMARY KEY,
      user_id INTEGER,
      name TEXT NOT NULL,
      order_index INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Create tube_rack_slots table (6 slots per rack, 2x3 grid)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS tube_rack_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rack_id TEXT NOT NULL,
      position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 6),
      batch_id TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (rack_id) REFERENCES tube_racks(id) ON DELETE CASCADE,
      FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
      UNIQUE(rack_id, position)
    )
  `);

  await db.exec('CREATE INDEX IF NOT EXISTS idx_tube_slots_rack ON tube_rack_slots(rack_id);');
  await db.exec('CREATE INDEX IF NOT EXISTS idx_tube_slots_batch ON tube_rack_slots(batch_id);');
  await db.exec('CREATE INDEX IF NOT EXISTS idx_tube_racks_user ON tube_racks(user_id);');

  // Versioned additive migrations (V4.0.0)
  const versionRow = await db.get('PRAGMA user_version');
  const currentVersion = Number(versionRow?.user_version || 0);
  if (currentVersion < 1) {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id INTEGER PRIMARY KEY,
        theme TEXT,
        default_grinder TEXT,
        water_profile TEXT DEFAULT 'soft_purified',
        preferred_card_style TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    const recipeCols = await db.all('PRAGMA table_info(recipes)');
    const hasFavorite = Array.isArray(recipeCols) && recipeCols.some(c => c.name === 'is_favorite');
    if (!hasFavorite) {
      await db.exec('ALTER TABLE recipes ADD COLUMN is_favorite INTEGER DEFAULT 0;');
    }

    await db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_user_created ON recipes(user_id, created_at DESC);');
    await db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_batch_fav ON recipes(batch_id, is_favorite DESC, created_at DESC);');
    await db.exec('PRAGMA user_version = 1;');
  }

  if (currentVersion < 2) {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS ai_usage_daily (
        subject_key TEXT NOT NULL,
        action TEXT NOT NULL,
        usage_date TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (subject_key, action, usage_date)
      )
    `);

    const prefCols = await db.all('PRAGMA table_info(user_preferences)');
    const prefNames = new Set((prefCols || []).map(c => c.name));
    if (!prefNames.has('expert_mode')) {
      await db.exec('ALTER TABLE user_preferences ADD COLUMN expert_mode INTEGER DEFAULT 0;');
    }
    if (!prefNames.has('brew_profile')) {
      await db.exec('ALTER TABLE user_preferences ADD COLUMN brew_profile TEXT;');
    }

    const batchCols = await db.all('PRAGMA table_info(batches)');
    const batchNames = new Set((batchCols || []).map(c => c.name));
    if (!batchNames.has('is_public')) {
      await db.exec('ALTER TABLE batches ADD COLUMN is_public INTEGER DEFAULT 1;');
    }
    if (!batchNames.has('share_token')) {
      await db.exec('ALTER TABLE batches ADD COLUMN share_token TEXT;');
    }
    await db.exec('CREATE INDEX IF NOT EXISTS idx_batches_share_token ON batches(share_token);');
    await db.exec('PRAGMA user_version = 2;');
  }

  if (currentVersion < 3) {
    // Subir token_version invalida las sesiones ya emitidas de esa cuenta
    const userCols = await db.all('PRAGMA table_info(users)');
    if (!userCols.some(c => c.name === 'token_version')) {
      await db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;');
    }
    // Las preparaciones rápidas son bitácora personal, no fichas para compartir
    await db.exec("UPDATE batches SET is_public = 0 WHERE id LIKE 'qb-%';");
    await db.exec('PRAGMA user_version = 3;');
  }

  if (currentVersion < 4) {
    // grind/temperature: lo que se usó. next_*: lo recomendado para la próxima taza
    const cols = new Set((await db.all('PRAGMA table_info(recipes)')).map(c => c.name));
    for (const col of ['next_grind', 'next_temperature', 'grinder', 'brew_mode']) {
      if (!cols.has(col)) await db.exec(`ALTER TABLE recipes ADD COLUMN ${col} TEXT;`);
    }
    await db.exec('PRAGMA user_version = 4;');
  }

  return db;
}

module.exports = { getDb, initDb, withTransaction };
