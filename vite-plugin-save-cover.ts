/**
 * Vite plugin — exposes POST /api/save-cover to fetch and store book cover images locally.
 * Used when users add books from search; keeps covers in public/book-covers/.
 */

import type { Plugin } from 'vite';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

const COVERS_DIR = 'public/book-covers';

export function saveCoverPlugin(): Plugin {
  return {
    name: 'save-cover',
    configureServer(server) {
      server.middlewares.use('/api/save-cover', async (req, res, next) => {
        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', async () => {
          try {
            const { url, bookId } = JSON.parse(body || '{}');
            if (!url || typeof url !== 'string' || !bookId || typeof bookId !== 'string') {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'url and bookId required' }));
              return;
            }

            // Sanitize bookId for filename
            const safeId = bookId.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 64);
            if (!safeId) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Invalid bookId' }));
              return;
            }

            const res2 = await fetch(url, { redirect: 'follow' });
            if (!res2.ok) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Failed to fetch cover image' }));
              return;
            }

            const buf = await res2.arrayBuffer();
            const root = process.cwd();
            const dir = path.join(root, COVERS_DIR);
            await mkdir(dir, { recursive: true });
            const ext = url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i) ? url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i)![1].toLowerCase() : 'jpg';
            const filename = `${safeId}.${ext === 'jpeg' ? 'jpg' : ext}`;
            const filepath = path.join(dir, filename);
            await writeFile(filepath, Buffer.from(buf));

            const localPath = `/book-covers/${filename}`;
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ localPath }));
          } catch (e) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: String(e) }));
          }
        });
      });
    },
  };
}
