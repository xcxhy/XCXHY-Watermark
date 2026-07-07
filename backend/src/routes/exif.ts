import express from 'express';
import path from 'path';
import { getAvailableExifFields, EXIF_FIELD_LABELS } from '../services/exifReader.js';

const router = express.Router();

// 获取图片的EXIF信息
router.get('/exif', async (req, res) => {
  try {
    const { imageUrl } = req.query;
    
    if (!imageUrl || typeof imageUrl !== 'string') {
      return res.status(400).json({ error: '缺少图片URL参数' });
    }
    
    // 获取图片的实际路径
    const imagePath = path.join(process.cwd(), imageUrl);
    
    // 读取EXIF信息
    const exifFields = await getAvailableExifFields(imagePath);
    
    res.json({
      fields: exifFields,
      labels: EXIF_FIELD_LABELS,
    });
  } catch (error) {
    console.error('获取EXIF信息失败:', error);
    res.status(500).json({ error: '获取EXIF信息失败' });
  }
});

export default router;
