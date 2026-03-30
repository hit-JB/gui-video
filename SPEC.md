# Video Downloader - 多平台本地视频下载器

## 1. Project Overview

- **项目名称**: Video Downloader
- **类型**: 全栈 Web 应用 (本地工具)
- **核心功能**: 支持 YouTube、Bilibili、快手、抖音的视频搜索与下载，支持分辨率选择
- **目标用户**: 需要离线保存视频内容的用户

## 2. Technology Stack

### Backend
- **Framework**: FastAPI (Python)
- **下载引擎**: yt-dlp
- **视频处理**: FFmpeg (需安装)
- **CORS**: fastapi-corsenabled

### Frontend
- **Framework**: React 18 + TypeScript
- **构建工具**: Vite
- **样式**: TailwindCSS
- **HTTP Client**: Axios
- **UI Components**: 自定义组件

## 3. UI/UX Specification

### Layout Structure
- **Header**: 固定顶部，应用标题 + 状态指示
- **Main Content**: 
  - 左侧：搜索/输入面板 (40%)
  - 右侧：结果列表 + 下载面板 (60%)
- **Footer**: 简洁版权信息

### Visual Design

**Color Palette**
- Primary: `#0F0F0F` (深黑背景)
- Secondary: `#1A1A1A` (卡片背景)
- Accent: `#FF6B6B` (珊瑚红 - 行动按钮)
- Accent Secondary: `#4ECDC4` (青绿 - 成功状态)
- Text Primary: `#FFFFFF`
- Text Secondary: `#A0A0A0`
- Border: `#2A2A2A`

**Typography**
- 标题: "Outfit", 700 weight
- 正文: "DM Sans", 400/500 weight
- 代码/路径: "JetBrains Mono"

**Spacing**
- Base unit: 4px
- Card padding: 24px
- Section gap: 32px

### Components

1. **SearchPanel**
   - 输入框：关键词/URL 输入
   - 平台选择：多选按钮 (YouTube, Bilibili, 快手, 抖音)
   - 下载路径选择：文件夹选择器 + 路径输入
   - 搜索按钮

2. **ResolutionSelector**
   - 下拉菜单显示可用分辨率
   - 格式：1080p, 720p, 480p, 360p, 音频-only
   - 默认：最佳质量

3. **VideoCard**
   - 缩略图
   - 标题
   - 时长
   - 平台标签
   - 分辨率选择下拉
   - 下载按钮
   - 下载进度条

4. **DownloadQueue**
   - 当前下载列表
   - 进度百分比
   - 速度显示
   - 取消按钮

## 4. Functionality Specification

### Backend API Endpoints

```
GET  /api/platforms              - 获取支持的平台列表
POST /api/search                 - 搜索视频 (params: keyword, platforms[])
GET  /api/video/{video_id}       - 获取视频详情 + 可用分辨率
POST /api/download               - 开始下载 (body: video_url, resolution, output_path)
GET  /api/download/status/{task_id} - 获取下载状态
POST /api/download/cancel/{task_id} - 取消下载
GET  /api/downloads               - 获取下载历史
```

### Supported Platforms
- YouTube (youtube.com, youtu.be)
- Bilibili (bilibili.com)
- 快手 (kuaishou.com)
- 抖音 (douyin.com)

### Core Features
1. **视频搜索**: 输入关键词，跨平台搜索
2. **链接解析**: 直接输入视频链接，自动识别平台
3. **分辨率选择**: 显示可用分辨率列表，用户选择
4. **批量下载**: 支持多个视频排队下载
5. **下载管理**: 暂停/继续/取消
6. **自定义路径**: 用户指定下载保存位置

### Data Flow
1. 用户输入 → 前端发送到后端 API
2. 后端调用 yt-dlp 获取视频信息
3. 后端返回可用分辨率列表
4. 用户选择分辨率 → 发起下载
5. 后端实时推送下载进度 (SSE 或轮询)
6. 下载完成 → 通知前端

## 5. Acceptance Criteria

- [ ] 后端能解析 YouTube、Bilibili、快手、抖音链接
- [ ] 前端能显示视频搜索结果
- [ ] 支持选择不同分辨率下载
- [ ] 下载进度实时显示
- [ ] 能自定义下载保存路径
- [ ] 下载完成有通知
- [ ] UI 响应流畅，动画流畅

## 6. File Structure

```
video-downloader/
├── backend/
│   ├── main.py              # FastAPI 应用入口
│   ├── downloader.py        # yt-dlp 下载逻辑
│   ├── requirements.txt     # Python 依赖
│   └── platforms.py        # 平台配置
├── frontend/
│   ├── src/
│   │   ├── components/      # React 组件
│   │   ├── api/             # API 调用
│   │   ├── types/           # TypeScript 类型
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.js
└── README.md
```
