/**
 * Resolves a relative API path to an absolute path using the app's base URL.
 * This ensures API calls work correctly both locally (/) and in production (/beantag/).
 *
 * @param {string} path - Relative API path, e.g. 'api/batches' or 'api/batches/123'
 * @returns {string} - Absolute path, e.g. '/beantag/api/batches'
 */
export function apiUrl(path) {
  const base = import.meta.env.BASE_URL; // e.g. '/beantag/' or '/'
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${base}${cleanPath}`;
}

/** The brew history of whoever is signed in; null when there is nobody or it could not be read. */
export async function fetchMyRecipes() {
  const token = localStorage.getItem('beantag-token');
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('api/recipes'), { headers: { Authorization: `Bearer ${token}` } });
    const list = res.ok ? await res.json() : null;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/**
 * Resilient JSON fetch helper for AI & network calls:
 * - Combines an internal hard timeout AbortController with an optional external AbortSignal
 * - Safely parses text first so 502/504 HTML proxy errors never throw SyntaxError
 * - Retries transient network / 502 / 503 failures once with short backoff (never on 4xx or user cancel)
 */
export async function apiFetchJson(path, opts = {}) {
  const {
    method = 'GET',
    headers = {},
    body = undefined,
    timeoutMs = 16000,
    signal = undefined,
    retries = 1
  } = opts;

  const url = /^https?:\/\//i.test(path) ? path : apiUrl(path);
  let lastErr = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) {
      const abortErr = new Error('Solicitud cancelada por el usuario.');
      abortErr.name = 'AbortError';
      abortErr.isAbort = true;
      throw abortErr;
    }

    const innerController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      innerController.abort();
    }, timeoutMs);

    const onExternalAbort = () => innerController.abort();
    if (signal) {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        body: body !== undefined && typeof body !== 'string' ? JSON.stringify(body) : body,
        signal: innerController.signal
      });

      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);

      const rawText = await res.text();
      let data = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch (_) {
          data = null;
        }
      }

      if (!res.ok) {
        let msg = data?.error || data?.message;
        if (!msg) {
          if (res.status === 504 || res.status === 502 || res.status === 503) {
            msg = `El servidor IA tardó demasiado o está saturado (${res.status}).`;
          } else if (res.status === 429) {
            msg = 'Límite temporal de consultas IA alcanzado. Intenta en unos segundos.';
          } else if (res.status === 401 || res.status === 403) {
            msg = 'Tu sesión expiró o falta autorización.';
          } else {
            msg = `Error del servidor (${res.status}).`;
          }
        }
        const err = new Error(msg);
        err.status = res.status;
        err.data = data;

        const isTransient = res.status === 502 || res.status === 503 || res.status === 504;
        if (isTransient && attempt < retries && !signal?.aborted) {
          lastErr = err;
          await new Promise(r => setTimeout(r, 500));
          continue;
        }
        throw err;
      }

      if (!data || typeof data !== 'object') {
        throw new Error('La respuesta del servidor no contenía JSON válido.');
      }

      const cacheHeader = res.headers?.get?.('x-recipe-cache');
      if (cacheHeader) {
        data._cache = cacheHeader;
      }
      return data;
    } catch (err) {
      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);

      if (signal?.aborted) {
        const cancelErr = new Error('Solicitud cancelada por el usuario.');
        cancelErr.name = 'AbortError';
        cancelErr.isAbort = true;
        throw cancelErr;
      }
      if (timedOut || err?.name === 'AbortError') {
        const timeoutErr = new Error('Tiempo de espera agotado al contactar al motor IA.');
        timeoutErr.isTimeout = true;
        timeoutErr.status = 504;
        lastErr = timeoutErr;
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, 400));
          continue;
        }
        throw timeoutErr;
      }
      if (err?.status >= 400 && err?.status < 500) {
        throw err;
      }
      lastErr = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 500));
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('Error de red al conectar con BeanTag.');
}
