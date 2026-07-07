import qiniu from 'qiniu';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

// 注意：以下函数延迟读取 env，因为 ES 模块 import 被提升，
// dotenv.config() 在 index.ts 中执行时，模块顶层代码已经运行完毕。
function getConfig() {
  const accessKey = process.env.QINIU_ACCESS_KEY || '';
  const secretKey = process.env.QINIU_SECRET_KEY || '';
  const bucket = process.env.QINIU_BUCKET || '';
  const domain = process.env.QINIU_DOMAIN || '';

  if (!accessKey || !secretKey || !bucket || !domain) {
    throw new Error(
      'Qiniu configuration is incomplete. Please set QINIU_ACCESS_KEY, QINIU_SECRET_KEY, QINIU_BUCKET, and QINIU_DOMAIN in .env'
    );
  }

  return { accessKey, secretKey, bucket, domain };
}

function getUploader() {
  const cfg = new qiniu.conf.Config();
  cfg.zone = qiniu.zone.Zone_z0;
  return new qiniu.form_up.FormUploader(cfg);
}

function getBucketManager() {
  const { accessKey, secretKey } = getConfig();
  const mac = new qiniu.auth.digest.Mac(accessKey, secretKey);
  const cfg = new qiniu.conf.Config();
  cfg.zone = qiniu.zone.Zone_z0;
  return new qiniu.rs.BucketManager(mac, cfg);
}

/**
 * 上传文件到七牛云
 * @param buffer 文件内容
 * @param originalFilename 原始文件名（用于获取扩展名）
 * @param userId 用户ID（用于路径前缀）
 * @returns 七牛云CDN URL
 */
export async function uploadToQiniu(
  buffer: Buffer,
  originalFilename: string,
  userId: string
): Promise<string> {
  const { accessKey, secretKey, bucket, domain } = getConfig();

  const mac = new qiniu.auth.digest.Mac(accessKey, secretKey);

  const putPolicy = new qiniu.rs.PutPolicy({
    scope: bucket,
    expires: 3600,
  });
  const uploadToken = putPolicy.uploadToken(mac);

  const ext = path.extname(originalFilename) || '.jpg';
  const key = `portfolio/${userId}/${uuidv4()}${ext}`;

  const formUploader = getUploader();
  const putExtra = new qiniu.form_up.PutExtra();

  return new Promise<string>((resolve, reject) => {
    formUploader.put(
      uploadToken,
      key,
      buffer,
      putExtra,
      (err, body, info) => {
        if (err) {
          return reject(new Error(`Qiniu upload failed: ${err.message}`));
        }
        if (info.statusCode !== 200) {
          return reject(
            new Error(`Qiniu upload failed with status ${info.statusCode}: ${JSON.stringify(body)}`)
          );
        }
        const url = `${domain.replace(/\/$/, '')}/${body.key}`;
        resolve(url);
      }
    );
  });
}

/**
 * 删除七牛云上的文件
 * @param key 文件在七牛云上的 key
 */
export async function deleteFromQiniu(key: string): Promise<void> {
  const { bucket } = getConfig();
  const bucketManager = getBucketManager();

  return new Promise<void>((resolve, reject) => {
    bucketManager.delete(bucket, key, (err, body, info) => {
      if (err) {
        return reject(new Error(`Qiniu delete failed: ${err.message}`));
      }
      if (info.statusCode !== 200 && info.statusCode !== 612) {
        return reject(
          new Error(`Qiniu delete failed with status ${info.statusCode}: ${JSON.stringify(body)}`)
        );
      }
      resolve();
    });
  });
}

/**
 * 从七牛云 URL 中提取 key
 */
export function extractKeyFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.pathname.substring(1); // 去除开头的 /
  } catch {
    return '';
  }
}
