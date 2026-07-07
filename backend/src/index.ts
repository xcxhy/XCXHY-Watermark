import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs/promises';
import templateRoutes from './routes/template.js';
import imageRoutes from './routes/image.js';
import batchRoutes from './routes/batch.js';
import fontRoutes from './routes/font.js';
import exifRoutes from './routes/exif.js';
import watermarkRoutes from './routes/watermark.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import portfolioRoutes from './routes/portfolio.js';
import { ensureAdminExists, findUserByUsername, ADMIN_USER_ID } from './services/userService.js';
import * as storage from './services/storage.js';
import { generateTemplatePreview } from './services/imageProcessor.js';
import { startCleanupScheduler } from './services/cleanup.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '70mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files
app.use('/uploads', express.static(join(__dirname, '../uploads')));
app.use('/public', express.static(join(__dirname, '../public')));

// Routes
app.use('/api/templates', templateRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/batch', batchRoutes);
app.use('/api/fonts', fontRoutes);
app.use('/api', exifRoutes);
app.use('/api/watermarks', watermarkRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/portfolio', portfolioRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

// --- 启动时迁移：将无主模板归属 admin ---
async function migrateTemplatesToAdmin(): Promise<void> {
  const admin = await findUserByUsername('admin');
  if (!admin) return;

  const templates = await storage.getAllTemplates();
  let migrated = 0;

  for (const template of templates) {
    if (!template.owner) {
      await storage.updateTemplate(template.id, { owner: admin.id });
      migrated++;
    }
  }

  if (migrated > 0) {
    console.log(`📋 Migrated ${migrated} template(s) to admin ownership`);
  } else {
    console.log('📋 No templates to migrate');
  }
}

// --- 启动时迁移：为旧模板生成渲染预览图 ---
async function migrateTemplatePreviews(): Promise<void> {
  const templates = await storage.getAllTemplates();
  let generated = 0;

  for (const template of templates) {
    // 已经有独立预览图（不是回退到 thumbnail 的），跳过
    if (template.previewImage && template.previewImage !== template.thumbnail) continue;
    if (!template.thumbnail) continue;

    try {
      // 解析缩略图的绝对路径
      let thumbPath: string;
      if (template.thumbnail.startsWith('/uploads/')) {
        thumbPath = join(__dirname, '..', template.thumbnail);
      } else if (template.thumbnail.startsWith('http')) {
        // 远程 URL 跳过
        continue;
      } else {
        thumbPath = join(__dirname, '..', template.thumbnail);
      }

      // 检查文件是否存在
      try {
        await fs.access(thumbPath);
      } catch {
        console.log(`  ⏭️ 跳过 "${template.name}"：缩略图文件不存在 ${thumbPath}`);
        continue;
      }

      const watermarks = template.config.watermarks || [];
      const frameConfig = template.config.frame;
      const fc = frameConfig && 'colorType' in frameConfig ? frameConfig : undefined;

      const preview = await generateTemplatePreview(thumbPath, watermarks, fc, 800);

      const previewFilename = `preview_${template.id}.png`;
      const previewPath = join(__dirname, '..', 'uploads', 'templates', 'previews', previewFilename);
      await fs.writeFile(previewPath, preview.buffer);

      await storage.updateTemplate(template.id, {
        previewImage: `/uploads/templates/previews/${previewFilename}`,
      });

      generated++;
      console.log(`  ✅ 生成预览: ${template.name}`);
    } catch (error) {
      console.log(`  ❌ 跳过 "${template.name}"：${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  if (generated > 0) {
    console.log(`🖼️ Generated preview images for ${generated} template(s)`);
  } else {
    console.log('🖼️ No templates need preview migration');
  }
}

// --- 启动时迁移：适配旧模板边框配置到新上限 ---
async function migrateFrameConfig(): Promise<void> {
  const templates = await storage.getAllTemplates();
  let migrated = 0;

  for (const template of templates) {
    if (!template.config?.frame) continue;
    const frame = template.config.frame;
    if (!('topWidth' in frame)) continue; // 旧版简单边框

    let changed = false;
    const updates: { topWidth?: number; bottomWidth?: number; sideWidth?: number; borderRadius?: number } = {};

    if (frame.topWidth > 100) { updates.topWidth = 100; changed = true; }
    if (frame.bottomWidth > 100) { updates.bottomWidth = 100; changed = true; }
    if (frame.sideWidth > 100) { updates.sideWidth = 100; changed = true; }
    if (frame.borderRadius > 30) { updates.borderRadius = 30; changed = true; }

    if (changed) {
      await storage.updateTemplate(template.id, {
        config: {
          ...template.config,
          frame: { ...frame, ...updates },
        },
      });
      migrated++;
    }
  }

  if (migrated > 0) {
    console.log(`🖼️ Migrated ${migrated} template(s) frame config to new limits (border: 0-100%, radius: 0-30%)`);
  } else {
    console.log('🖼️ No templates need frame config migration');
  }
}

// --- 确保上传目录存在 ---
async function ensureUpload_dirs() {
  const dirs = [
    'uploads/templates/thumbnails',
    'uploads/templates/previews',
    'uploads/templates/tmp',
    'uploads/batch',
    'uploads/hero',
    'uploads/portfolio',
    'uploads/portfolio/tmp',
  ];
  for (const dir of dirs) {
    await fs.mkdir(join(__dirname, '..', dir), { recursive: true });
  }
}

// --- 异步启动 ---
async function bootstrap() {
  await ensureAdminExists();
  await migrateTemplatesToAdmin();
  await ensureUpload_dirs();
  await migrateTemplatePreviews();
  await migrateFrameConfig();
  startCleanupScheduler();

  app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
    console.log(`📁 Upload directory: ${process.env.UPLOAD_DIR || './uploads'}`);
  });
}

bootstrap();

export default app;
