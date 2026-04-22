import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { OwnerMovie } from '../models/OwnerMovie.js';
import { ClusterScale } from '../models/ClusterScale.js';
import { ArtistProfile } from '../models/ArtistProfile.js';
import { CityPlacement } from '../models/CityPlacement.js';

declare module 'express-session' {
  interface SessionData {
    ownerMode?: boolean;
  }
}

const OWNER_PASSWORD = process.env.OWNER_PASSWORD ?? '1234567890';
const FALLBACK_THUMBNAIL_PATH = '/book-covers/placeholder.svg';
const runExecFile = promisify(execFile);
const PROFILE_KEY = 'main';

function requireOwner(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.ownerMode) {
    res.status(401).json({ error: 'Owner mode required' });
    return;
  }
  next();
}

export const ownerRouter = Router();

async function generateThumbnailFromVideo(localFilePath: string, outputFilePath: string): Promise<boolean> {
  try {
    await runExecFile('ffmpeg', [
      '-y',
      '-ss',
      '00:00:00.500',
      '-i',
      localFilePath,
      '-frames:v',
      '1',
      '-vf',
      'scale=640:-1',
      outputFilePath,
    ]);
    return fs.existsSync(outputFilePath);
  } catch {
    return false;
  }
}

async function ensureThumbnailPath(
  movieId: string,
  localFilePath: string,
  currentThumbnailPath?: string | null
): Promise<string> {
  const normalized = typeof currentThumbnailPath === 'string' ? currentThumbnailPath.trim() : '';
  if (normalized.length > 0) return normalized;
  if (!localFilePath || !fs.existsSync(localFilePath)) return FALLBACK_THUMBNAIL_PATH;

  const generatedDir = path.join(process.cwd(), '..', 'public', 'generated-thumbnails');
  const outputFileName = `${movieId}.jpg`;
  const outputFilePath = path.join(generatedDir, outputFileName);
  const publicPath = `/generated-thumbnails/${outputFileName}`;

  try {
    fs.mkdirSync(generatedDir, { recursive: true });
    if (fs.existsSync(outputFilePath)) return publicPath;
    const generated = await generateThumbnailFromVideo(localFilePath, outputFilePath);
    return generated ? publicPath : FALLBACK_THUMBNAIL_PATH;
  } catch {
    return FALLBACK_THUMBNAIL_PATH;
  }
}

ownerRouter.post('/login', (req, res) => {
  const { password } = req.body ?? {};
  if (password !== OWNER_PASSWORD) {
    res.status(401).json({ error: 'Invalid password' });
    return;
  }
  req.session!.ownerMode = true;
  res.json({ ok: true });
});

ownerRouter.post('/logout', (req, res) => {
  if (req.session) req.session.ownerMode = false;
  res.json({ ok: true });
});

ownerRouter.patch('/artist-profile', requireOwner, async (req, res) => {
  try {
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.avatarSrc === 'string') patch.avatarSrc = body.avatarSrc;
    if (typeof body.name === 'string') patch.name = body.name.trim();
    if (typeof body.role === 'string') patch.role = body.role.trim();
    if (typeof body.bio === 'string') patch.bio = body.bio;
    if (typeof body.instagramUrl === 'string') patch.instagramUrl = body.instagramUrl.trim();
    if (typeof body.linkedinUrl === 'string') patch.linkedinUrl = body.linkedinUrl.trim();
    if (typeof body.portfolioUrl === 'string') patch.portfolioUrl = body.portfolioUrl.trim();
    if (typeof body.email === 'string') patch.email = body.email.trim();
    if (body.avatarZoom !== undefined) patch.avatarZoom = Number(body.avatarZoom);
    if (body.avatarOffsetX !== undefined) patch.avatarOffsetX = Number(body.avatarOffsetX);
    if (body.avatarOffsetY !== undefined) patch.avatarOffsetY = Number(body.avatarOffsetY);

    const doc = await ArtistProfile.findOneAndUpdate(
      { key: PROFILE_KEY },
      { $set: { key: PROFILE_KEY, ...patch } },
      { upsert: true, new: true }
    ).lean();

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
    res.status(500).json({ error: 'Failed to save artist profile' });
  }
});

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
    streamUrl: exists ? `/api/owner/movies/${id}/file` : null,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

