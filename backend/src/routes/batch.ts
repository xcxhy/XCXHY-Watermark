import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import archiver from 'archiver';
import { applyWatermark } from '../services/imageProcessor.js';
import * as storage from '../services/storage.js';
import type { BatchJob } from '../types/index.js';

const router = Router();

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const DATA_DIR = process.env.DATA_DIR || './data';
const BATCH_JOBS_FILE = path.join(DATA_DIR, 'batch-jobs.json');

// 确保目录存在
if (!existsSync(UPLOAD_DIR)) {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}
if (!existsSync(DATA_DIR)) {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

// 批量任务存储
async function loadBatchJobs(): Promise<BatchJob[]> {
  try {
    if (!existsSync(BATCH_JOBS_FILE)) {
      return [];
    }
    const data = await fs.readFile(BATCH_JOBS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

async function saveBatchJobs(jobs: BatchJob[]): Promise<void> {
  await fs.writeFile(BATCH_JOBS_FILE, JSON.stringify(jobs, null, 2));
}

// 配置multer用于批量上传
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      // 修复multer的中文文件名编码问题
      // multer默认使用latin1编码，需要转换为UTF-8
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const ext = path.extname(originalName);
      cb(null, `batch-${uuidv4()}${ext}`);
    },
  }),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '209715200'), // 200MB
  },
});

// 创建批量任务
router.post('/', upload.array('images', 100), async (req, res, next) => {
  try {
    if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const templateId = req.body.templateId;
    let template = null;

    if (templateId) {
      template = await storage.getTemplateById(templateId);
      if (!template) {
        return res.status(404).json({ error: 'Template not found' });
      }
    }

    // 创建批量任务
    const job: BatchJob = {
      id: uuidv4(),
      templateId,
      totalImages: req.files.length,
      processedImages: 0,
      status: 'pending',
      results: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 保存任务
    const jobs = await loadBatchJobs();
    jobs.push(job);
    await saveBatchJobs(jobs);

    // 异步处理图片
    processBatchJob(job.id, req.files, template).catch(console.error);

    res.status(201).json(job);
  } catch (error) {
    next(error);
  }
});

// 获取批量任务状态
router.get('/:id', async (req, res, next) => {
  try {
    const jobs = await loadBatchJobs();
    const job = jobs.find(j => j.id === req.params.id);
    
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json(job);
  } catch (error) {
    next(error);
  }
});

// 批量处理并直接返回结果（SSE 实时推送每张图片处理进度）
router.post('/process', upload.array('images', 100), async (req, res, next) => {
  try {
    if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
      return res.status(400).json({ error: '没有上传文件' });
    }

    const templateId = req.body.templateId;
    // 支持直接传入 config（用于模板微调后的自定义配置）
    const inlineConfig = req.body.config ? JSON.parse(req.body.config) : null;
    // 支持 per-image 配置覆盖，格式: { "0": {watermarks, frame}, "2": {watermarks, frame} }
    const imageOverrides = req.body.imageOverrides ? JSON.parse(req.body.imageOverrides) : null;

    let baseConfig: any = null;

    if (inlineConfig) {
      // 使用内联配置
      baseConfig = inlineConfig;
    } else if (templateId) {
      const template = await storage.getTemplateById(templateId);
      if (!template) {
        return res.status(404).json({ error: '模板不存在' });
      }
      baseConfig = template.config;
    } else {
      return res.status(400).json({ error: '请选择模板或提供配置' });
    }

    console.log('开始批量处理:', req.files.length, '张图片');

    // 创建输出目录
    const batchId = uuidv4();
    const outputDir = path.join(UPLOAD_DIR, `batch-${batchId}`);
    await fs.mkdir(outputDir, { recursive: true });

    // 设置 SSE 流
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent('start', { total: req.files.length });

    const processedFiles: Array<{url: string, filename: string}> = [];

    // 逐张处理图片，每处理完一张就推送进度
    for (let i = 0; i < req.files.length; i++) {
      const file = req.files[i];
      const inputPath = file.path;
      // 修复multer的中文文件名编码问题
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');

      const ext = path.extname(originalName);
      const baseName = path.basename(originalName, ext);
      const outputFilename = `${baseName}wm.jpg`;
      const outputPath = path.join(outputDir, outputFilename);

      // 确定此图片使用的配置（per-image 覆盖 > 基础配置）
      const imgConfig = imageOverrides?.[String(i)] || baseConfig;

      try {
        // 应用水印
        if (imgConfig) {
          const frameWatermark = imgConfig.watermarks?.find((w: any) => w.content === '__WHITE_FRAME__');
          const watermarks = imgConfig.watermarks?.filter((w: any) => w.content !== '__WHITE_FRAME__') || [];
          const frame = frameWatermark?.frameConfig || imgConfig.frame;

          await applyWatermark(inputPath, outputPath, watermarks, frame);
        } else {
          await fs.copyFile(inputPath, outputPath);
        }

        const encodedFilename = encodeURIComponent(outputFilename);
        const fileUrl = `/uploads/batch-${batchId}/${encodedFilename}`;
        processedFiles.push({
          url: fileUrl,
          filename: outputFilename
        });

        // 推送单张完成事件
        sendEvent('imageDone', {
          index: i,
          total: req.files.length,
          filename: outputFilename,
          url: fileUrl,
        });
      } catch (imgError) {
        console.error(`图片 ${i + 1} (${originalName}) 处理失败:`, imgError);
        sendEvent('imageError', {
          index: i,
          filename: originalName,
          error: String(imgError),
        });
      } finally {
        // 删除临时上传文件
        await fs.unlink(inputPath).catch(() => {});
      }
    }

    // 推送完成事件
    sendEvent('done', { total: processedFiles.length });
    res.end();
  } catch (error) {
    console.error('批量处理失败:', error);
    next(error);
  }
});

