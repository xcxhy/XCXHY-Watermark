import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import { applyWatermark, compressImage } from '../services/imageProcessor.js';
import * as storage from '../services/storage.js';

const router = Router();

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// 确保上传目录存在
if (!existsSync(UPLOAD_DIR)) {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

// 配置multer
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '209715200'), // 200MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      cb(null, true);
    } else {
      cb(new Error('只支持图片文件 (jpeg, jpg, png, webp)'));
    }
  },
});

// 上传图片
router.post('/upload', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({ url: fileUrl, filename: req.file.filename });
  } catch (error) {
    next(error);
  }
});

// 处理单张图片
router.post('/process', async (req, res, next) => {
  try {
    const { imageUrl, config } = req.body;

    if (!imageUrl || !config) {
      return res.status(400).json({ error: 'imageUrl and config are required' });
    }

    // 获取原始图片路径
    const imagePath = path.join(process.cwd(), imageUrl);
    
    if (!existsSync(imagePath)) {
      return res.status(404).json({ error: 'Image not found' });
    }

    // 生成输出文件名
    const ext = path.extname(imagePath);
    const outputFilename = `processed-${uuidv4()}${ext}`;
    const outputPath = path.join(UPLOAD_DIR, outputFilename);

    // 应用水印（包含白框）
    await applyWatermark(
      imagePath, 
      outputPath, 
      config.watermarks || [],
      config.frame || null
    );

    // 如果需要压缩
    if (config.quality && config.quality < 100) {
      const compressedFilename = `compressed-${uuidv4()}${ext}`;
      const compressedPath = path.join(UPLOAD_DIR, compressedFilename);
      await compressImage(outputPath, compressedPath, config.quality);
      
      // 删除未压缩的文件
      await fs.unlink(outputPath);
      
      res.json({ url: `/uploads/${compressedFilename}` });
    } else {
      res.json({ url: `/uploads/${outputFilename}` });
    }
  } catch (error) {
    next(error);
  }
});

// 使用模板处理图片
router.post('/process-with-template', async (req, res, next) => {
  try {
    const { imageUrl, templateId } = req.body;

    if (!imageUrl || !templateId) {
      return res.status(400).json({ error: 'imageUrl and templateId are required' });
    }

    // 获取模板
    const template = await storage.getTemplateById(templateId);
    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // 增加使用次数
    await storage.incrementUsageCount(templateId);

    // 处理图片
    const imagePath = path.join(process.cwd(), imageUrl);
    const ext = path.extname(imagePath);
    const outputFilename = `processed-${uuidv4()}${ext}`;
    const outputPath = path.join(UPLOAD_DIR, outputFilename);

    // 使用模板的边框配置
    const frame = template.config.frame || undefined;

    await applyWatermark(
      imagePath, 
      outputPath, 
      template.config.watermarks || [],
      frame
    );

    res.json({ url: `/uploads/${outputFilename}` });
  } catch (error) {
    next(error);
  }
});

export default router;
