import { Router, type Request, type Response } from 'express';
import * as userService from '../services/userService.js';
import * as storage from '../services/storage.js';
import { authenticateToken, requireAdmin, type AuthRequest } from '../middleware/auth.js';
import { uploadToQiniu } from '../services/qiniu.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = process.env.DATA_DIR || './data';
const HERO_FILE = path.join(DATA_DIR, 'hero.json');

async function getHeroUrl(): Promise<string | null> {
  try {
    if (existsSync(HERO_FILE)) {
      const data = await fs.readFile(HERO_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      return parsed.url || null;
    }
  } catch {}
  return null;
}

async function saveHeroUrl(url: string): Promise<void> {
  const dir = path.dirname(HERO_FILE);
  if (!existsSync(dir)) await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(HERO_FILE, JSON.stringify({ url, updatedAt: new Date().toISOString() }));
}

// --- Public Hero Image (no auth required) ---
router.get('/hero', async (_req: Request, res: Response) => {
  try {
    const url = await getHeroUrl();
    res.json({ url });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get hero image' });
  }
});

// 所有 admin 路由都需要认证 + admin 角色
router.use(authenticateToken);
router.use(requireAdmin);

// --- Hero Image Management (admin only) ---

router.post('/hero', async (req: Request, res: Response) => {
  try {
    const { image } = req.body;
    if (!image) return res.status(400).json({ error: 'Image data required' });

    // Remove data URL prefix if present
    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    // Upload to Qiniu
    const url = await uploadToQiniu(buffer, 'hero.jpg', 'admin');
    await saveHeroUrl(url);

    res.json({ url });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/hero', async (_req: Request, res: Response) => {
  try {
    await saveHeroUrl('');
    res.json({ message: 'Hero image removed' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove hero image' });
  }
});

// --- 用户管理 ---

// --- 用户管理 ---

router.get('/users', async (_req: Request, res: Response, next) => {
  try {
    const users = await userService.getAllUsers();
    res.json(users);
  } catch (error) {
    next(error);
  }
});

router.post('/users', async (req: AuthRequest, res, next) => {
  try {
    const { username, email, password, role } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'username, email, and password are required' });
    }
    const user = await userService.createUser(username, email, password, role || 'regular');
    const { passwordHash: _, ...safeUser } = user;
    res.status(201).json(safeUser);
  } catch (error: any) {
    if (error.message === 'Username already exists') {
      return res.status(409).json({ error: error.message });
    }
    next(error);
  }
});

router.delete('/users/:id', async (req: AuthRequest, res, next) => {
  try {
    if (req.params.id === userService.ADMIN_USER_ID) {
      return res.status(400).json({ error: 'Cannot delete admin account' });
    }
    const success = await userService.deleteUser(req.params.id);
    if (!success) return res.status(404).json({ error: 'User not found' });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

router.put('/users/:id/reset-password', async (req: AuthRequest, res, next) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword) return res.status(400).json({ error: 'newPassword required' });
    const success = await userService.resetUserPassword(req.params.id, newPassword);
    if (!success) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    next(error);
  }
});

// --- 模板管理 ---

router.delete('/templates/:id', async (req: AuthRequest, res, next) => {
  try {
    const success = await storage.deleteTemplate(req.params.id);
    if (!success) return res.status(404).json({ error: 'Template not found' });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
