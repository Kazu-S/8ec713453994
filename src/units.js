export async function loadUnitNames(fetcher = fetch) {
  try {
    const response = await fetcher('./data/units.json');
    if (!response.ok) return {};
    const names = await response.json();
    if (!names || typeof names !== 'object' || Array.isArray(names)) return {};
    if (!Object.values(names).every(value => typeof value === 'string' && value.trim())) return {};
    return names;
  } catch {
    return {};
  }
}

export function unitName(names, unit) {
  return Object.hasOwn(names, unit) ? names[unit] : unit;
}
