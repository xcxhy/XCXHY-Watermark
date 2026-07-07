import { Router } from 'express';
import jwt from 'jsonwebtoken';
import * as userService from '../services/userService.js';
import type { AuthRequest } from '../middleware/auth.js';

const router = Router();
const TOKEN_EXPIRY = '30d';

// 注册
router.post('/register', async (req, res, next) => {
  try {
    const { username, email, phone, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    if (!email && !phone) {
      return res.status(400).json({ error: 'email or phone is required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const user = await userService.createUser(username, email || '', password, 'regular', phone);
    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET!,
      { expiresIn: TOKEN_EXPIRY }
    );

    res.status(201).json({
      token,
      user: { id: user.id, username: user.username, email: user.email, phone: user.phone, role: user.role },
    });
  } catch (error: any) {
    if (error.message === 'Username already exists') {
      return res.status(409).json({ error: error.message });
    }
    next(error);
  }
});

// 登录
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }

    const user = await userService.findUserByUsername(username);
    if (!user || !await userService.verifyPassword(user, password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET!,
      { expiresIn: TOKEN_EXPIRY }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
    });
  } catch (error) {
    next(error);
  }
});

// 获取当前用户信息
router.get('/me', async (req: AuthRequest, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    const user = await userService.findUserById(decoded.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { passwordHash: _, ...safeUser } = user;
    res.json(safeUser);
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// 修改密码
router.put('/password', async (req: AuthRequest, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    const { oldPassword, newPassword } = req.body;

    const success = await userService.changePassword(decoded.userId, oldPassword, newPassword);
    if (!success) return res.status(400).json({ error: 'Invalid old password' });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
