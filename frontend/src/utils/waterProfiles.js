export const WATER_PROFILES = [
  {
    id: 'soft_purified',
    label: 'Bidón / Purificada',
    tdsRange: '<35 ppm',
    desc: 'Benedictino o bidón 20L ultra-blanda'
  },
  {
    id: 'sca_balanced',
    label: 'SCA Balanceada',
    tdsRange: '60–90 ppm',
    desc: 'Agua remineralizada o de filtro ideal'
  },
  {
    id: 'filtered_medium',
    label: 'Filtrada Media',
    tdsRange: '100–160 ppm',
    desc: 'Jarra filtrante o agua embotellada media'
  },
  {
    id: 'hard_tap',
    label: 'Llave / Dura',
    tdsRange: '>180 ppm',
    desc: 'Agua dura con mayor alcalinidad'
  }
];

const VALID_IDS = new Set(WATER_PROFILES.map((w) => w.id));
const STORAGE_KEY = 'beantag-water-profile';

export function normalizeWaterProfile(value) {
  return VALID_IDS.has(value) ? value : 'soft_purified';
}

export function getStoredWaterProfile() {
  try {
    return normalizeWaterProfile(localStorage.getItem(STORAGE_KEY));
  } catch (_) {
    return 'soft_purified';
  }
}

export function setStoredWaterProfile(profileId) {
  const clean = normalizeWaterProfile(profileId);
  try {
    localStorage.setItem(STORAGE_KEY, clean);
  } catch (_) {}
  return clean;
}

export function getWaterProfileMeta(profileId) {
  const id = normalizeWaterProfile(profileId);
  return WATER_PROFILES.find((w) => w.id === id) || WATER_PROFILES[0];
}
