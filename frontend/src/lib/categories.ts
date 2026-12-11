export interface CategoryMeta {
  label: string;
  colorHex: string;
  key: string;
}

const KNOWN_CATEGORIES: Record<string, string> = {
  concert: '#A3205E',
  conference: '#0B6E75',
  sports: '#B8530A',
  theatre: '#6B2E8A',
};

const FALLBACK_COLORS = ['#475569', '#5F6B1F', '#9F1D3D', '#0E5A8A', '#7C4A03', '#2F6B4F'];

export const SUGGESTED_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getCategoryMeta(category: string): CategoryMeta {
  const key = category.trim().toLowerCase();
  const known = KNOWN_CATEGORIES[key];
  const colorHex =
    known ?? FALLBACK_COLORS[hashString(key) % FALLBACK_COLORS.length] ?? '#475569';
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Event';
  return { key, label, colorHex };
}