// 下载批量处理结果（ZIP）
router.get('/:id/download', async (req, res, next) => {
  try {
    const jobs = await loadBatchJobs();
    const job = jobs.find(j => j.id === req.params.id);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.status !== 'completed') {
      return res.status(400).json({ error: 'Job not completed yet' });
    }

    // 创建ZIP文件
    res.attachment(`batch-${job.id}.zip`);
    
    const archive = archiver('zip', {
      zlib: { level: 9 },
    });

    archive.on('error', (err) => {
      throw err;
    });

    archive.pipe(res);

    // 添加所有处理后的图片到ZIP
    if (job.results) {
      for (const resultUrl of job.results) {
        const filePath = path.join(process.cwd(), resultUrl);
        if (existsSync(filePath)) {
          archive.file(filePath, { name: path.basename(filePath) });
        }
      }
    }

    await archive.finalize();
  } catch (error) {
    next(error);
  }
});

// 异步处理批量任务
async function processBatchJob(
  jobId: string,
  files: Express.Multer.File[],
  template: any
): Promise<void> {
  const jobs = await loadBatchJobs();
  const jobIndex = jobs.findIndex(j => j.id === jobId);
  
  if (jobIndex === -1) return;

  jobs[jobIndex].status = 'processing';
  await saveBatchJobs(jobs);

  const results: string[] = [];

  try {
    for (const file of files) {
      const inputPath = file.path;
      const ext = path.extname(file.filename);
      const outputFilename = `result-${uuidv4()}${ext}`;
      const outputPath = path.join(UPLOAD_DIR, outputFilename);

      // 应用水印
      if (template && template.config.watermarks) {
        // 提取白框配置
        const frame = template.config.frame ? {
          width: template.config.frame.width || 20,
          color: '#ffffff',
        } : undefined;

        await applyWatermark(inputPath, outputPath, template.config.watermarks, frame);
      } else {
        // 如果没有模板，直接复制文件
        await fs.copyFile(inputPath, outputPath);
      }

      results.push(`/uploads/${outputFilename}`);

      // 更新进度
      jobs[jobIndex].processedImages++;
      jobs[jobIndex].updatedAt = new Date().toISOString();
      await saveBatchJobs(jobs);
    }

    // 完成任务
    jobs[jobIndex].status = 'completed';
    jobs[jobIndex].results = results;
    jobs[jobIndex].updatedAt = new Date().toISOString();
    await saveBatchJobs(jobs);

    // 增加模板使用次数
    if (template) {
      await storage.incrementUsageCount(template.id);
    }
  } catch (error) {
    console.error('Batch processing error:', error);
    jobs[jobIndex].status = 'failed';
    jobs[jobIndex].updatedAt = new Date().toISOString();
    await saveBatchJobs(jobs);
  }
}

export default router;
