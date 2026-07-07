# 快速参考

## 🎯 一分钟上手

### 本地开发
```bash
# 1. 克隆项目
git clone https://github.com/xcxhy/XCXHY-Watermark.git
cd XCXHY-Watermark

# 2. 运行启动脚本
./setup.sh

# 3. 启动服务（开两个终端）
# 终端1 - 后端
cd backend && npm run dev

# 终端2 - 前端  
cd frontend && npm run dev

# 4. 访问应用
# 打开 http://localhost:3000
```

### Docker一键部署
```bash
# 1. 构建并启动
docker-compose up -d

# 2. 访问应用
# 打开 http://localhost

# 3. 查看日志
docker-compose logs -f
```

## 📁 目录说明

```
.
├── frontend/          前端React应用
│   ├── src/
│   │   ├── pages/    页面组件
│   │   ├── api/      API调用
│   │   └── store/    状态管理
│   └── package.json
│
├── backend/           后端Node.js服务
│   ├── src/
│   │   ├── routes/   路由定义
│   │   └── services/ 业务逻辑
│   ├── uploads/      上传文件（自动创建）
│   └── data/         数据存储（自动创建）
│
├── docker/           Docker配置
└── README.md         项目文档
```

## 🔧 常用命令

### 开发
```bash
# 后端开发模式（热重载）
cd backend && npm run dev

# 前端开发模式（热重载）
cd frontend && npm run dev

# 构建前端
cd frontend && npm run build

# 构建后端
cd backend && npm run build
```

### Docker
```bash
# 启动所有服务
docker-compose up -d

# 停止服务
docker-compose down

# 重启服务
docker-compose restart

# 查看日志
docker-compose logs -f [service]

# 重新构建
docker-compose up -d --build
```

### 维护
```bash
# 清理上传文件（30天前）
find backend/uploads -type f -mtime +30 -delete

# 备份数据
tar -czf backup.tar.gz backend/data backend/uploads

# 查看磁盘使用
du -sh backend/uploads backend/data
```

## 🌐 API端点

### 模板
```
GET    /api/templates/public           获取公开模板
GET    /api/templates/:id              获取模板详情
POST   /api/templates                  创建模板
PUT    /api/templates/:id              更新模板
DELETE /api/templates/:id              删除模板
POST   /api/templates/:id/like         点赞模板
POST   /api/templates/:id/use          增加使用次数
```

### 图片
```
POST   /api/images/upload              上传图片
POST   /api/images/process             处理图片
POST   /api/images/process-with-template  使用模板处理
```

### 批量
```
POST   /api/batch                      创建批量任务
GET    /api/batch/:id                  获取任务状态
GET    /api/batch/:id/download         下载结果（ZIP）
```

## ⚙️ 配置文件

### 后端 (.env)
```env
PORT=5000                # 端口
NODE_ENV=development     # 环境
UPLOAD_DIR=./uploads     # 上传目录
DATA_DIR=./data          # 数据目录
MAX_FILE_SIZE=10485760   # 最大文件10MB
CORS_ORIGIN=http://localhost:3000
```

### 前端 (.env)
```env
VITE_API_URL=/api       # API地址
```

## 🐛 故障排查

### 端口被占用
```bash
# 查看端口占用
lsof -i :3000
lsof -i :5000

# 杀死进程
kill -9 [PID]
```

### 依赖安装失败
```bash
# 清理缓存重新安装
rm -rf node_modules package-lock.json
npm install
```

### Docker问题
```bash
# 查看容器状态
docker ps -a

# 查看详细日志
docker logs [container_id]

# 重新构建强制不使用缓存
docker-compose build --no-cache
```

### 图片处理失败
```bash
# 检查Sharp是否正确安装
cd backend
npm list sharp

# 重新安装Sharp
npm rebuild sharp
```

## 📊 性能指标

### 推荐配置
- **开发环境**: 4GB RAM
- **生产环境**: 8GB RAM
- **并发处理**: 单次批量最多100张
- **文件大小限制**: 10MB/张

### 优化建议
1. 定期清理旧文件
2. 启用Nginx缓存
3. 使用CDN加速静态资源
4. 图片压缩质量设为85-90%

## 🔐 安全建议

1. 生产环境修改默认端口
2. 配置防火墙规则
3. 启用HTTPS（Let's Encrypt）
4. 限制上传文件大小和类型
5. 添加请求频率限制

## 📚 相关文档

- [README.md](README.md) - 项目说明
- [DEPLOYMENT.md](DEPLOYMENT.md) - 详细部署指南
- [DEVELOPMENT.md](DEVELOPMENT.md) - 开发指南

## 💡 快速技巧

### 批量创建测试模板
```bash
curl -X POST http://localhost:5000/api/templates \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试模板",
    "description": "测试用",
    "thumbnail": "",
    "config": {"watermarks": []},
    "isPublic": true
  }'
```

### 测试图片上传
```bash
curl -X POST http://localhost:5000/api/images/upload \
  -F "image=@test.jpg"
```

### 查看系统资源
```bash
# Docker容器资源使用
docker stats

# 磁盘使用
df -h

# 内存使用
free -h
```

## ❓ 获取帮助

- 📧 GitHub Issues: https://github.com/xcxhy/XCXHY-Watermark/issues
- 📖 文档: https://github.com/xcxhy/XCXHY-Watermark
- 💬 Discussions: https://github.com/xcxhy/XCXHY-Watermark/discussions

---

最后更新: 2026-01-04
