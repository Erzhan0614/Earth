export interface CountryOption {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

export interface RegionOption {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

let geoModulePromise: Promise<typeof import('country-state-city')> | null = null;
let countriesCache: CountryOption[] | null = null;

const statesByCountryCodeCache = new Map<string, RegionOption[]>();
const cityCountByStateKeyCache = new Map<string, number>();
const MAX_REGION_COUNTRY_DISTANCE_KM = 4000;

function toStateKey(countryCode: string, stateCode: string): string {
  return `${countryCode}:${stateCode}`;
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  return r * c;
}

async function getGeoModule() {
  if (!geoModulePromise) {
    geoModulePromise = import('country-state-city');
  }
  return geoModulePromise;
}

export async function getCountries(): Promise<CountryOption[]> {
  if (countriesCache) return countriesCache;
  const { Country } = await getGeoModule();
  countriesCache = Country.getAllCountries()
    .map((country) => ({
      code: country.isoCode,
      name: country.name,
      lat: Number(country.latitude) || 0,
      lng: Number(country.longitude) || 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return countriesCache;
}

export async function getRegionsForCountry(countryCode: string): Promise<RegionOption[]> {
  if (!countryCode) return [];
  if (statesByCountryCodeCache.has(countryCode)) {
    return statesByCountryCodeCache.get(countryCode)!;
  }
  const { State } = await getGeoModule();
  const regions = State.getStatesOfCountry(countryCode)
    .map((state) => ({
      code: state.isoCode,
      name: state.name,
      lat: Number(state.latitude) || 0,
      lng: Number(state.longitude) || 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  statesByCountryCodeCache.set(countryCode, regions);
  return regions;
}

export async function resolveCountryRegionAnchor(countryCode: string, regionCode: string): Promise<{
  lat: number;
  lng: number;
} | null> {
  const countries = await getCountries();
  const country = countries.find((item) => item.code === countryCode);
  if (!country) return null;
  if (!regionCode) {
    return { lat: country.lat, lng: country.lng };
  }
  const regions = await getRegionsForCountry(countryCode);
  const region = regions.find((item) => item.code === regionCode);
  if (!region) return { lat: country.lat, lng: country.lng };

  const lat = Number.isFinite(region.lat) && region.lat !== 0 ? region.lat : country.lat;
  const lng = Number.isFinite(region.lng) && region.lng !== 0 ? region.lng : country.lng;
  // Some upstream geo rows are known-bad (e.g. CN/Hunan pointing to US).
  // If region coordinate is implausibly far from country center, use country anchor.
  const km = haversineKm({ lat, lng }, { lat: country.lat, lng: country.lng });
  if (!Number.isFinite(km) || km > MAX_REGION_COUNTRY_DISTANCE_KM) {
    return { lat: country.lat, lng: country.lng };
  }
  return { lat, lng };
}

// Prepared for future city-level selection/search without loading all cities in UI.
export async function getCitiesForRegion(countryCode: string, regionCode: string) {
  const { City } = await getGeoModule();
  return City.getCitiesOfState(countryCode, regionCode);
}

export async function getCityCountForRegion(countryCode: string, regionCode: string): Promise<number> {
  const key = toStateKey(countryCode, regionCode);
  if (cityCountByStateKeyCache.has(key)) return cityCountByStateKeyCache.get(key)!;
  const count = (await getCitiesForRegion(countryCode, regionCode)).length;
  cityCountByStateKeyCache.set(key, count);
  return count;
}
