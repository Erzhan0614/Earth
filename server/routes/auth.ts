import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/signup', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || password.length < 6) {
      res.status(400).json({ error: 'Invalid email or password (min 6 characters)' });
      return;
    }
    const existing = await User.findOne({ email: trimmed });
    if (existing) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ email: trimmed, passwordHash });
    req.session!.userId = user._id.toString();
    res.status(201).json({ user: { id: user._id.toString(), email: user.email } });
  } catch (e) {
    console.error('Signup error:', e);
    res.status(500).json({ error: 'Signup failed' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    req.session!.userId = user._id.toString();
    res.json({ user: { id: user._id.toString(), email: user.email } });
  } catch (e) {
    console.error('Login error:', e);
    res.status(500).json({ error: 'Login failed' });
  }
});

authRouter.post('/logout', (req, res) => {
  req.session?.destroy(() => {});
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session!.userId)
      .select('email')
      .lean();
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({ user: { id: user._id.toString(), email: user.email } });
  } catch (e) {
    res.status(500).json({ error: 'Server error' });
  }
});
