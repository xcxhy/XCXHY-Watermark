# XCXHY-Watermark 开发指南

## 项目架构

### 技术选型理由

#### 前端
- **React + TypeScript**: 组件化开发，类型安全
- **Vite**: 极快的开发体验
- **Fabric.js**: 强大的Canvas操作库
- **Zustand**: 轻量级状态管理
- **Tailwind CSS**: 快速构建UI

#### 后端
- **Node.js + Express**: 成熟的Web框架
- **Sharp**: 高性能图片处理
- **本地文件存储**: 无需数据库，降低部署复杂度

## 开发环境搭建

### 1. 安装依赖
```bash
# 后端
cd backend
npm install

# 前端
cd frontend
npm install
```

### 2. 启动开发服务器
```bash
# 后端（终端1）
cd backend
npm run dev

# 前端（终端2）
cd frontend
npm run dev
```

## 核心功能实现

### 1. 模板存储系统
位置：`backend/src/services/storage.ts`

使用JSON文件存储模板数据：
```typescript
// 数据结构
{
  "id": "uuid",
  "name": "模板名称",
  "config": {
    "watermarks": [...]
  },
  "usageCount": 0,
  "likeCount": 0
}
```

优点：
- 无需数据库
- 易于备份
- 文件系统直接操作

缺点：
- 并发写入需要加锁
- 数据量大时性能下降

### 2. 图片处理流程
位置：`backend/src/services/imageProcessor.ts`

```typescript
// 处理流程
1. 读取原始图片 (Sharp)
2. 获取图片尺寸
3. 计算水印位置（百分比转像素）
4. 生成水印图层（文字/图片）
5. 合成最终图片
6. 输出处理结果
```

### 3. 批量处理队列
位置：`backend/src/routes/batch.ts`

```typescript
// 异步处理流程
1. 创建批量任务
2. 保存任务状态
3. 后台异步处理
4. 更新处理进度
5. 完成后提供下载
```

## 前端状态管理

### EditorStore
位置：`frontend/src/store/editorStore.ts`

```typescript
interface EditorState {
  currentImage: string | null;    // 当前图片
  watermarks: WatermarkConfig[];  // 水印列表
  frame: FrameConfig | null;      // 相框
  selectedElement: number | null; // 选中元素
}
```

## API设计

### RESTful规范
```
GET    /api/templates/public      - 获取公开模板
POST   /api/templates             - 创建模板
PUT    /api/templates/:id         - 更新模板
DELETE /api/templates/:id         - 删除模板

POST   /api/images/upload         - 上传图片
POST   /api/images/process        - 处理图片

POST   /api/batch                 - 创建批量任务
GET    /api/batch/:id             - 获取任务状态
GET    /api/batch/:id/download    - 下载结果
```

## 添加新功能

### 示例：添加新的水印类型

#### 1. 更新类型定义
`backend/src/types/index.ts` 和 `frontend/src/types/index.ts`：
```typescript
export interface WatermarkConfig {
  type: 'text' | 'image' | 'qrcode'; // 新增qrcode类型
  // ... 其他字段
  qrcodeData?: string; // QR码数据
}
```

#### 2. 实现后端处理
`backend/src/services/imageProcessor.ts`：
```typescript
if (watermark.type === 'qrcode') {
  // 生成QR码图片
  const qrImage = await generateQRCode(watermark.qrcodeData);
  compositeImages.push({
    input: qrImage,
    top: y,
    left: x,
  });
}
```

#### 3. 添加前端UI
`frontend/src/pages/Editor.tsx`：
```tsx
<button onClick={addQRCodeWatermark}>
  添加二维码水印
</button>
```

## 数据库迁移方案

### 使用PostgreSQL
```typescript
// 安装依赖
npm install pg

// 创建数据库连接
import { Pool } from 'pg';
const pool = new Pool({
  host: 'localhost',
  database: 'watermark',
  port: 5432,
});

// 修改storage.ts
export async function getAllTemplates() {
  const result = await pool.query('SELECT * FROM templates');
  return result.rows;
}
```

### 数据表设计
```sql
CREATE TABLE templates (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  thumbnail TEXT,
  config JSONB NOT NULL,
  is_public BOOLEAN DEFAULT false,
  usage_count INTEGER DEFAULT 0,
  like_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_templates_public ON templates(is_public);
CREATE INDEX idx_templates_created_at ON templates(created_at DESC);
```

## 测试

### 单元测试
```bash
# 安装Jest
npm install --save-dev jest @types/jest ts-jest

# 运行测试
npm test
```

### API测试
使用Postman或curl：
```bash
# 测试健康检查
curl http://localhost:5000/health

# 测试上传
curl -X POST -F "image=@test.jpg" http://localhost:5000/api/images/upload
```

## 性能优化建议

### 1. 图片处理优化
```typescript
// 使用流式处理大文件
const transform = sharp()
  .resize(1920, 1080, { fit: 'inside' })
  .jpeg({ quality: 85 });

fs.createReadStream('input.jpg')
  .pipe(transform)
  .pipe(fs.createWriteStream('output.jpg'));
```

### 2. 缓存策略
```typescript
// 缓存热门模板
const cache = new Map<string, Template>();

export async function getTemplateById(id: string) {
  if (cache.has(id)) {
    return cache.get(id);
  }
  const template = await loadFromFile(id);
  cache.set(id, template);
  return template;
}
```

### 3. 并发处理
```typescript
// 批量处理使用Worker Pool
import { Worker } from 'worker_threads';

const workers = Array(4).fill(null).map(() => 
  new Worker('./image-worker.js')
);

// 分配任务到不同worker
```

## 代码规范

### ESLint配置
```json
{
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "rules": {
    "no-console": "warn",
    "@typescript-eslint/no-explicit-any": "warn"
  }
}
```

### 提交规范
```bash
feat: 添加新功能
fix: 修复bug
docs: 更新文档
style: 代码格式调整
refactor: 重构代码
test: 添加测试
chore: 构建工具或依赖更新
```

## 贡献流程

1. Fork项目
2. 创建功能分支：`git checkout -b feature/new-feature`
3. 提交代码：`git commit -m 'feat: add new feature'`
4. 推送分支：`git push origin feature/new-feature`
5. 创建Pull Request

## 常见问题

### Q: 如何调试图片处理问题？
A: 在 `imageProcessor.ts` 中添加中间步骤输出：
```typescript
await image.toFile('debug-step1.jpg');
```

### Q: 前端无法连接后端？
A: 检查：
1. 后端是否启动：`curl http://localhost:5000/health`
2. CORS配置是否正确
3. Vite代理配置是否正确

### Q: 批量处理内存溢出？
A: 限制并发数量：
```typescript
const limit = 5; // 一次最多处理5张
for (let i = 0; i < files.length; i += limit) {
  const batch = files.slice(i, i + limit);
  await Promise.all(batch.map(processImage));
}
```

## 参考资料

- [Sharp文档](https://sharp.pixelplumbing.com/)
- [Fabric.js文档](http://fabricjs.com/docs/)
- [Express文档](https://expressjs.com/)
- [React文档](https://react.dev/)

---

Happy Coding! 🎉
