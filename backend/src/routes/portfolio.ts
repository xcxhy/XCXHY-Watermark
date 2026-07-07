import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import { authenticateToken, type AuthRequest } from '../middleware/auth.js';
import * as portfolioStorage from '../services/portfolioStorage.js';
import { uploadToQiniu, extractKeyFromUrl } from '../services/qiniu.js';

const router = Router();

// multer 配置：接收图片到临时目录
const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads/portfolio/tmp/',
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '209715200'), // 200MB
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp|gif|bmp|tiff?/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) {
      cb(null, true);
    } else {
      cb(new Error('只支持图片文件 (jpeg, jpg, png, webp, gif, bmp, tiff)'));
    }
  },
});

// ==================== Album Routes ====================

// 获取全部画册列表（公开查看）
router.get('/albums', async (_req, res, next) => {
  try {
    const albums = await portfolioStorage.getAllAlbums();
    res.json(albums);
  } catch (error) {
    next(error);
  }
});

// 获取单个画册详情（含图片列表，公开查看）
router.get('/albums/:id', async (req, res, next) => {
  try {
    const album = await portfolioStorage.getAlbumById(req.params.id);
    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }
    const images = await portfolioStorage.getImagesByAlbum(album.id);
    res.json({ ...album, images });
  } catch (error) {
    next(error);
  }
});

// 创建画册 - 需要认证
router.post('/albums', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    const album = await portfolioStorage.createAlbum({
      name: name.trim(),
      description: description?.trim() || '',
      owner: req.user!.userId,
    });
    res.status(201).json(album);
  } catch (error) {
    next(error);
  }
});

// 更新画册 - 需要认证
router.put('/albums/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const album = await portfolioStorage.getAlbumById(req.params.id);
    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }
    if (album.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const { name, description } = req.body;
    const updates: Partial<{ name: string; description: string }> = {};
    if (name !== undefined) updates.name = name.trim();
    if (description !== undefined) updates.description = description.trim();

    const updated = await portfolioStorage.updateAlbum(req.params.id, updates);
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// 删除画册 - 需要认证
router.delete('/albums/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const album = await portfolioStorage.getAlbumById(req.params.id);
    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }
    if (album.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // 获取画册中所有图片，尝试从七牛云删除
    const images = await portfolioStorage.getImagesByAlbum(album.id);
    for (const img of images) {
      const key = extractKeyFromUrl(img.url);
      if (key) {
        try {
          // 静默删除，不阻塞流程
          const { deleteFromQiniu } = await import('../services/qiniu.js');
          await deleteFromQiniu(key);
        } catch {
          // 删除七牛云文件失败不阻塞画册删除
        }
      }
    }

    await portfolioStorage.deleteAlbum(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// ==================== Image Routes ====================

// 上传图片到画册（支持多张）
router.post(
  '/albums/:id/images',
  authenticateToken,
  upload.array('images', 20),
  async (req: AuthRequest, res, next) => {
    try {
      const album = await portfolioStorage.getAlbumById(req.params.id);
      if (!album) {
        return res.status(404).json({ error: 'Album not found' });
      }
      if (album.owner !== req.user!.userId && req.user!.role !== 'admin') {
        return res.status(403).json({ error: 'Not authorized' });
      }

      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
      }

      const results: { url: string; filename: string; id: string }[] = [];
      const errors: { filename: string; error: string }[] = [];

      for (const file of files) {
        try {
          // 读取文件内容
          const buffer = await fs.readFile(file.path);

          // 上传到七牛云
          const url = await uploadToQiniu(buffer, file.originalname, req.user!.userId);

          // 保存图片记录
          const image = await portfolioStorage.addImage({
            albumId: album.id,
            url,
            filename: file.originalname,
            size: file.size,
          });

          results.push({ url, filename: file.originalname, id: image.id });

          // 清理临时文件
          try { await fs.unlink(file.path); } catch { /* ignore */ }
        } catch (err) {
          errors.push({
            filename: file.originalname,
            error: err instanceof Error ? err.message : 'Upload failed',
          });
          // 清理临时文件
          try { await fs.unlink(file.path); } catch { /* ignore */ }
        }
      }

      res.status(201).json({
        uploaded: results,
        failed: errors,
        total: results.length,
        failedCount: errors.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

// 删除单张图片
router.delete('/images/:imageId', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    // 先获取图片信息
    const albumId = req.query.albumId as string;
    if (!albumId) {
      return res.status(400).json({ error: 'albumId query parameter is required' });
    }

    // 验证画册所有权
    const album = await portfolioStorage.getAlbumById(albumId);
    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }
    if (album.owner !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // 查找图片获取 URL
    const images = await portfolioStorage.getImagesByAlbum(albumId);
    const image = images.find(img => img.id === req.params.imageId);
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    // 从七牛云删除
    const key = extractKeyFromUrl(image.url);
    if (key) {
      try {
        const { deleteFromQiniu } = await import('../services/qiniu.js');
        await deleteFromQiniu(key);
      } catch {
        // 七牛云删除失败不阻塞
      }
    }

    // 删除存储记录
    await portfolioStorage.deleteImage(req.params.imageId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
