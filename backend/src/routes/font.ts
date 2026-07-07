import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

// 获取所有可用字体
router.get('/', async (req, res) => {
  try {
    const fontsDir = path.join(__dirname, '../../public/fonts');
    
    // 检查 fonts 目录是否存在
    try {
      await fs.access(fontsDir);
    } catch {
      return res.json({ fonts: [] });
    }

    const fontFolders = await fs.readdir(fontsDir);
    const fonts = [];

    for (const folderName of fontFolders) {
      const folderPath = path.join(fontsDir, folderName);
      const stat = await fs.stat(folderPath);

      // 只处理文件夹
      if (!stat.isDirectory()) continue;

      // 读取文件夹内的字体文件
      const files = await fs.readdir(folderPath);
      const fontFiles = files.filter(file => 
        file.endsWith('.ttf') || file.endsWith('.otf')
      );

      if (fontFiles.length > 0) {
        // 找到默认字体文件（优先选择 Regular、Normal 或第一个文件）
        const defaultFont = fontFiles.find(f => 
          f.toLowerCase().includes('regular') || 
          f.toLowerCase().includes('normal')
        ) || fontFiles[0];

        fonts.push({
          name: folderName,
          path: `/public/fonts/${folderName}/${defaultFont}`,
          files: fontFiles.map(file => ({
            name: file.replace(/\.(ttf|otf)$/, ''),
            path: `/public/fonts/${folderName}/${file}`,
            extension: file.endsWith('.ttf') ? 'ttf' : 'otf'
          }))
        });
      }
    }

    res.json({ fonts });
  } catch (error) {
    console.error('Error reading fonts:', error);
    res.status(500).json({ error: 'Failed to read fonts' });
  }
});

export default router;
