# Video Downloader 🎬

多平台本地视频下载器，支持 YouTube、Bilibili、快手、抖音。

## 功能特性

- 🔍 **跨平台搜索**: 输入关键词同时搜索多个平台
- 🔗 **链接解析**: 直接输入视频链接自动解析
- 📺 **分辨率选择**: 支持多种画质选择
- 📁 **自定义路径**: 指定下载保存位置
- ⏳ **进度实时**: 下载进度实时显示
- 🚀 **批量下载**: 支持多个视频排队下载

## 技术栈

- **后端**: FastAPI + Python
- **下载引擎**: yt-dlp
- **前端**: React 18 + TypeScript + Vite
- **样式**: TailwindCSS

## 快速开始

### 1. 安装依赖

```bash
# 安装后端依赖
cd backend
pip install -r requirements.txt

# 安装前端依赖
cd ../frontend
npm install
```

### 2. 启动服务

**后端 (端口 8000):**
```bash
cd backend
python main.py
# 或
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

**前端 (端口 3000):**
```bash
cd frontend
npm run dev
```

### 3. 使用

1. 打开浏览器访问 http://localhost:3000
2. 输入视频链接或关键词
3. 选择平台（可选）
4. 设置下载保存路径
5. 点击搜索，选择分辨率
6. 开始下载

## 前置要求

- Python 3.8+
- Node.js 18+
- FFmpeg (用于视频处理)

## 支持的平台

| 平台 | 域名 | 状态 |
|------|------|------|
| YouTube | youtube.com, youtu.be | ✅ |
| Bilibili | bilibili.com | ✅ |
| 快手 | kuaishou.com | ✅ |
| 抖音 | douyin.com | ✅ |

## API 接口

```
GET  /api/platforms              - 获取支持的平台列表
POST /api/search                 - 搜索视频
POST /api/parse                  - 解析 URL 获取视频信息
POST /api/download               - 开始下载
GET  /api/download/status/{task_id} - 获取下载状态
POST /api/download/cancel/{task_id} - 取消下载
GET  /api/downloads              - 获取下载历史
```

## 配置说明

默认下载路径: `~/Downloads`

可以在前端界面修改下载路径。

## 注意事项

- 部分视频可能因地区限制无法下载
- 请确保遵守相关平台的服务条款
- 下载仅供个人学习使用，请尊重版权

## License

MIT