ownerRouter.get('/movies', requireOwner, async (_req, res) => {
  try {
    const rows = await OwnerMovie.find().sort({ sortOrder: 1, createdAt: 1 });
    await Promise.all(
      rows.map(async (row) => {
        const nextThumb = await ensureThumbnailPath(String(row._id), row.localFilePath, row.thumbnailPath);
        if (row.thumbnailPath !== nextThumb) {
          row.thumbnailPath = nextThumb;
          await row.save();
        }
      })
    );
    const leanRows = rows.map((row) => row.toObject());
    const movies = leanRows.map((row) => mapRow(row as Parameters<typeof mapRow>[0]));
    res.json({ movies });
  } catch {
    res.status(500).json({ error: 'Failed to load owner movies' });
  }
});

ownerRouter.post('/movies/repair-thumbnails', requireOwner, async (_req, res) => {
  try {
    const rows = await OwnerMovie.find();
    let repaired = 0;
    await Promise.all(
      rows.map(async (row) => {
        const nextThumb = await ensureThumbnailPath(String(row._id), row.localFilePath, row.thumbnailPath);
        if (row.thumbnailPath !== nextThumb) {
          row.thumbnailPath = nextThumb;
          await row.save();
          repaired += 1;
        }
      })
    );
    res.json({ ok: true, repaired });
  } catch {
    res.status(500).json({ error: 'Failed to repair thumbnails' });
  }
});

ownerRouter.post('/movies', requireOwner, async (req, res) => {
  try {
    const body = req.body ?? {};
    console.info('[owner:create] incoming payload', {
      title: body.title,
      localFilePath: body.localFilePath,
      country: body.country,
      stateOrRegion: body.stateOrRegion,
      city: body.city,
      latitude: body.latitude,
      longitude: body.longitude,
      aspectRatio: body.aspectRatio,
      hasThumbnailPath: typeof body.thumbnailPath === 'string' && body.thumbnailPath.trim().length > 0,
    });

    const localFilePath = typeof body.localFilePath === 'string' ? body.localFilePath.trim() : '';
    if (!localFilePath) {
      res.status(400).json({ error: 'localFilePath is required' });
      return;
    }
    if (!path.isAbsolute(localFilePath)) {
      res.status(400).json({ error: 'localFilePath must be an absolute path' });
      return;
    }
    if (!fs.existsSync(localFilePath)) {
      res.status(400).json({ error: `local file does not exist: ${localFilePath}` });
      return;
    }
    const ext = path.extname(localFilePath).toLowerCase();
    const allowedVideoExt = new Set(['.mov', '.mp4', '.m4v', '.webm']);
    if (!allowedVideoExt.has(ext)) {
      res.status(400).json({ error: `unsupported video extension: ${ext || '(none)'}` });
      return;
    }
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : 'Untitled';
    const country = typeof body.country === 'string' ? body.country.trim() : '';
    const stateOrRegion = typeof body.stateOrRegion === 'string' ? body.stateOrRegion.trim() : '';
    if (!country) {
      res.status(400).json({ error: 'country is required' });
      return;
    }
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes : '';
    const tags = Array.isArray(body.tags) ? body.tags.filter((t: unknown) => typeof t === 'string') : [];
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: 'latitude and longitude must be numbers' });
      return;
    }
    const aspectRatio =
      body.aspectRatio === '5:4' || body.aspectRatio === '4:5' || body.aspectRatio === '9:16'
        ? body.aspectRatio
        : '16:9';
    const providedThumbnailPath = typeof body.thumbnailPath === 'string' ? body.thumbnailPath : '';
    const maxOrder = await OwnerMovie.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
    const sortOrder = typeof body.sortOrder === 'number' ? body.sortOrder : (maxOrder?.sortOrder ?? -1) + 1;

    const doc = await OwnerMovie.create({
      title,
      country,
      stateOrRegion,
      city,
      notes,
      tags,
      latitude,
      longitude,
      aspectRatio,
      localFilePath,
      thumbnailPath: providedThumbnailPath || FALLBACK_THUMBNAIL_PATH,
      sortOrder,
    });

    // Decouple thumbnail generation from create success.
    // The record should be created even if thumbnail generation later fails.
    void (async () => {
      try {
        const nextThumb = await ensureThumbnailPath(String(doc._id), localFilePath, providedThumbnailPath);
        if (doc.thumbnailPath !== nextThumb) {
          doc.thumbnailPath = nextThumb;
          await doc.save();
        }
      } catch (thumbErr) {
        console.error('[owner:create] thumbnail repair failed', {
          movieId: String(doc._id),
          localFilePath,
          error: thumbErr instanceof Error ? thumbErr.message : String(thumbErr),
        });
      }
    })();

    const row = await OwnerMovie.findById(doc._id).lean();
    if (!row) {
      res.status(500).json({ error: 'Failed to load created movie' });
      return;
    }
    console.info('[owner:create] movie created', {
      movieId: String(doc._id),
      localFilePath,
      thumbnailPath: row.thumbnailPath,
    });
    res.status(201).json({ movie: mapRow(row as Parameters<typeof mapRow>[0]) });
  } catch (error) {
    console.error('[owner:create] failed', error);
    const message =
      error instanceof Error ? error.message : 'Failed to create owner movie';
    if (message.toLowerCase().includes('validation failed')) {
      res.status(400).json({ error: `Mongo validation failed: ${message}` });
      return;
    }
    res.status(500).json({ error: message });
  }
});

