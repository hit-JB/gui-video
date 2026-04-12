# Video Downloader - 项目架构文档

## 1. 当前架构

### 1.1 代码规模
| 文件 | 行数 | 说明 |
|------|------|------|
| main.py | ~1100 | 所有逻辑混在一起 |
| recognition_routes.py | ~870 | API路由+数据库 |
| video_recognition.py | ~780 | AI识别逻辑 |
| RecognitionPanel.tsx | ~930 | 最大组件 |

### 1.2 问题
1. **职责不清**: main.py 包含下载、解析、评论、数据库等所有逻辑
2. **难以测试**: 单文件不利于单元测试
3. **扩展困难**: 新增功能需要修改大文件

---

## 2. 简化架构方案

### 2.1 设计原则
- **KISS**: 保持简单，不过度设计
- **3层架构**: models/services/adapters + api
- **渐进式重构**: 不重写，逐步抽取

### 2.2 目标结构

```
video-downloader/
├── backend/
│   ├── main.py                  # 应用入口
│   │
│   ├── config.py                # 配置 (环境变量)
│   │
│   ├── models/                 # 数据模型
│   │   ├── video.py            # Video 数据类
│   │   ├── download_task.py   # DownloadTask
│   │   └── recognition.py      # RecognitionTask & Result
│   │
│   ├── services/               # 业务逻辑
│   │   ├── download.py         # 下载服务
│   │   ├── parser.py          # 视频解析服务
│   │   ├── recognition.py     # AI识别服务
│   │   └── commentary.py      # 解说生成服务
│   │
│   ├── adapters/               # 外部服务封装
│   │   ├── ytdlp.py           # yt-dlp 封装
│   │   ├── dashscope.py       # 通义千问 API
│   │   └── oss.py             # 阿里云 OSS
│   │
│   ├── repositories/           # 数据持久化
│   │   ├── db.py              # SQLite 连接
│   │   └── task_repo.py       # 任务仓储
│   │
│   └── api/                   # API 路由
│       ├── download.py
│       ├── recognition.py
│       └── search.py
│
└── frontend/
    └── src/
        ├── api/                 # API 调用
        ├── components/         # UI 组件
        ├── hooks/              # 业务 Hooks
        └── types/              # 类型定义
```

---

## 3. 模块职责

### 3.1 models/ - 数据模型
```python
# models/video.py
@dataclass
class Video:
    id: str
    title: str
    platform: str
    url: str
    thumbnail: str
    duration: int
    resolutions: List[Resolution]
```

### 3.2 services/ - 业务逻辑
```python
# services/download.py
class DownloadService:
    def start_download(self, url: str, resolution: str) -> str: ...
    def cancel_download(self, task_id: str) -> bool: ...
    def get_status(self, task_id: str) -> DownloadTask: ...

# services/recognition.py  
class RecognitionService:
    def recognize(self, video_path: str, target_platform: str) -> str: ...
    def generate_commentary(self, task_id: str, platform: str) -> str: ...
```

### 3.3 adapters/ - 外部服务
```python
# adapters/ytdlp.py
class YtDlpAdapter:
    def parse(self, url: str) -> Video: ...
    def download(self, url: str, output_path: str) -> str: ...

# adapters/dashscope.py
class DashScopeAdapter:
    def analyze_frames(self, frames: List[str]) -> RecognitionResult: ...
    def generate_text(self, prompt: str) -> str: ...
```

### 3.4 repositories/ - 数据持久化
```python
# repositories/db.py
class Database:
    def get_connection() -> sqlite3.Connection: ...

# repositories/task_repo.py
class TaskRepository:
    def save(self, task: DownloadTask) -> None: ...
    def get(self, task_id: str) -> Optional[DownloadTask]: ...
    def list(self, limit: int) -> List[DownloadTask]: ...
```

---

## 4. 重构计划

### Phase 1: 后端重构 (2-3天)
| 顺序 | 模块 | 工作量 | 说明 |
|------|------|--------|------|
| 1 | 抽取 config.py | 0.5h | 从 main.py 提取配置 |
| 2 | 创建 models/ | 1h | 定义数据类 |
| 3 | 抽取 adapters/ | 2h | yt-dlp, dashscope 封装 |
| 4 | 抽取 services/ | 3h | 业务逻辑分离 |
| 5 | 抽取 repositories/ | 1h | 数据库操作 |
| 6 | 重构 api/ | 1h | 路由调用新服务 |

### Phase 2: 前端优化 (1-2天)
| 顺序 | 模块 | 工作量 | 说明 |
|------|------|--------|------|
| 1 | 拆分 RecognitionPanel | 2h | 拆分为小组件 |
| 2 | 创建 hooks/ | 1h | 业务逻辑 Hooks |
| 3 | 整理 api/ | 0.5h | 统一调用方式 |

---

## 5. 迁移策略

### 5.1 原则
1. **API 不变**: 保持对外接口兼容
2. **逐步迁移**: 每次只重构一个模块
3. **测试验证**: 每个模块重构后手动测试
4. **提交记录**: 每个改动单独 commit

### 5.2 步骤
```
1. 创建新目录结构
2. 抽取 config.py
3. 抽取 models/
4. 抽取 adapters/
5. 抽取 services/
6. 抽取 repositories/
7. 重构 api/
8. 清理 main.py
```

---

## 6. 技术选型

| 模块 | 技术 | 理由 |
|------|------|------|
| 框架 | FastAPI | 当前使用，良好 |
| 数据库 | SQLite | 当前使用，足够 |
| ORM | 无 | 不需要，简单 SQL 足够 |
| DI 框架 | 无 | 函数注入足够 |
| 前端状态 | React Hooks | 当前使用，足够 |

---

## 7. 预期收益

| 指标 | 当前 | 重构后 |
|------|------|--------|
| 单文件行数 | ~1100 | <200 |
| 模块独立性 | 低 | 高 |
| 可测试性 | 差 | 好 |
| 新功能开发速度 | 慢 | 快 |

---

## 8. 风险与缓解

| 风险 | 缓解措施 |
|------|----------|
| 重构期间功能损坏 | API 不变，保持兼容 |
| 重构周期过长 | 简化架构，减少模块 |
| 人员不熟悉新结构 | 文档清晰，逐步迁移 |
