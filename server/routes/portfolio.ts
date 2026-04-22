import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { OwnerMovie } from '../models/OwnerMovie.js';
import { ClusterScale } from '../models/ClusterScale.js';
import { ArtistProfile } from '../models/ArtistProfile.js';
import { CityPlacement } from '../models/CityPlacement.js';
import { generateArtworkAwareReply, type ChatTurn, type ChatContextPayload } from '../services/chatAgent.js';

export const portfolioRouter = Router();
const FALLBACK_THUMBNAIL_PATH = '/book-covers/placeholder.svg';
const PROFILE_KEY = 'main';

function mapRow(row: {
  _id: unknown;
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
  createdAt?: Date;
  updatedAt?: Date;
}) {
  const exists = fs.existsSync(row.localFilePath);
  const id = String(row._id);
  return {
    id,
    title: row.title,
    country: row.country,
    stateOrRegion: row.stateOrRegion,
    city: row.city,
    notes: row.notes,
    tags: row.tags ?? [],
    latitude: row.latitude,
    longitude: row.longitude,
    aspectRatio: row.aspectRatio,
    localFilePath: row.localFilePath,
    thumbnailPath: (row.thumbnailPath ?? '').trim() || FALLBACK_THUMBNAIL_PATH,
    sortOrder: row.sortOrder,
    exists,
    fileMissingMessage: exists ? null : 'File not found at saved path on this machine',
    streamUrl: exists ? `/api/portfolio/movies/${id}/file` : null,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

portfolioRouter.get('/movies', async (_req, res) => {
  try {
    const rows = await OwnerMovie.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
    const movies = rows.map((row) => mapRow(row as Parameters<typeof mapRow>[0]));
    res.json({ movies });
  } catch {
    res.status(500).json({ error: 'Failed to load portfolio movies' });
  }
});

portfolioRouter.get('/movies/:id/file', async (req, res) => {
  try {
    const movie = await OwnerMovie.findById(req.params.id).lean();
    if (!movie) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    const filePath = movie.localFilePath;
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Local movie file is missing' });
      return;
    }
    res.sendFile(path.resolve(filePath));
  } catch {
    res.status(500).json({ error: 'Failed to read portfolio movie file' });
  }
});

portfolioRouter.get('/cluster-scales', async (_req, res) => {
  try {
    const rows = await ClusterScale.find().lean();
    const scales = rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.key] = row.value;
      return acc;
    }, {});
    res.json({ scales });
  } catch {
    res.status(500).json({ error: 'Failed to load cluster scale settings' });
  }
});

portfolioRouter.get('/artist-profile', async (_req, res) => {
  try {
    const doc = await ArtistProfile.findOne({ key: PROFILE_KEY }).lean();
    res.json({
      profile: {
        avatarSrc: doc?.avatarSrc ?? '/favicon.svg',
        name: doc?.name ?? 'Erzhan (Jerry) Jiang',
        role: doc?.role ?? 'Cinematographer / Visual Artist',
        bio:
          doc?.bio ??
          'Erzhan earned his undergraduate degree in California, United States, and has now moved back to Shanghai, China. This website is dedicated to his works.',
        instagramUrl: doc?.instagramUrl ?? 'https://www.instagram.com/hazakura_14/',
        linkedinUrl: doc?.linkedinUrl ?? 'https://www.linkedin.com/in/jerryerzhan',
        portfolioUrl: doc?.portfolioUrl ?? '#',
        email: doc?.email ?? 'erzhanjiang@outlook.com',
        avatarZoom: doc?.avatarZoom ?? 1,
        avatarOffsetX: doc?.avatarOffsetX ?? 0,
        avatarOffsetY: doc?.avatarOffsetY ?? 0,
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to load artist profile' });
  }
});

portfolioRouter.get('/city-placements', async (_req, res) => {
  try {
    const rows = await CityPlacement.find().lean();
    const placements = rows.reduce<Record<string, { enabled: boolean; latitude?: number; longitude?: number }>>((acc, row) => {
      acc[row.key] = {
        enabled: Boolean(row.enabled),
        latitude: typeof row.latitude === 'number' ? row.latitude : undefined,
        longitude: typeof row.longitude === 'number' ? row.longitude : undefined,
      };
      return acc;
    }, {} as Record<string, { enabled: boolean; latitude?: number; longitude?: number }>);
    res.json({ placements });
  } catch {
    res.status(500).json({ error: 'Failed to load city placement settings' });
  }
});

portfolioRouter.post('/chat', async (req, res) => {
  try {
    const body = req.body as {
      message?: string;
      history?: ChatTurn[];
      context?: ChatContextPayload;
    };
    const message = (body.message ?? '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }
    const payload = await generateArtworkAwareReply({
      message,
      history: Array.isArray(body.history) ? body.history : [],
      context:
        body.context && Array.isArray(body.context.artworks)
          ? body.context
          : { artworks: [] },
    });
    res.json(payload);
  } catch {
    res.status(500).json({
      reply:
        "I can help you navigate the work and reflect on what you're seeing. Try asking about a specific piece, location, or visual mood.",
    });
  }
});
