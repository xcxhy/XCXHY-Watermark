# XCXHY-Watermark

> 开源好用智能的相机水印工具 - 支持水印、相框、模板管理和批量处理

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E=20.0.0-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)

## ✨ 功能特点

- 🎨 **智能编辑器** - 拖拽式操作，实时预览水印效果
- 📦 **批量处理** - 一次处理最多100张图片
- 🗂️ **模板管理** - 保存常用样式，一键应用
- 🌐 **模板市场** - 分享和使用社区模板
- 🖼️ **多种水印** - 支持文字和图片水印
- 🎭 **相框功能** - 为照片添加精美相框
- 💾 **本地存储** - 无需数据库，文件系统存储
- 🚀 **Docker部署** - 一键部署到服务器
- 📱 **响应式设计** - 完美支持移动端

## 🏗️ 技术栈

**前端**
- React 18 + TypeScript
- Fabric.js (画布编辑)
- Tailwind CSS (样式)
- Vite (构建工具)
- Zustand (状态管理)

**后端**
- Node.js + Express
- Sharp (图片处理)
- TypeScript
- 本地文件存储（JSON + 文件系统）

**部署**
- Docker + Docker Compose
- Nginx (反向代理)

## 📦 项目结构

```
XCXHY-Watermark/
├── frontend/                # 前端项目
│   ├── src/
│   │   ├── components/     # React组件
│   │   ├── pages/          # 页面组件
│   │   ├── api/            # API调用
│   │   ├── store/          # 状态管理
│   │   └── types/          # TypeScript类型
│   └── package.json
│
├── backend/                 # 后端项目
│   ├── src/
│   │   ├── routes/         # API路由
│   │   ├── services/       # 业务逻辑
│   │   └── types/          # TypeScript类型
│   ├── uploads/            # 上传文件目录
│   ├── data/               # 数据存储目录
│   │   ├── templates.json  # 模板数据
│   │   └── batch-jobs.json # 批量任务数据
│   └── package.json
│
├── docker/                  # Docker配置
│   ├── Dockerfile.frontend
│   ├── Dockerfile.backend
│   └── nginx.conf
│
├── docker-compose.yml       # 容器编排
└── README.md
```

## 🚀 快速开始

### 本地开发

#### 前置要求
- Node.js >= 16.x (建议使用20.x+)
- npm 或 yarn

#### 1. 克隆项目
```bash
git clone https://github.com/xcxhy/XCXHY-Watermark.git
cd XCXHY-Watermark
```

#### 2. 启动后端
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

后端将运行在 `http://localhost:5000`

#### 3. 启动前端
```bash
cd frontend
npm install
npm run dev
```

前端将运行在 `http://localhost:3000`

### Docker部署

#### 1. 构建并启动服务
```bash
# 在项目根目录执行
docker-compose up -d
```

#### 2. 访问应用
打开浏览器访问 `http://localhost`

#### 3. 查看日志
```bash
docker-compose logs -f
```

#### 4. 停止服务
```bash
docker-compose down
```

## 🌐 服务器部署

### 1. 服务器要求
- Ubuntu 20.04+ / CentOS 8+ / Debian 11+
- 2核CPU / 4GB内存（最低配置）
- 20GB 硬盘空间
- Docker 和 Docker Compose

### 2. 安装Docker
```bash
# Ubuntu/Debian
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 安装Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

### 3. 部署应用
```bash
# 克隆代码
git clone https://github.com/xcxhy/XCXHY-Watermark.git
cd XCXHY-Watermark

# 配置环境变量（可选）
cp backend/.env.example backend/.env
# 编辑 backend/.env 修改配置

# 启动服务
docker-compose up -d

# 查看状态
docker-compose ps
```

### 4. 配置域名和SSL

#### 安装Nginx
```bash
sudo apt update
sudo apt install nginx
```

#### 配置反向代理
```bash
sudo nano /etc/nginx/sites-available/watermark
```

添加以下内容：
```nginx
server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 20M;

    location / {
        proxy_pass http://localhost:80;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用配置：
```bash
sudo ln -s /etc/nginx/sites-available/watermark /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

#### 安装SSL证书（Let's Encrypt）
```bash
# 安装Certbot
sudo apt install certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d your-domain.com

# 自动续期
sudo certbot renew --dry-run
```

### 5. 维护命令
```bash
# 查看日志
docker-compose logs -f backend
docker-compose logs -f frontend

# 重启服务
docker-compose restart

# 更新代码
git pull
docker-compose down
docker-compose up -d --build

# 备份数据
tar -czf backup-$(date +%Y%m%d).tar.gz backend/data backend/uploads
```

## 📖 API 文档

### 模板管理

#### 获取公开模板
```http
GET /api/templates/public
```

#### 创建模板
```http
POST /api/templates
Content-Type: application/json

{
  "name": "模板名称",
  "description": "模板描述",
  "thumbnail": "/uploads/xxx.jpg",
  "config": {
    "watermarks": [
      {
        "type": "text",
        "content": "水印文字",
        "x": 10,
        "y": 90,
        "fontSize": 24,
        "color": "#ffffff",
        "opacity": 0.8
      }
    ]
  },
  "isPublic": true
}
```

### 图片处理

#### 上传图片
```http
POST /api/images/upload
Content-Type: multipart/form-data

image: [文件]
```

#### 处理图片
```http
POST /api/images/process
Content-Type: application/json

{
  "imageUrl": "/uploads/xxx.jpg",
  "config": {
    "watermarks": [...]
  }
}
```

### 批量处理

#### 创建批量任务
```http
POST /api/batch
Content-Type: multipart/form-data

images: [文件数组]
templateId: [可选]
```

#### 获取任务状态
```http
GET /api/batch/{jobId}
```

#### 下载结果
```http
GET /api/batch/{jobId}/download
```

## 🔧 配置说明

### 后端环境变量 (.env)
```env
PORT=5000                    # 服务端口
NODE_ENV=production          # 环境
UPLOAD_DIR=./uploads         # 上传目录
DATA_DIR=./data              # 数据目录
MAX_FILE_SIZE=10485760       # 最大文件大小（10MB）
CORS_ORIGIN=http://localhost # 允许的源
```

### 前端环境变量
```env
VITE_API_URL=/api           # API地址
```

## 🛣️ 后期规划

### 数据库迁移
当用户量增长后，可以迁移到数据库：
1. 安装PostgreSQL或MongoDB
2. 修改 `backend/src/services/storage.ts` 使用数据库
3. 保持API接口不变，平滑迁移

### 功能扩展
- [ ] 用户认证系统
- [ ] 更多水印样式
- [ ] AI智能水印位置
- [ ] 视频水印支持
- [ ] 移动端APP
- [ ] 微信小程序版本

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 开源协议

[MIT License](LICENSE)

## 👤 作者

**XCXHY**

- GitHub: [@xcxhy](https://github.com/xcxhy)
- 项目地址: [XCXHY-Watermark](https://github.com/xcxhy/XCXHY-Watermark)

## ⭐ Star History

如果这个项目对你有帮助，请给一个 Star ⭐️

---

Made with ❤️ by XCXHY
