/**
 * BookMap API server — auth, books, tags, session.
 */

import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import { connectDb } from './db.js';
import { authRouter } from './routes/auth.js';
import { ownerRouter } from './routes/owner.js';
import { portfolioRouter } from './routes/portfolio.js';

const PORT = process.env.PORT ?? 3001;

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '12mb' }));
app.use(
  session({
    secret: process.env.SESSION_SECRET ?? 'dev-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const projectRoot = path.basename(__dirname) === 'dist' ? path.resolve(serverRoot, '..') : serverRoot;
app.use('/book-covers', express.static(path.join(projectRoot, 'public', 'book-covers')));
app.use('/generated-thumbnails', express.static(path.join(projectRoot, 'public', 'generated-thumbnails')));

app.use('/api/auth', authRouter);
app.use('/api/owner', ownerRouter);
app.use('/api/portfolio', portfolioRouter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function start() {
  await connectDb();
  app.listen(PORT, () => {
    console.log(`BookMap API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
