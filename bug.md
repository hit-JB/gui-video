# 项目 Bug 记录

## 已解决

### 1. 视频解析接口调用格式问题 ✅
- **问题描述**: 无法正确调用视频解析接口
- **原因**: curl 调用格式不正确
- **正确的调用方式**: 
  ```bash
  curl -X POST http://localhost:8001/api/parse \
    -H "Content-Type: application/json" \
    -d '"视频URL"'
  ```
- **验证**: 测试成功返回视频信息
  ```json
  {
    "video": {
      "id": "esNh6pImt_s",
      "title": "🥷🏻🦾🦾🦾",
      "platform": "youtube",
      ...
    }
  }
  ```

### 2. 文件名编码问题 ✅ (已可正常工作)
- **问题描述**: 文件名包含 emoji 字符
- **实际情况**: Python/SQLite 可以正常处理 emoji 文件名
- **验证**: 文件成功保存 `🥷🏻🦾🦾🦾-esNh6pImt_s.mp4`
- **备注**: 后端 API 正常处理，前端显示可能需要 URL 编码处理

### 3. 数据库表结构问题 ✅
- **问题描述**: `target_platform` 和 `commentary` 列不存在
- **解决方案**: 重建数据库表结构
- **状态**: ✅ 已修复

### 4. 数据库路径问题 ✅
- **问题描述**: 代码使用了错误的数据库路径
- **解决方案**: 修改 DB_PATH 为 `__file__` 所在目录
- **状态**: ✅ 已修复

### 5. AI 视频识别功能 ✅
- 测试视频: `https://www.youtube.com/shorts/esNh6pImt_s`
- 目标平台: 快手 (kuaishou)
- 识别结果: 成功生成摘要、标签、分类
- 平台解说: 成功生成快手风格文案
- **状态**: ✅ 正常工作

### 6. 下载功能 ✅
- 测试视频: `https://www.youtube.com/shorts/esNh6pImt_s`
- 下载结果: 成功
- **状态**: ✅ 正常工作

### 7. 下载列表功能 ✅
- **状态**: ✅ 正常工作

---

## 测试记录 (2026-04-10)

| 功能 | 接口 | 状态 | 备注 |
|------|------|------|------|
| 视频解析 | POST /api/parse | ✅ 正常 | 正确调用格式: `-d '"URL"'` |
| 视频下载 | POST /api/download | ✅ 正常 | |
| 下载列表 | GET /api/downloads | ✅ 正常 | |
| AI 识别 | POST /api/recognition/recognize | ✅ 正常 | |
| 识别结果查询 | GET /api/recognition/result/{id} | ✅ 正常 | |
| 平台风格生成 | GET /api/recognition/platforms | ✅ 正常 | |

---

## 功能清单

| 功能 | 状态 | 说明 |
|------|------|------|
| 多平台视频解析 | ✅ | YouTube, Bilibili, 快手, 抖音 |
| 视频下载 | ✅ | 支持多种分辨率 |
| 下载队列管理 | ✅ | 暂停/继续/删除 |
| AI 视频识别 | ✅ | 基于通义千问 VL |
| 平台风格解说 | ✅ | 快手/抖音/小红书/B站/YouTube |
| 视频帧提取 | ✅ | 均匀分布/按秒间隔 |

