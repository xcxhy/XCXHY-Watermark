import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const UPLOADS_DIR = join(__dirname, '..', '..', 'uploads');

const MS_PER_HOUR = 3_600_000;
// 清理阈值：处理输出和批量任务保留 1 小时，临时上传文件保留 6 小时
const PROCESSED_MAX_AGE = 1 * MS_PER_HOUR;
const BATCH_MAX_AGE = 1 * MS_PER_HOUR;
const ORIGINAL_UPLOAD_MAX_AGE = 6 * MS_PER_HOUR;
const TMP_MAX_AGE = 1 * MS_PER_HOUR;

// 获取所有模板引用的上传文件名（UUID 命名原始图可能被模板引用）
async function getTemplateReferencedFiles(): Promise<Set<string>> {
  const templateModule = await import('./storage.js');
  const templates = await templateModule.getAllTemplates();
  const refs = new Set<string>();

  for (const t of templates) {
    // thumbnail / previewImage reference
    if (t.thumbnail) refs.add(basename(t.thumbnail));
    if (t.previewImage) refs.add(basename(t.previewImage));
  }

  return refs;
}

async function cleanDir(dir: string, filter: (name: string) => boolean, maxAge: number): Promise<{ count: number; freedMB: number }> {
  let count = 0;
  let freedMB = 0;

  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return { count, freedMB };
  }

  const now = Date.now();
  for (const entry of entries) {
    if (!filter(entry)) continue;
    const fullPath = join(dir, entry);
    let stat;
    try {
      stat = await fs.stat(fullPath);
    } catch {
      continue;
    }

    if (now - stat.mtimeMs > maxAge) {
      const size = stat.size;
      if (stat.isDirectory()) {
        await fs.rm(fullPath, { recursive: true, force: true });
      } else {
        await fs.unlink(fullPath);
      }
      count++;
      freedMB += size / (1024 * 1024);
    }
  }

  return { count, freedMB: Math.round(freedMB) };
}

export async function cleanUpStaleFiles(): Promise<void> {
  const results: string[] = [];
  const referencedFiles = await getTemplateReferencedFiles();

  // 1. 清理 processed-*.xxx 和 compressed-*.xxx（处理输出）
  const processed = await cleanDir(
    UPLOADS_DIR,
    name => /^(processed|compressed)-/.test(name),
    PROCESSED_MAX_AGE,
  );
  if (processed.count > 0) results.push(`  🗑️ ${processed.count} processed file(s) (${processed.freedMB}MB)`);

  // 2. 清理 batch-* 文件夹（批量处理产物）
  const batch = await cleanDir(
    UPLOADS_DIR,
    name => name.startsWith('batch-') && name.length > 6,
    BATCH_MAX_AGE,
  );
  if (batch.count > 0) results.push(`  🗑️ ${batch.count} batch folder(s) (${batch.freedMB}MB)`);

  // 3. 清理 UUID 原始上传文件（模板未引用的旧文件）
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.\w+$/;
  const original = await cleanDir(
    UPLOADS_DIR,
    name => {
      if (!uuidRe.test(name)) return false;
      if (referencedFiles.has(name)) return false; // 模板仍在引用，跳过
      return true;
    },
    ORIGINAL_UPLOAD_MAX_AGE,
  );
  if (original.count > 0) results.push(`  🗑️ ${original.count} unreferenced upload(s) (${original.freedMB}MB)`);

  // 4. 清理 uploads/templates/tmp/ 临时文件
  const tmpDir = join(UPLOADS_DIR, 'templates', 'tmp');
  const tmp = await cleanDir(tmpDir, () => true, TMP_MAX_AGE);
  if (tmp.count > 0) results.push(`  🗑️ ${tmp.count} temp file(s) (${tmp.freedMB}MB)`);

  if (results.length > 0) {
    console.log('🧹 Cleaned up stale upload files:');
    results.forEach(r => console.log(r));
  } else {
    console.log('🧹 No stale files to clean up');
  }
}

// 定时清理：每小时执行一次
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

export function startCleanupScheduler(intervalMs = 60 * MS_PER_HOUR): void {
  cleanUpStaleFiles(); // 立即执行一次
  cleanupInterval = setInterval(cleanUpStaleFiles, intervalMs);
}

export function stopCleanupScheduler(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
}