ownerRouter.patch('/movies/:id', requireOwner, async (req, res) => {
  try {
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.title === 'string') patch.title = body.title.trim();
    if (typeof body.localFilePath === 'string') patch.localFilePath = body.localFilePath.trim();
    if (typeof body.country === 'string') patch.country = body.country.trim();
    if (typeof body.stateOrRegion === 'string') patch.stateOrRegion = body.stateOrRegion.trim();
    if (typeof body.city === 'string') patch.city = body.city.trim();
    if (typeof body.notes === 'string') patch.notes = body.notes;
    if (Array.isArray(body.tags)) patch.tags = body.tags.filter((t: unknown) => typeof t === 'string');
    if (body.latitude !== undefined) patch.latitude = Number(body.latitude);
    if (body.longitude !== undefined) patch.longitude = Number(body.longitude);
    if (body.aspectRatio === '16:9' || body.aspectRatio === '5:4' || body.aspectRatio === '4:5' || body.aspectRatio === '9:16') {
      patch.aspectRatio = body.aspectRatio;
    }
    if (typeof body.thumbnailPath === 'string') patch.thumbnailPath = body.thumbnailPath;
    if (typeof body.sortOrder === 'number') patch.sortOrder = body.sortOrder;

    const updated = await OwnerMovie.findByIdAndUpdate(req.params.id, { $set: patch }, { new: true }).lean();
    if (!updated) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    res.json({ movie: mapRow(updated as Parameters<typeof mapRow>[0]) });
  } catch {
    res.status(500).json({ error: 'Failed to update owner movie' });
  }
});

ownerRouter.delete('/movies/:id', requireOwner, async (req, res) => {
  try {
    const result = await OwnerMovie.findByIdAndDelete(req.params.id);
    if (!result) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete owner movie' });
  }
});

ownerRouter.get('/movies/:id/file', requireOwner, async (req, res) => {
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
    res.status(500).json({ error: 'Failed to read owner movie file' });
  }
});

ownerRouter.patch('/cluster-scales/:key', requireOwner, async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.key ?? '').trim();
    if (!key) {
      res.status(400).json({ error: 'cluster key is required' });
      return;
    }
    const value = Number(req.body?.value);
    if (!Number.isFinite(value)) {
      res.status(400).json({ error: 'value must be a number' });
      return;
    }
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    const doc = await ClusterScale.findOneAndUpdate(
      { key },
      { $set: { key, value: clamped } },
      { upsert: true, new: true }
    ).lean();
    res.json({ key: doc?.key ?? key, value: doc?.value ?? clamped });
  } catch {
    res.status(500).json({ error: 'Failed to save cluster scale setting' });
  }
});

ownerRouter.patch('/city-placements/:key', requireOwner, async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.key ?? '').trim();
    if (!key) {
      res.status(400).json({ error: 'city placement key is required' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    const latitude = req.body?.latitude === undefined ? undefined : Number(req.body.latitude);
    const longitude = req.body?.longitude === undefined ? undefined : Number(req.body.longitude);
    const patch: Record<string, unknown> = { key, enabled };
    if (req.body?.latitude !== undefined && Number.isFinite(latitude)) {
      patch.latitude = latitude;
    }
    if (req.body?.longitude !== undefined && Number.isFinite(longitude)) {
      patch.longitude = longitude;
    }
    const doc = await CityPlacement.findOneAndUpdate(
      { key },
      { $set: patch },
      { upsert: true, new: true }
    ).lean();
    res.json({
      key: doc?.key ?? key,
      enabled: Boolean(doc?.enabled ?? enabled),
      latitude: typeof doc?.latitude === 'number' ? doc.latitude : undefined,
      longitude: typeof doc?.longitude === 'number' ? doc.longitude : undefined,
    });
  } catch {
    res.status(500).json({ error: 'Failed to save city placement setting' });
  }
});
