import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import type { User, UserRole } from '../types/index.js';

const DATA_DIR = process.env.DATA_DIR || './data';
const USERS_FILE = path.join(DATA_DIR, 'users.json');

async function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
  if (!existsSync(USERS_FILE)) {
    await fs.writeFile(USERS_FILE, JSON.stringify([], null, 2));
  }
}

async function loadUsers(): Promise<User[]> {
  await ensureDataDir();
  const data = await fs.readFile(USERS_FILE, 'utf-8');
  return JSON.parse(data);
}

async function saveUsers(users: User[]): Promise<void> {
  await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2));
}

function stripPasswordHash(user: User): Omit<User, 'passwordHash'> {
  const { passwordHash: _, ...safeUser } = user;
  return safeUser;
}

// --- 查询 ---

export async function findUserById(id: string): Promise<User | null> {
  const users = await loadUsers();
  return users.find(u => u.id === id) || null;
}

export async function findUserByUsername(username: string): Promise<User | null> {
  const users = await loadUsers();
  return users.find(u => u.username.toLowerCase() === username.toLowerCase()) || null;
}

// --- 创建 ---

export async function createUser(username: string, email: string, password: string, role: UserRole = 'regular', phone?: string): Promise<User> {
  const existing = await findUserByUsername(username);
  if (existing) throw new Error('Username already exists');

  const passwordHash = await bcrypt.hash(password, 12);
  const user: User = {
    id: uuidv4(),
    username,
    email,
    phone: phone || undefined,
    passwordHash,
    role,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const users = await loadUsers();
  users.push(user);
  await saveUsers(users);
  return user;
}

// --- 验证 ---

export async function verifyPassword(user: User, password: string): Promise<boolean> {
  return bcrypt.compare(password, user.passwordHash);
}

// --- 管理 ---

export async function getAllUsers(): Promise<Omit<User, 'passwordHash'>[]> {
  const users = await loadUsers();
  return users.map(stripPasswordHash);
}

export async function deleteUser(userId: string): Promise<boolean> {
  const users = await loadUsers();
  const filtered = users.filter(u => u.id !== userId);
  if (filtered.length === users.length) return false;
  await saveUsers(filtered);
  return true;
}

export async function resetUserPassword(userId: string, newPassword: string): Promise<boolean> {
  const users = await loadUsers();
  const index = users.findIndex(u => u.id === userId);
  if (index === -1) return false;
  users[index].passwordHash = await bcrypt.hash(newPassword, 12);
  users[index].updatedAt = new Date().toISOString();
  await saveUsers(users);
  return true;
}

export async function changePassword(userId: string, oldPassword: string, newPassword: string): Promise<boolean> {
  const users = await loadUsers();
  const user = users.find(u => u.id === userId);
  if (!user) return false;
  const valid = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!valid) return false;
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.updatedAt = new Date().toISOString();
  await saveUsers(users);
  return true;
}

// --- 启动时自动创建 admin ---

const ADMIN_ID = 'admin-0000-0000-0000-000000000000';

export async function ensureAdminExists(): Promise<Omit<User, 'passwordHash'> | null> {
  const users = await loadUsers();
  const existingAdmin = users.find(u => u.role === 'admin');
  if (existingAdmin) {
    return stripPasswordHash(existingAdmin);
  }

  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const passwordHash = await bcrypt.hash(adminPassword, 12);
  const admin: User = {
    id: ADMIN_ID,
    username: 'admin',
    email: 'admin@localhost',
    passwordHash,
    role: 'admin',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  users.push(admin);
  await saveUsers(users);
  console.log('✅ Admin account created (username: admin, password: ' + adminPassword + ')');
  return stripPasswordHash(admin);
}

export const ADMIN_USER_ID = ADMIN_ID;
