import type { Video } from '../types/video';

const api = (path: string) => path;
const FALLBACK_OWNER_THUMBNAIL = '/book-covers/placeholder.svg';

export interface ArtistProfileDto {
  avatarSrc: string;
  name: string;
  role: string;
  bio: string;
  instagramUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  email: string;
  avatarZoom: number;
  avatarOffsetX: number;
  avatarOffsetY: number;
}

export interface CityPlacementDto {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
}

export interface OwnerMovieDto {
  id: string;
  title: string;
  country: string;
  stateOrRegion: string;
  city: string;
  notes: string;
  tags: string[];
  latitude: number;
  longitude: number;
  aspectRatio: '16:9' | '5:4' | '4:5' | '9:16';
  localFilePath: string;
  thumbnailPath: string;
  sortOrder: number;
  exists: boolean;
  fileMissingMessage: string | null;
  streamUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

function dtoToVideo(movie: OwnerMovieDto): Video {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const backendOrigin =
    typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:3001` : '';
  let filePath = '';
  if (movie.exists && movie.streamUrl) {
    filePath = movie.streamUrl.startsWith('http') ? movie.streamUrl : `${origin}${movie.streamUrl}`;
  }

  const normalizedThumb = (movie.thumbnailPath ?? '').trim();
  const resolvedThumbnail =
    normalizedThumb.length === 0
      ? FALLBACK_OWNER_THUMBNAIL
      : normalizedThumb.startsWith('data:') || normalizedThumb.startsWith('http')
        ? normalizedThumb
        : normalizedThumb.startsWith('/generated-thumbnails/')
          ? `${backendOrigin}${normalizedThumb}`
          : normalizedThumb;
  return {
    id: `owner-${movie.id}`,
    title: movie.title,
    filePath,
    thumbnailPath: resolvedThumbnail,
    countryCode: movie.country.toLowerCase().slice(0, 2),
    country: movie.country,
    stateOrRegionCode: movie.stateOrRegion.toLowerCase().slice(0, 3),
    stateOrRegion: movie.stateOrRegion,
    city: movie.city || undefined,
    latitude: movie.latitude,
    longitude: movie.longitude,
    location: {
      lat: movie.latitude,
      lng: movie.longitude,
      country: movie.country,
      stateOrRegion: movie.stateOrRegion,
    },
    notes: movie.notes || undefined,
    tags: movie.tags?.length ? movie.tags : undefined,
    aspectRatio: movie.aspectRatio,
    sortOrder: movie.sortOrder,
    ownerFileMissing: !movie.exists,
    ownerFileMissingMessage: movie.fileMissingMessage ?? undefined,
    ownerLocalPath: movie.localFilePath,
    createdAt: movie.createdAt ?? undefined,
    updatedAt: movie.updatedAt ?? undefined,
  };
}

export async function ownerLogin(password: string): Promise<boolean> {
  const res = await fetch(api('/api/owner/login'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return res.ok;
}

export async function ownerLogout(): Promise<void> {
  await fetch(api('/api/owner/logout'), {
    method: 'POST',
    credentials: 'include',
  });
}

export async function repairOwnerMovieThumbnails(): Promise<void> {
  await fetch(api('/api/owner/movies/repair-thumbnails'), {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchOwnerMovies(): Promise<Video[]> {
  const res = await fetch(api('/api/owner/movies'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Could not fetch owner movies');
  }
  const data = (await res.json()) as { movies: OwnerMovieDto[] };
  return data.movies.map(dtoToVideo);
}

export async function fetchPortfolioMovies(): Promise<Video[]> {
  const res = await fetch(api('/api/portfolio/movies'));
  if (!res.ok) {
    throw new Error('Could not fetch portfolio movies');
  }
  const data = (await res.json()) as { movies: OwnerMovieDto[] };
  return data.movies.map(dtoToVideo);
}

export interface CreateOwnerMovieInput {
  title: string;
  localFilePath: string;
  country: string;
  stateOrRegion: string;
  city?: string;
  notes?: string;
  tags?: string[];
  latitude: number;
  longitude: number;
  aspectRatio?: '16:9' | '5:4' | '4:5' | '9:16';
  thumbnailPath?: string;
  sortOrder?: number;
}

export async function createOwnerMovie(input: CreateOwnerMovieInput): Promise<Video> {
  const res = await fetch(api('/api/owner/movies'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const raw = await res.text();
    let parsedError = '';
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      parsedError = parsed.error ?? '';
    } catch {
      parsedError = raw.trim();
    }
    throw new Error(parsedError || `Could not create owner video (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { movie: OwnerMovieDto };
  return dtoToVideo(data.movie);
}

export function ownerVideoIdToMongoId(videoId: string): string | null {
  if (!videoId.startsWith('owner-')) return null;
  return videoId.slice('owner-'.length);
}

export async function updateOwnerMovie(
  videoId: string,
  patch: Partial<CreateOwnerMovieInput> & { sortOrder?: number }
): Promise<Video> {
  const mongoId = ownerVideoIdToMongoId(videoId);
  if (!mongoId) throw new Error('Invalid owner video id');
  const res = await fetch(api(`/api/owner/movies/${mongoId}`), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? 'Could not update owner video');
  }
  const data = (await res.json()) as { movie: OwnerMovieDto };
  return dtoToVideo(data.movie);
}

export async function deleteOwnerMovie(videoId: string): Promise<void> {
  const mongoId = ownerVideoIdToMongoId(videoId);
  if (!mongoId) throw new Error('Invalid owner video id');
  const res = await fetch(api(`/api/owner/movies/${mongoId}`), {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? 'Could not delete owner video');
  }
}

export async function fetchPortfolioClusterScales(): Promise<Record<string, number>> {
  const res = await fetch(api('/api/portfolio/cluster-scales'));
  if (!res.ok) {
    throw new Error('Could not fetch cluster scales');
  }
  const data = (await res.json()) as { scales?: Record<string, number> };
  return data.scales ?? {};
}

export async function saveOwnerClusterScale(key: string, value: number): Promise<void> {
  const res = await fetch(api(`/api/owner/cluster-scales/${encodeURIComponent(key)}`), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? 'Could not save cluster scale');
  }
}

export async function fetchCityPlacements(): Promise<Record<string, CityPlacementDto>> {
  const res = await fetch(api('/api/portfolio/city-placements'));
  if (!res.ok) {
    throw new Error('Could not fetch city placement settings');
  }
  const data = (await res.json()) as { placements?: Record<string, CityPlacementDto> };
  return data.placements ?? {};
}

export async function saveOwnerCityPlacement(
  key: string,
  payload: CityPlacementDto
): Promise<CityPlacementDto> {
  const res = await fetch(api(`/api/owner/city-placements/${encodeURIComponent(key)}`), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? 'Could not save city placement');
  }
  const data = (await res.json()) as CityPlacementDto;
  return {
    enabled: Boolean(data.enabled),
    latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
    longitude: typeof data.longitude === 'number' ? data.longitude : undefined,
  };
}

export async function fetchArtistProfile(): Promise<ArtistProfileDto> {
  const res = await fetch(api('/api/portfolio/artist-profile'));
  if (!res.ok) {
    throw new Error('Could not fetch artist profile');
  }
  const data = (await res.json()) as { profile: ArtistProfileDto };
  return data.profile;
}

export async function saveArtistProfile(
  patch: Partial<ArtistProfileDto>
): Promise<ArtistProfileDto> {
  const res = await fetch(api('/api/owner/artist-profile'), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? 'Could not save artist profile');
  }
  const data = (await res.json()) as { profile: ArtistProfileDto };
  return data.profile;
}
