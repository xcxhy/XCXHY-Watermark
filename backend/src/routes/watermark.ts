import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { existsSync } from 'fs';
import fs from 'fs/promises';

const router = Router();

const WATERMARK_DIR = './public/watermarks';
const VALID_CATEGORIES = ['logo', 'signature'] as const;
type WatermarkCategory = typeof VALID_CATEGORIES[number];

// 确保水印目录及分类子目录存在
for (const dir of [WATERMARK_DIR, ...VALID_CATEGORIES.map(c => `${WATERMARK_DIR}/${c}`)]) {
  if (!existsSync(dir)) {
    await fs.mkdir(dir, { recursive: true });
  }
}

// 获取分类目录
const getCategoryDir = (category: WatermarkCategory) => `${WATERMARK_DIR}/${category}`;

// 配置multer用于水印图片上传（动态目录）
const watermarkUpload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const category = (req.query.category as string) || 'logo';
      if (!VALID_CATEGORIES.includes(category as WatermarkCategory)) {
        return cb(new Error('无效的分类'), '');
      }
      cb(null, getCategoryDir(category as WatermarkCategory));
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      const filename = `${uuidv4()}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp|svg/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype) || file.mimetype === 'image/svg+xml';

    if (mimetype && extname) {
      cb(null, true);
    } else {
      cb(new Error('只支持图片文件 (jpeg, jpg, png, webp, svg)'));
    }
  },
});

// 上传水印图片（?category=logo|signature）
router.post('/upload', watermarkUpload.single('watermark'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '没有上传文件' });
    }

    const category = (req.query.category as string) || 'logo';
    const watermarkUrl = `/public/watermarks/${category}/${req.file.filename}`;
    
    res.json({
      url: watermarkUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      category,
    });
  } catch (error) {
    console.error('上传水印图片失败:', error);
    res.status(500).json({ error: '上传失败' });
  }
});

// 获取水印图片列表（?category=logo|signature）
router.get('/list', async (req, res) => {
  try {
    const category = (req.query.category as string) || 'logo';
    if (!VALID_CATEGORIES.includes(category as WatermarkCategory)) {
      return res.status(400).json({ error: '无效的分类' });
    }
    const dir = getCategoryDir(category as WatermarkCategory);
    
    let files: string[] = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      // 目录不存在，返回空列表
    }
    
    // 过滤出图片文件并获取详细信息
    const watermarks = await Promise.all(
      files
        .filter(file => {
          const ext = path.extname(file).toLowerCase();
          return ['.jpg', '.jpeg', '.png', '.webp', '.svg'].includes(ext);
        })
        .map(async (file) => {
          const filePath = path.join(dir, file);
          const stats = await fs.stat(filePath);
          return {
            filename: file,
            url: `/public/watermarks/${category}/${file}`,
            size: stats.size,
            createdAt: stats.birthtime,
            category,
          };
        })
    );

    // 按创建时间倒序排列
    watermarks.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    res.json({ watermarks });
  } catch (error) {
    console.error('获取水印列表失败:', error);
    res.status(500).json({ error: '获取水印列表失败' });
  }
});

// 删除水印图片（?category=logo|signature）
router.delete('/:filename', async (req, res) => {
  try {
    const { filename } = req.params;
    const category = (req.query.category as string) || 'logo';
    if (!VALID_CATEGORIES.includes(category as WatermarkCategory)) {
      return res.status(400).json({ error: '无效的分类' });
    }
    const filePath = path.join(getCategoryDir(category as WatermarkCategory), filename);

    // 检查文件是否存在
    if (!existsSync(filePath)) {
      return res.status(404).json({ error: '文件不存在' });
    }

    // 删除文件
    await fs.unlink(filePath);

    res.json({ message: '删除成功' });
  } catch (error) {
    console.error('删除水印图片失败:', error);
    res.status(500).json({ error: '删除失败' });
  }
});

export default router;
