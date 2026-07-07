# 部署指南

## 概述
本文档介绍如何将 XCXHY-Watermark 部署到生产环境。

## 服务器选择

### 推荐配置
- **基础版**：2核CPU / 4GB内存 / 20GB硬盘
- **标准版**：4核CPU / 8GB内存 / 40GB硬盘
- **企业版**：8核CPU / 16GB内存 / 100GB硬盘

### 云服务商推荐
- 阿里云 ECS
- 腾讯云 CVM
- AWS EC2
- DigitalOcean Droplet

## 一键部署脚本

创建 `deploy.sh`：

```bash
#!/bin/bash

echo "🚀 开始部署 XCXHY-Watermark..."

# 检查Docker
if ! command -v docker &> /dev/null; then
    echo "安装 Docker..."
    curl -fsSL https://get.docker.com -o get-docker.sh
    sudo sh get-docker.sh
    rm get-docker.sh
fi

# 检查Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "安装 Docker Compose..."
    sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    sudo chmod +x /usr/local/bin/docker-compose
fi

# 克隆代码（如果不存在）
if [ ! -d "XCXHY-Watermark" ]; then
    echo "克隆代码..."
    git clone https://github.com/xcxhy/XCXHY-Watermark.git
fi

cd XCXHY-Watermark

# 创建环境变量文件
if [ ! -f "backend/.env" ]; then
    echo "创建环境变量文件..."
    cp backend/.env.example backend/.env
fi

# 构建并启动
echo "构建并启动服务..."
docker-compose down
docker-compose up -d --build

echo "✅ 部署完成！"
echo "📝 访问地址: http://$(curl -s ifconfig.me)"
echo "📊 查看日志: docker-compose logs -f"
```

运行脚本：
```bash
chmod +x deploy.sh
./deploy.sh
```

## 域名配置

### 1. DNS解析
在域名管理面板添加A记录：
```
类型: A
主机记录: @ 或 www
记录值: 你的服务器IP
TTL: 600
```

### 2. Nginx配置
```bash
sudo apt update
sudo apt install nginx -y

# 创建配置文件
sudo nano /etc/nginx/sites-available/watermark.conf
```

配置内容：
```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    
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
sudo ln -s /etc/nginx/sites-available/watermark.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 3. SSL证书（HTTPS）
```bash
# 安装Certbot
sudo apt install certbot python3-certbot-nginx -y

# 获取证书
sudo certbot --nginx -d your-domain.com -d www.your-domain.com

# 测试自动续期
sudo certbot renew --dry-run
```

## 性能优化

### 1. 修改Docker Compose配置
```yaml
services:
  backend:
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 2G
    environment:
      - NODE_ENV=production
      
  frontend:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 512M
```

### 2. Nginx缓存
在nginx配置中添加：
```nginx
# 缓存配置
proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=my_cache:10m max_size=1g inactive=60m;

location / {
    proxy_cache my_cache;
    proxy_cache_valid 200 1h;
    proxy_cache_use_stale error timeout http_500 http_502 http_503;
    # ... 其他配置
}
```

### 3. 定期清理
创建清理脚本 `cleanup.sh`：
```bash
#!/bin/bash
# 清理30天前的文件
find /path/to/XCXHY-Watermark/backend/uploads -type f -mtime +30 -delete

# 清理Docker
docker system prune -af --volumes
```

添加到crontab：
```bash
# 每天凌晨3点执行
0 3 * * * /path/to/cleanup.sh
```

## 监控和日志

### 查看日志
```bash
# 实时日志
docker-compose logs -f

# 后端日志
docker-compose logs backend

# 前端日志
docker-compose logs frontend
```

### 系统监控
安装监控工具：
```bash
# 安装htop
sudo apt install htop

# 查看资源使用
htop
docker stats
```

## 备份策略

### 1. 自动备份脚本
创建 `backup.sh`：
```bash
#!/bin/bash
BACKUP_DIR="/backup/watermark"
DATE=$(date +%Y%m%d_%H%M%S)

# 创建备份目录
mkdir -p $BACKUP_DIR

# 备份数据
cd /path/to/XCXHY-Watermark
tar -czf $BACKUP_DIR/backup_$DATE.tar.gz backend/data backend/uploads

# 保留最近7天的备份
find $BACKUP_DIR -name "backup_*.tar.gz" -mtime +7 -delete

echo "备份完成: backup_$DATE.tar.gz"
```

### 2. 添加定时任务
```bash
# 编辑crontab
crontab -e

# 每天凌晨2点备份
0 2 * * * /path/to/backup.sh
```

### 3. 远程备份（可选）
```bash
# 上传到云存储
# 示例：阿里云OSS
ossutil cp /backup/watermark/*.tar.gz oss://your-bucket/backups/
```

## 故障排查

### 常见问题

#### 1. 端口被占用
```bash
# 查看端口占用
sudo lsof -i :80
sudo lsof -i :5000

# 修改docker-compose.yml中的端口映射
```

#### 2. 内存不足
```bash
# 增加swap空间
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

#### 3. 容器无法启动
```bash
# 查看详细日志
docker-compose logs backend
docker-compose logs frontend

# 重新构建
docker-compose down
docker-compose up -d --build --force-recreate
```

## 安全加固

### 1. 防火墙配置
```bash
# UFW防火墙
sudo apt install ufw
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### 2. 限制上传文件大小
修改 `backend/.env`：
```env
MAX_FILE_SIZE=10485760  # 10MB
```

### 3. 添加访问限制
在nginx配置中添加：
```nginx
# 限制请求频率
limit_req_zone $binary_remote_addr zone=mylimit:10m rate=10r/s;

server {
    location /api {
        limit_req zone=mylimit burst=20;
        # ...
    }
}
```

## 升级和更新

### 更新代码
```bash
cd XCXHY-Watermark
git pull origin main
docker-compose down
docker-compose up -d --build
```

### 滚动更新（零宕机）
```bash
# 使用docker-compose滚动更新
docker-compose up -d --no-deps --build backend
docker-compose up -d --no-deps --build frontend
```

## 联系支持

遇到问题？
- 📧 Email: support@example.com
- 💬 GitHub Issues: https://github.com/xcxhy/XCXHY-Watermark/issues
- 📖 文档: https://github.com/xcxhy/XCXHY-Watermark

---

祝你部署顺利！🚀
