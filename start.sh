#!/bin/bash
# Video Downloader 一键启动脚本

set -e

PROJECT_DIR="/Users/boi/code/project/gui-video"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"

echo "🚀 启动 Video Downloader..."
echo ""

# 加载环境变量
source ~/.bash_profile 2>/dev/null || true

# 启动后端
echo "📦 启动后端..."
cd "$BACKEND_DIR"
source ~/anaconda3/etc/profile.d/conda.sh
conda activate video-dl

# 检查后端是否已运行
if lsof -i :8001 > /dev/null 2>&1; then
    echo "⚠️  后端已在运行 (端口 8001)"
else
    nohup python3 main.py > server.log 2>&1 &
    sleep 2
    echo "✅ 后端已启动: http://localhost:8001"
fi

# 启动前端
echo ""
echo "🎨 启动前端..."
cd "$FRONTEND_DIR"

# 检查前端是否已运行
if lsof -i :3000 > /dev/null 2>&1; then
    echo "⚠️  前端已在运行 (端口 3000)"
else
    npm run dev &
    sleep 2
    echo "✅ 前端已启动: http://localhost:3000"
fi

echo ""
echo "═══════════════════════════════════════"
echo "🎉 Video Downloader 已启动！"
echo "═══════════════════════════════════════"
echo ""
echo "  前端:  http://localhost:3000"
echo "  后端:  http://localhost:8001"
echo "  文档:  http://localhost:8001/docs"
echo ""
echo "按 Ctrl+C 停止服务"
echo ""

# 等待用户中断
wait
