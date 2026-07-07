#!/bin/bash
# ============================================
# 国内服务器 Docker 环境配置脚本
# 用法: chmod +x setup-server.sh && ./setup-server.sh
# ============================================

set -e

echo "🔧 配置国内 Docker 环境..."

# ---------- 1. 安装 Docker ----------
if ! command -v docker &> /dev/null; then
    echo "📦 安装 Docker..."
    curl -fsSL https://get.docker.com | sh
    sudo systemctl enable docker
    sudo systemctl start docker
else
    echo "✅ Docker 已安装"
fi

# ---------- 2. Docker Hub 镜像加速 ----------
echo "🚀 配置 Docker 镜像加速器..."
sudo mkdir -p /etc/docker
sudo tee /etc/docker/daemon.json > /dev/null <<'DAEMON'
{
  "registry-mirrors": [
    "https://mirror.ccs.tencentyun.com",
    "https://hub-mirror.c.163.com",
    "https://docker.mirrors.ustc.edu.cn"
  ],
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
DAEMON

sudo systemctl daemon-reload
sudo systemctl restart docker
echo "✅ Docker 镜像加速配置完成"

# ---------- 3. 验证 ----------
echo "🧪 测试拉取镜像..."
if docker pull hello-world &> /dev/null; then
    echo "✅ Docker 镜像拉取正常"
else
    echo "⚠️  拉取测试失败，请手动检查 /etc/docker/daemon.json"
fi

echo ""
echo "============================================"
echo "  ✅ 配置完成！"
echo ""
echo "  接下来："
echo "  1. cd XCXHY-Watermark"
echo "  2. cp backend/.env.example backend/.env"
echo "  3. vim backend/.env   # 修改密钥和域名"
echo "  4. docker compose up -d --build"
echo "============================================"
