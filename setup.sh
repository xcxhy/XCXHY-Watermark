#!/bin/bash

echo "🚀 XCXHY-Watermark 快速启动脚本"
echo "================================="

# 检查Node版本
if ! command -v node &> /dev/null; then
    echo "❌ 未找到Node.js，请先安装Node.js (>= 16.x)"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "⚠️  Node.js版本过低 (当前: $(node -v))，建议升级到 20.x+"
    echo "项目可能无法正常运行"
fi

echo "✅ Node.js 版本: $(node -v)"
echo ""

# 安装后端依赖
echo "📦 安装后端依赖..."
cd backend
if [ ! -d "node_modules" ]; then
    npm install
else
    echo "后端依赖已存在，跳过安装"
fi

# 创建环境变量文件
if [ ! -f ".env" ]; then
    echo "📝 创建后端环境变量文件..."
    cp .env.example .env
fi

# 创建必要的目录
mkdir -p uploads data

cd ..

# 安装前端依赖
echo "📦 安装前端依赖..."
cd frontend
if [ ! -d "node_modules" ]; then
    npm install
else
    echo "前端依赖已存在，跳过安装"
fi

cd ..

echo ""
echo "✨ 安装完成！"
echo ""
echo "启动服务："
echo "  1️⃣  后端: cd backend && npm run dev"
echo "  2️⃣  前端: cd frontend && npm run dev"
echo ""
echo "或使用Docker："
echo "  🐳 docker-compose up -d"
echo ""
echo "访问地址："
echo "  📱 前端: http://localhost:3000"
echo "  🔧 后端: http://localhost:5000"
echo ""
echo "查看文档："
echo "  📖 README.md - 项目说明"
echo "  🚀 DEPLOYMENT.md - 部署指南"
echo "  💻 DEVELOPMENT.md - 开发指南"
echo ""
echo "================================="
echo "Happy Coding! 🎉"
