export const DEFAULT_THEME = 'aqua';

/**
 * Shows the new theme growing from the spot that was touched. `apply` must paint it at once.
 * Without View Transitions, or with reduced motion, the theme just changes.
 */
export function revealTheme(apply, point) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || calm || !point) { apply(); return; }
  const root = document.documentElement;
  root.style.setProperty('--from-x', `${point.x}px`);
  root.style.setProperty('--from-y', `${point.y}px`);
  root.classList.add('is-changing-theme');
  document.startViewTransition(apply).finished.finally(() => root.classList.remove('is-changing-theme'));
}

export const THEME_OPTIONS = [
  { id: 'aqua', label: 'Aqua 27', desc: 'Pantone 2027 · Mineral', swatch: '#85CED1', accent: '#0F6B70', mode: 'light', badge: '2027' },
  { id: 'auto', label: 'Automático 2027', desc: 'Mineral & Kissa Aqua', swatch: 'linear-gradient(135deg, #F1F5F5 50%, #0A1315 50%)', accent: '#0E747A', mode: 'auto', badge: '2027' },
  { id: 'light', label: 'Crema', desc: 'Claro cálido', swatch: '#FAF9F7', accent: '#8E5226', mode: 'light' },
  { id: 'terracotta', label: 'Terracota', desc: 'Arcilla artesanal', swatch: '#FAF4EE', accent: '#B84A2E', mode: 'light' },
  { id: 'matcha', label: 'Matcha Uji', desc: 'Claro ceremonial', swatch: '#F7FAF6', accent: '#2D6A4F', mode: 'light' },
  { id: 'sakura', label: 'Sakura', desc: 'Papel rosado', swatch: '#FDF6F8', accent: '#B33D60', mode: 'light' },
  { id: 'yuzu', label: 'Yuzu Crema', desc: 'Cítrico suave', swatch: '#FCFBF2', accent: '#8A5F06', mode: 'light' },
  { id: 'lavanda', label: 'Lavanda', desc: 'Floral editorial', swatch: '#F7F4FC', accent: '#6D4C9E', mode: 'light' },
  { id: 'porcelana', label: 'Porcelana', desc: 'Cerámica azul', swatch: '#F4F8FC', accent: '#285C84', mode: 'light' },
  { id: 'gesha', label: 'Gesha Floral', desc: 'Botánico claro', swatch: '#FCF9FA', accent: '#B23A58', mode: 'light' },
  { id: 'nordic', label: 'Nórdico', desc: 'Pizarra clara', swatch: '#F6F9FC', accent: '#1D5B8C', mode: 'light' },
  { id: 'aqua-dark', label: 'Kissa Aqua', desc: 'Pantone 2027 · Nocturno', swatch: '#0B1416', accent: '#85CED1', mode: 'dark', badge: '2027' },
  { id: 'dark', label: 'Tueste', desc: 'Oscuro tostado', swatch: '#1C1815', accent: '#E0A46A', mode: 'dark' },
  { id: 'bosque', label: 'Bosque', desc: 'Pino nocturno', swatch: '#101915', accent: '#62BA90', mode: 'dark' },
  { id: 'cobre', label: 'Cobre', desc: 'Grafito & cobre', swatch: '#151517', accent: '#D88557', mode: 'dark' },
  { id: 'borgona', label: 'Borgoña', desc: 'Vino oscuro', swatch: '#1B1115', accent: '#DE6D88', mode: 'dark' },
  { id: 'indigo', label: 'Medianoche', desc: 'Índigo profundo', swatch: '#101423', accent: '#7E9CF8', mode: 'dark' },
  { id: 'kissaten', label: 'Kissaten', desc: 'Noche & ámbar', swatch: '#161E29', accent: '#F2A65A', mode: 'dark' },
  { id: 'espresso', label: 'Espresso OLED', desc: 'Negro puro', swatch: '#000000', accent: '#E68A45', mode: 'dark' },
  // «Con estilo»: born from the share cards, so each id is also the id of its card (styles/estilos.css)
  { id: 'prensa', label: 'Prensa', desc: 'Cartel a dos tintas', swatch: '#F7ECD4', accent: '#FF7FAE', mode: 'light', group: 'estilo', font: '900 20px Inter, sans-serif', ink: '#103D30', radius: '0px' },
  { id: 'proporcion', label: 'Proporción', desc: 'Azul eléctrico y discos', swatch: '#2536D9', accent: '#FF7A2F', mode: 'dark', group: 'estilo', font: '800 20px Inter, sans-serif', ink: '#FFFFFF', radius: '22px' },
  { id: 'stretch', label: 'Tipográfica', desc: 'Sin cajas, letra enorme', swatch: '#F0EEE9', accent: '#2440E6', mode: 'light', group: 'estilo', font: '900 20px Inter, sans-serif', ink: '#111111', radius: '2px' },
  { id: 'zine', label: 'Collage', desc: 'Papel, cinta y tinta roja', swatch: '#FBF8F1', accent: '#B3261E', mode: 'light', group: 'estilo', font: '700 21px "Playfair Display", Georgia, serif', ink: '#1E1B16', radius: '3px' },
  { id: 'kissa', label: 'Kissa', desc: 'Bar de vinilos, oro', swatch: '#151210', accent: '#E2A96F', mode: 'dark', group: 'estilo', font: '700 21px "Playfair Display", Georgia, serif', ink: '#F6EFE7', radius: '10px' },
  { id: 'etiqueta', label: 'Etiqueta', desc: 'La etiqueta del frasco', swatch: '#FBFAF8', accent: '#C23B22', mode: 'light', group: 'estilo', font: '800 20px "Bricolage Grotesque", sans-serif', ink: '#1B1411', radius: '10px' },
  { id: 'origen', label: 'Origen', desc: 'Mapa de altitud', swatch: '#E9E3D3', accent: '#4A5A24', mode: 'light', group: 'estilo', font: '700 20px "Bricolage Grotesque", sans-serif', ink: '#20210F', radius: '16px' },
  { id: 'sabor', label: 'Sabor', desc: 'Un color por nota', swatch: '#CDB9F5', accent: '#FF9A52', mode: 'light', group: 'estilo', font: '800 20px "Bricolage Grotesque", sans-serif', ink: '#26124F', radius: '24px' }
];

const VALID_THEMES = new Set(THEME_OPTIONS.map((t) => t.id));

export function normalizeTheme(value) {
  return VALID_THEMES.has(value) ? value : DEFAULT_THEME;
}

/** Card to start sharing with: the one the person picked, else the one that matches the theme, else null. */
export function preferredCardStyle() {
  try {
    const picked = localStorage.getItem('beantag-share-style');
    if (picked) return picked;
    const theme = localStorage.getItem('beantag-theme');
    return THEME_OPTIONS.some((t) => t.id === theme && t.group === 'estilo') ? theme : null;
  } catch (e) {
    return null;
  }
}
