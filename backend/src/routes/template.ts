import { Router } from 'express';
import multer from 'multer';
import * as storage from '../services/storage.js';
import { authenticateToken, type AuthRequest } from '../middleware/auth.js';
import { generateTemplatePreview } from '../services/imageProcessor.js';
import fs from 'fs/promises';
import path from 'path';

const router = Router();

const upload = multer({ dest: 'uploads/templates/tmp/' });

// 获取所有模板（包括公开和私有）
router.get('/', async (req, res, next) => {
  try {
    const templates = await storage.getAllTemplates();
    res.json(templates);
  } catch (error) {
    next(error);
  }
});

// 获取所有公开模板
router.get('/public', async (req, res, next) => {
  try {
    const templates = await storage.getPublicTemplates();
    res.json(templates);
  } catch (error) {
    next(error);
  }
});

// 获取个人模板（从 JWT 提取 owner）
router.get('/personal', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const owner = req.user!.userId;
    const templates = await storage.getPersonalTemplates(owner);
    res.json(templates);
  } catch (error) {
    next(error);
  }
});

// 搜索所有模板（不限于公开）
router.get('/search/all', async (req, res, next) => {
  try {
    const query = req.query.q as string;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter required' });
    }
    const templates = await storage.searchAllTemplates(query);
    res.json(templates);
  } catch (error) {
    next(error);
  }
});

// 搜索模板
router.get('/search', async (req, res, next) => {
  try {
    const query = req.query.q as string;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter required' });
    }
    const templates = await storage.searchTemplates(query);
    res.json(templates);
  } catch (error) {
    next(error);
  }
});

// 克隆模板（下载到自己的个人空间）
router.post('/:id/clone', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const cloned = await storage.cloneTemplate(req.params.id, req.user!.userId);
    if (!cloned) {
      return res.status(404).json({ error: 'Template not found' });
    }
    res.status(201).json(cloned);
  } catch (error) {
    next(error);
  }
});

// 获取单个模板
router.get('/:id', async (req, res, next) => {
  try {
    const template = await storage.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }
    res.json(template);
  } catch (error) {
    next(error);
  }
});

// 创建模板 — 需要认证，支持 multipart/form-data 上传图片生成预览
router.post('/', authenticateToken, upload.single('imageFile'), async (req: AuthRequest, res, next) => {
  try {
    const { name, description, config, isPublic } = req.body;

    if (!name || !config) {
      return res.status(400).json({ error: 'Name and config are required' });
    }

    const parsedConfig = typeof config === 'string' ? JSON.parse(config) : config;
    let thumbnail = '';
    let previewImage = '';

    // 如果上传了图片，生成预览图
    if (req.file) {
      const ext = path.extname(req.file.originalname) || '.jpg';
      const timestamp = Date.now();
      const thumbnailFilename = `thumb_${timestamp}${ext}`;
      const previewFilename = `preview_${timestamp}.png`;

      const thumbPath = path.join(process.cwd(), 'uploads', 'templates', 'thumbnails', thumbnailFilename);
      const previewPath = path.join(process.cwd(), 'uploads', 'templates', 'previews', previewFilename);

      // 保存原图作为缩略图
      await fs.copyFile(req.file.path, thumbPath);

      // 解析水印配置
      const watermarks = parsedConfig.watermarks || [];
      const frameConfig = parsedConfig.frame;
      const fc = frameConfig && 'colorType' in frameConfig ? frameConfig : undefined;

      // 生成渲染预览图
      const preview = await generateTemplatePreview(req.file.path, watermarks, fc, 800);
      await fs.writeFile(previewPath, preview.buffer);

      thumbnail = `/uploads/templates/thumbnails/${thumbnailFilename}`;
      previewImage = `/uploads/templates/previews/${previewFilename}`;

      // 清理 multer 临时文件
      try { await fs.unlink(req.file.path); } catch {}
    }

    const template = await storage.createTemplate({
      name,
      description,
      thumbnail: thumbnail || '',
      previewImage: previewImage || '',
      config: parsedConfig,
      isPublic: isPublic === 'true' || isPublic === true || false,
      owner: req.user!.userId,
    });

    res.status(201).json(template);
  } catch (error) {
    next(error);
  }
});

// 更新模板 — 需要认证 + 所有者校验
router.put('/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const template = await storage.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (template.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }
    const updated = await storage.updateTemplate(req.params.id, req.body);
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// 删除模板 — 需要认证 + 所有者校验（或 admin）
router.delete('/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const template = await storage.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (template.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }
    const success = await storage.deleteTemplate(req.params.id);
    if (!success) {
      return res.status(404).json({ error: 'Template not found' });
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// 点赞模板
router.post('/:id/like', async (req, res, next) => {
  try {
    await storage.incrementLikeCount(req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// 增加使用次数
router.post('/:id/use', async (req, res, next) => {
  try {
    await storage.incrementUsageCount(req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// 发布模板（设为公开）— 从 JWT 提取 owner
router.put('/:id/publish', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const template = await storage.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (template.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not the owner of this template' });
    }
    const updated = await storage.updateTemplate(req.params.id, { isPublic: true });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// 取消发布模板（设为私有）— 从 JWT 提取 owner
router.put('/:id/unpublish', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const template = await storage.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }
    if (template.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not the owner of this template' });
    }
    const updated = await storage.updateTemplate(req.params.id, { isPublic: false });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

export default router;
