/**
 * Countries for origin/location selection.
 * Merged from globe labels + extended list. Used when editing "From" for books.
 */

import { COUNTRIES as GLOBE_COUNTRIES } from './globeLabels';

export interface CountryOption {
  name: string;
  lat: number;
  lng: number;
}

const EXTENDED: CountryOption[] = [
  { name: 'Afghanistan', lat: 34.55, lng: 69.21 },
  { name: 'Algeria', lat: 36.75, lng: 3.04 },
  { name: 'Argentina', lat: -34.6, lng: -58.38 },
  { name: 'Australia', lat: -25, lng: 135 },
  { name: 'Austria', lat: 48.2, lng: 16.37 },
  { name: 'Belgium', lat: 50.85, lng: 4.35 },
  { name: 'Brazil', lat: -10, lng: -55 },
  { name: 'Canada', lat: 56.13, lng: -106.35 },
  { name: 'Chile', lat: -33.45, lng: -70.67 },
  { name: 'China', lat: 35, lng: 105 },
  { name: 'Colombia', lat: 4, lng: -72 },
  { name: 'Czech Republic', lat: 50.08, lng: 14.43 },
  { name: 'Egypt', lat: 27, lng: 30 },
  { name: 'England', lat: 51.5, lng: -0.13 },
  { name: 'Finland', lat: 60.17, lng: 24.94 },
  { name: 'France', lat: 46, lng: 2 },
  { name: 'Germany', lat: 51.17, lng: 10.45 },
  { name: 'Greece', lat: 37.98, lng: 23.73 },
  { name: 'Hungary', lat: 47.5, lng: 19.04 },
  { name: 'India', lat: 22, lng: 78 },
  { name: 'Iran', lat: 35.69, lng: 51.42 },
  { name: 'Ireland', lat: 53.14, lng: -7.69 },
  { name: 'Israel', lat: 31.77, lng: 35.21 },
  { name: 'Italy', lat: 41.87, lng: 12.57 },
  { name: 'Japan', lat: 36, lng: 138 },
  { name: 'Kenya', lat: -1.29, lng: 36.82 },
  { name: 'Mexico', lat: 23, lng: -102 },
  { name: 'Netherlands', lat: 52.37, lng: 4.89 },
  { name: 'Nigeria', lat: 9.08, lng: 8.68 },
  { name: 'Norway', lat: 59.91, lng: 10.75 },
  { name: 'Pakistan', lat: 30.38, lng: 69.35 },
  { name: 'Peru', lat: -12.05, lng: -77.05 },
  { name: 'Poland', lat: 52.23, lng: 21.01 },
  { name: 'Portugal', lat: 38.72, lng: -9.14 },
  { name: 'Romania', lat: 44.43, lng: 26.1 },
  { name: 'Russia', lat: 60, lng: 90 },
  { name: 'Scotland', lat: 55.86, lng: -4.25 },
  { name: 'South Africa', lat: -26.2, lng: 28.04 },
  { name: 'South Korea', lat: 37.57, lng: 126.98 },
  { name: 'Spain', lat: 40.42, lng: -3.7 },
  { name: 'Sweden', lat: 59.33, lng: 18.07 },
  { name: 'Switzerland', lat: 46.82, lng: 8.23 },
  { name: 'Turkey', lat: 39.93, lng: 32.85 },
  { name: 'United Kingdom', lat: 54, lng: -2 },
  { name: 'United States', lat: 39, lng: -98 },
  { name: 'Wales', lat: 51.48, lng: -3.18 },
];

// Merge globe countries with extended list. Globe names take precedence for lat/lng when matched.
const byName = new Map<string, CountryOption>();

for (const c of GLOBE_COUNTRIES) {
  byName.set(c.name, { name: c.name, lat: c.lat, lng: c.lng });
}
for (const c of EXTENDED) {
  if (!byName.has(c.name)) {
    byName.set(c.name, c);
  }
}

export const COUNTRY_OPTIONS: CountryOption[] = Array.from(byName.values()).sort((a, b) =>
  a.name.localeCompare(b.name)
);

/** Lookup by name (handles USA -> United States) */
export function getCountryByName(name: string): CountryOption | undefined {
  if (!name || name === 'Other') return undefined;
  const n = name.trim();
  const found = COUNTRY_OPTIONS.find((c) => c.name === n);
  if (found) return found;
  if (n === 'USA') return COUNTRY_OPTIONS.find((c) => c.name === 'United States');
  return found;
}
