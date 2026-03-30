"""
多平台视频下载器 - 后端
支持 YouTube、Bilibili、快手、抖音
"""
import os
import json
import asyncio
import threading
import sqlite3
from typing import Dict, List, Optional, Any
from pathlib import Path
from datetime import datetime
from dataclasses import dataclass, field
from enum import Enum

from fastapi import FastAPI, HTTPException, BackgroundTasks, Query, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import yt_dlp

app = FastAPI(title="Video Downloader API", version="1.0.0")

# CORS 配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============= 数据库配置 =============

DB_PATH = os.path.join(os.path.dirname(__file__), "downloads.db")

def init_db():
    """初始化数据库"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS download_history (
            task_id TEXT PRIMARY KEY,
            url TEXT NOT NULL,
            resolution TEXT,
            output_path TEXT,
            status TEXT NOT NULL,
            progress REAL DEFAULT 0,
            speed TEXT,
            filename TEXT,
            error TEXT,
            logs TEXT,
            created_at TEXT NOT NULL,
            completed_at TEXT,
            video_title TEXT,
            video_thumbnail TEXT,
            video_duration INTEGER,
            platform TEXT
        )
    ''')
    # 配置表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS config (
            key TEXT PRIMARY KEY,
            value TEXT
        )
    ''')
    conn.commit()
    conn.close()

def get_config_value(key: str, default: str = None) -> str:
    """获取配置值"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT value FROM config WHERE key = ?', (key,))
    row = cursor.fetchone()
    conn.close()
    return row[0] if row else default

def set_config_value(key: str, value: str):
    """设置配置值"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)', (key, value))
    conn.commit()
    conn.close()

def save_task_to_db(task):
    """保存任务到数据库"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT OR REPLACE INTO download_history 
        (task_id, url, resolution, output_path, status, progress, speed, filename, error, logs, created_at, completed_at, video_title, video_thumbnail, video_duration, platform)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        task.task_id,
        task.url,
        task.resolution,
        task.output_path,
        task.status.value if hasattr(task.status, 'value') else task.status,
        task.progress,
        task.speed,
        task.filename,
        task.error,
        json.dumps(task.logs, ensure_ascii=False) if task.logs else '[]',
        task.created_at,
        task.completed_at,
        getattr(task, 'video_title', None),
        getattr(task, 'video_thumbnail', None),
        getattr(task, 'video_duration', None),
        getattr(task, 'platform', None),
    ))
    conn.commit()
    conn.close()

def get_history_from_db(limit: int = 50, status: str = None):
    """从数据库获取历史记录"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    if status:
        cursor.execute('''
            SELECT task_id, url, resolution, output_path, status, progress, speed, filename, error, logs, created_at, completed_at, video_title, video_thumbnail, video_duration, platform
            FROM download_history 
            WHERE status = ?
            ORDER BY created_at DESC 
            LIMIT ?
        ''', (status, limit))
    else:
        cursor.execute('''
            SELECT task_id, url, resolution, output_path, status, progress, speed, filename, error, logs, created_at, completed_at, video_title, video_thumbnail, video_duration, platform
            FROM download_history 
            ORDER BY created_at DESC 
            LIMIT ?
        ''', (limit,))
    
    rows = cursor.fetchall()
    conn.close()
    
    return [{
        'task_id': row[0],
        'url': row[1],
        'resolution': row[2],
        'output_path': row[3],
        'status': row[4],
        'progress': row[5],
        'speed': row[6],
        'filename': row[7],
        'error': row[8],
        'logs': json.loads(row[9]) if row[9] else [],
        'created_at': row[10],
        'completed_at': row[11],
        'video_title': row[12],
        'video_thumbnail': row[13],
        'video_duration': row[14],
        'platform': row[15],
    } for row in rows]

def delete_task_from_db(task_id: str):
    """从数据库删除任务"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('DELETE FROM download_history WHERE task_id = ?', (task_id,))
    conn.commit()
    conn.close()

# 启动时初始化数据库
init_db()


# ============= 数据模型 =============

class Platform(str, Enum):
    YOUTUBE = "youtube"
    BILIBILI = "bilibili"
    KUAISHOU = "kuaishou"
    DOUYIN = "douyin"


class DownloadStatus(str, Enum):
    PENDING = "pending"
    DOWNLOADING = "downloading"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class VideoInfo(BaseModel):
    id: str
    title: str
    thumbnail: str
    duration: int
    platform: str
    url: str
    description: Optional[str] = None
    author: Optional[str] = None
    upload_date: Optional[str] = None


class ResolutionOption(BaseModel):
    format_id: str
    ext: str
    resolution: str
    filesize: Optional[int] = None
    note: Optional[str] = None


class VideoDetail(BaseModel):
    video: VideoInfo
    resolutions: List[ResolutionOption]


class DownloadRequest(BaseModel):
    url: str
    resolution: str = "best"
    output_path: str = "./downloads"
    filename_template: str = "%(title)s.%(ext)s"


class DownloadTask(BaseModel):
    task_id: str
    url: str
    resolution: str
    output_path: str
    status: DownloadStatus
    progress: float = 0.0
    speed: Optional[str] = None
    eta: Optional[str] = None
    filename: Optional[str] = None
    error: Optional[str] = None
    created_at: str
    completed_at: Optional[str] = None
    logs: List[str] = []  # 新增：日志列表


# ============= 全局状态 =============

download_tasks: Dict[str, DownloadTask] = {}
task_lock = threading.Lock()


# ============= yt-dlp 配置 =============

def get_ydl_opts(
    output_path: str,
    filename_template: str,
    progress_hooks: Optional[List] = None,
    format_selector: Optional[str] = None
) -> Dict:
    """获取 yt-dlp 配置"""
    opts = {
        'outtmpl': os.path.join(output_path, filename_template),
        'quiet': True,
        'no_warnings': True,
        'extract_flat': False,
    }
    
    if format_selector:
        opts['format'] = format_selector
    else:
        opts['format'] = 'bestvideo+bestaudio/best'
    
    if progress_hooks:
        opts['progress_hooks'] = progress_hooks
    
    return opts


def extract_platform(url: str) -> Optional[Platform]:
    """从 URL 提取平台"""
    url_lower = url.lower()
    if 'youtube.com' in url_lower or 'youtu.be' in url_lower:
        return Platform.YOUTUBE
    elif 'bilibili.com' in url_lower:
        return Platform.BILIBILI
    elif 'kuaishou.com' in url_lower or 'kuaishou.cn' in url_lower:
        return Platform.KUAISHOU
    elif 'douyin.com' in url_lower:
        return Platform.DOUYIN
    return None


def normalize_douyin_url(url: str) -> str:
    """标准化抖音链接"""
    # 抖音精选页面链接需要转换为视频链接
    # https://www.douyin.com/jingxuan?modal_id=xxx -> https://www.douyin.com/video/xxx
    import re
    
    # 检查是否是 jingxuan 页面带 modal_id
    modal_match = re.search(r'modal_id=(\d+)', url)
    if modal_match:
        video_id = modal_match.group(1)
        return f"https://www.douyin.com/video/{video_id}"
    
    # 检查是否是分享短链接
    # https://v.douyin.com/xxx -> 需要解析重定向
    if 'v.douyin.com' in url:
        try:
            import requests
            resp = requests.head(url, allow_redirects=True, timeout=10)
            return resp.url
        except:
            pass
    
    return url


# ============= API 路由 =============

@app.get("/api/platforms")
async def get_platforms():
    """获取支持的平台列表"""
    return {
        "platforms": [
            {"id": "youtube", "name": "YouTube", "icon": "▶️"},
            {"id": "bilibili", "name": "Bilibili", "icon": "📺"},
            {"id": "kuaishou", "name": "快手", "icon": "🎵"},
            {"id": "douyin", "name": "抖音", "icon": "🎬"},
        ]
    }


@app.post("/api/search")
async def search_videos(keyword: str = Body(...), platforms: List[str] = Body(default=["youtube", "bilibili", "kuaishou", "douyin"])):
    """搜索视频"""
    results = []
    
    # 构建搜索查询
    search_query = f"{keyword}"
    
    ydl_opts = get_ydl_opts(
        output_path="./downloads",
        filename_template="%(id)s.%(ext)s",
    )
    ydl_opts['extract_flat'] = 'in_playlist'
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            # 使用搜索引擎查找
            info = ydl.extract_info(f"ytsearch10:{search_query}", download=False)
            
            if info and 'entries' in info:
                for entry in info['entries']:
                    platform = extract_platform(entry.get('url', ''))
                    if platform and platform.value in platforms:
                        results.append({
                            "id": entry.get('id', ''),
                            "title": entry.get('title', 'Unknown'),
                            "thumbnail": entry.get('thumbnail', ''),
                            "duration": entry.get('duration', 0),
                            "platform": platform.value,
                            "url": entry.get('url', f"https://www.{platform.value}.com/watch?v={entry.get('id')}"),
                            "description": entry.get('description', ''),
                            "author": entry.get('uploader', ''),
                        })
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"搜索失败: {str(e)}")
    
    return {"results": results}


@app.post("/api/parse")
async def parse_url(url: str = Body(...)):
    """解析 URL 获取视频信息"""
    platform = extract_platform(url)
    if not platform:
        raise HTTPException(status_code=400, detail="不支持的平台")
    
    # 抖音链接标准化
    if platform == Platform.DOUYIN:
        url = normalize_douyin_url(url)
    
    # 解析时不指定格式，只获取视频信息
    ydl_opts = {
        'quiet': False,  # 开启日志方便调试
        'no_warnings': False,
        'extract_flat': False,
        # 使用系统代理（ClashX Pro）
        'proxy': 'http://127.0.0.1:7890',
        # YouTube JS 挑战解决器
        'remote_components': ['ejs:github'],
    }
    
    # YouTube 需要特殊处理
    if platform == Platform.YOUTUBE:
        # 尝试从 Chrome 获取 cookies
        try:
            ydl_opts['cookiesfrombrowser'] = ('chrome',)
        except:
            pass
    
    # 抖音需要 cookies
    if platform == Platform.DOUYIN:
        try:
            ydl_opts['cookiesfrombrowser'] = ('chrome',)
        except:
            pass
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            
            if not info:
                raise HTTPException(status_code=500, detail="无法获取视频信息")
            
            # 提取可用分辨率
            resolutions = []
            
            # 视频格式
            if 'formats' in info:
                seen_heights = set()
                for fmt in info['formats']:
                    height = fmt.get('height')
                    vcodec = fmt.get('vcodec', 'none')
                    
                    # 只保留有视频的格式
                    if vcodec != 'none' and height:
                        if height not in seen_heights:
                            seen_heights.add(height)
                            resolutions.append({
                                'format_id': fmt.get('format_id', ''),
                                'ext': fmt.get('ext', 'mp4'),
                                'resolution': f"{height}p",
                                'filesize': fmt.get('filesize') or fmt.get('filesize_approx'),
                            })
            
            # 按分辨率排序
            resolutions.sort(key=lambda x: int(x['resolution'].replace('p', '')) if x['resolution'].replace('p', '').isdigit() else 0, reverse=True)
            
            # 添加音频选项
            resolutions.append({
                'format_id': 'bestaudio',
                'ext': 'mp3',
                'resolution': '音频',
                'filesize': None,
                'note': '仅音频'
            })
            
            return {
                "video": {
                    "id": info.get('id', ''),
                    "title": info.get('title', 'Unknown'),
                    "thumbnail": info.get('thumbnail', ''),
                    "duration": info.get('duration', 0),
                    "platform": platform.value,
                    "url": url,
                    "description": info.get('description', ''),
                    "author": info.get('uploader', ''),
                    "upload_date": info.get('upload_date', ''),
                },
                "resolutions": resolutions
            }
    except Exception as e:
        error_msg = str(e)
        # 提供更友好的错误提示
        if 'connection reset' in error_msg.lower() or 'ssl' in error_msg.lower() or 'eof' in error_msg.lower():
            raise HTTPException(status_code=500, detail="网络连接失败。YouTube 被拦截，请暂时关闭广告拦截器/VPN 后重试，或使用 Bilibili 链接。")
        if 'sign in' in error_msg.lower() or 'bot' in error_msg.lower() or 'cookies' in error_msg.lower():
            raise HTTPException(status_code=500, detail="YouTube 需要验证。请在 Chrome 浏览器登录 YouTube 账号，关闭广告拦截器后重试。")
        if 'format' in error_msg.lower():
            raise HTTPException(status_code=500, detail="视频格式不可用。请尝试其他分辨率或视频。")
        raise HTTPException(status_code=500, detail=f"解析失败: {error_msg}")


@app.post("/api/download")
async def start_download(request: DownloadRequest, background_tasks: BackgroundTasks):
    """开始下载视频"""
    import uuid
    
    task_id = str(uuid.uuid4())[:8]
    
    # 确保输出目录存在
    os.makedirs(request.output_path, exist_ok=True)
    
    # 创建下载任务
    task = DownloadTask(
        task_id=task_id,
        url=request.url,
        resolution=request.resolution,
        output_path=request.output_path,
        status=DownloadStatus.PENDING,
        created_at=datetime.now().isoformat(),
        logs=[f"[{datetime.now().strftime('%H:%M:%S')}] 任务创建，等待下载..."]
    )
    
    with task_lock:
        download_tasks[task_id] = task
    
    # 保存到数据库
    save_task_to_db(task)
    
    # 后台执行下载
    background_tasks.add_task(download_video, task_id, request)
    
    return {"task_id": task_id, "status": "started"}


async def download_video(task_id: str, request: DownloadRequest):
    """下载视频的核心逻辑"""
    
    def add_log(msg: str):
        """添加日志"""
        with task_lock:
            if task_id in download_tasks:
                task = download_tasks[task_id]
                task.logs.append(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")
                if len(task.logs) > 100:
                    task.logs = task.logs[-100:]
    
    def progress_hook(d: Dict):
        if d['status'] == 'downloading':
            total = d.get('total_bytes') or d.get('total_bytes_estimate', 0)
            downloaded = d.get('downloaded_bytes', 0)
            speed = d.get('speed', 0)
            progress = (downloaded / total * 100) if total > 0 else 0
            with task_lock:
                if task_id in download_tasks:
                    task = download_tasks[task_id]
                    task.status = DownloadStatus.DOWNLOADING
                    task.progress = progress
                    if speed:
                        task.speed = f"{speed / 1024 / 1024:.2f} MB/s"
                    task.filename = d.get('filename', '')
        elif d['status'] == 'finished':
            add_log("下载完成，正在处理文件...")
            with task_lock:
                if task_id in download_tasks:
                    task = download_tasks[task_id]
                    task.status = DownloadStatus.COMPLETED
                    task.progress = 100
                    task.filename = d.get('filename', '')
                    task.completed_at = datetime.now().isoformat()
            save_task_to_db(task)

    # 先确定平台（放在最前面，避免 NameError）
    platform = extract_platform(request.url)

    add_log(f"开始解析: {request.url}")
    add_log(f"目标分辨率: {request.resolution}")
    add_log(f"保存路径: {request.output_path}")
    add_log(f"检测到平台: {platform.value if platform else '未知'}")

    # 抖音链接标准化
    download_url = request.url
    if platform == Platform.DOUYIN:
        download_url = normalize_douyin_url(request.url)
        if download_url != request.url:
            add_log(f"链接标准化: {download_url}")

    # 确定格式
    if request.resolution == '音频':
        format_spec = 'bestaudio/best'
        add_log("仅下载音频，将转换为 MP3")
    elif platform == Platform.BILIBILI:
        format_spec = 'bestvideo[vcodec^=avc1]+bestaudio/bestvideo+bestaudio/best'
        add_log("Bilibili 视频优先使用 H.264 编码")
    else:
        # 降级策略：先尝试最佳合并，失败则用单文件 best
        format_spec = 'bestvideo+bestaudio/bestvideo*+bestaudio/best'

    add_log(f"格式选择: {format_spec}")

    ydl_opts = {
        'outtmpl': os.path.join(request.output_path, "%(title)s-%(id)s.%(ext)s"),
        'format': format_spec,
        'progress_hooks': [progress_hook],
        'proxy': 'http://127.0.0.1:7890',
        'remote_components': ['ejs:github'],
        'merge_output_format': 'mp4',
        'postprocessors': [
            {'key': 'FFmpegVideoConvertor', 'preferedformat': 'mp4'}
        ],
        'format_sort': ['vcodec:h264', 'acodec:aac', 'res', 'fps'],
        'quiet': False,
        'no_warnings': False,
        'ffmpeg_location': '/opt/homebrew/bin/ffmpeg',
    }

    if request.resolution == '音频':
        ydl_opts['postprocessors'].append({
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        })

    if platform in [Platform.DOUYIN, Platform.YOUTUBE]:
        try:
            ydl_opts['cookiesfrombrowser'] = ('chrome',)
            add_log("从 Chrome 浏览器获取 cookies")
        except Exception as e:
            add_log(f"获取 cookies 失败: {str(e)}")

    add_log("开始下载...")

    def _do_download():
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([download_url])

    try:
        # 在线程池中运行阻塞的下载，不阻塞事件循环
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, _do_download)
        add_log("✅ 下载成功！")
        with task_lock:
            if task_id in download_tasks:
                t = download_tasks[task_id]
                if t.status != DownloadStatus.COMPLETED:
                    t.status = DownloadStatus.COMPLETED
                    t.progress = 100
                    t.completed_at = datetime.now().isoformat()
                save_task_to_db(t)
    except Exception as e:
        error_msg = str(e)
        add_log(f"❌ 下载失败: {error_msg}")
        with task_lock:
            if task_id in download_tasks:
                task = download_tasks[task_id]
                task.status = DownloadStatus.FAILED
                task.error = error_msg
                save_task_to_db(task)


@app.get("/api/download/status/{task_id}")
async def get_download_status(task_id: str):
    """获取下载状态"""
    with task_lock:
        if task_id not in download_tasks:
            raise HTTPException(status_code=404, detail="任务不存在")
        task = download_tasks[task_id]
    
    return {
        "task_id": task.task_id,
        "status": task.status,
        "progress": task.progress,
        "speed": task.speed,
        "filename": task.filename,
        "error": task.error,
        "logs": task.logs,
    }


@app.post("/api/download/cancel/{task_id}")
async def cancel_download(task_id: str):
    """取消下载（标记）"""
    with task_lock:
        if task_id not in download_tasks:
            raise HTTPException(status_code=404, detail="任务不存在")
        task = download_tasks[task_id]
        task.status = DownloadStatus.CANCELLED
    
    return {"task_id": task_id, "status": "cancelled"}


@app.get("/api/downloads")
async def get_download_history(limit: int = 50, status: str = None):
    """获取下载历史（从数据库）"""
    history = get_history_from_db(limit, status)
    return {"tasks": history}


@app.delete("/api/download/{task_id}")
async def delete_download_history(task_id: str):
    """删除下载历史记录"""
    delete_task_from_db(task_id)
    return {"deleted": task_id}


@app.delete("/api/downloads/clear")
async def clear_download_history(status: str = None):
    """清空下载历史"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    if status:
        cursor.execute('DELETE FROM download_history WHERE status = ?', (status,))
    else:
        cursor.execute('DELETE FROM download_history')
    deleted_count = cursor.rowcount
    conn.commit()
    conn.close()
    return {"deleted_count": deleted_count}


@app.get("/api/downloads/stats")
async def get_download_stats():
    """获取下载统计"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute('SELECT COUNT(*) FROM download_history')
    total = cursor.fetchone()[0]
    
    cursor.execute('SELECT COUNT(*) FROM download_history WHERE status = "completed"')
    completed = cursor.fetchone()[0]
    
    cursor.execute('SELECT COUNT(*) FROM download_history WHERE status = "failed"')
    failed = cursor.fetchone()[0]
    
    cursor.execute('SELECT COUNT(*) FROM download_history WHERE status = "downloading"')
    downloading = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "total": total,
        "completed": completed,
        "failed": failed,
        "downloading": downloading,
    }


@app.get("/api/config")
async def get_config():
    """获取默认配置"""
    saved_path = get_config_value('output_path')
    return {
        "default_output_path": saved_path or os.path.expanduser("~/Downloads"),
        "output_path": saved_path or os.path.expanduser("~/Downloads"),
        "max_concurrent_downloads": 3,
    }


@app.post("/api/config")
async def save_config(body: dict = Body(...)):
    """保存配置"""
    if 'output_path' in body:
        set_config_value('output_path', body['output_path'])
    return {"saved": True}


@app.get("/api/browse")
async def browse_folder(current: str = ""):
    """浏览文件夹，返回子目录列表"""
    target = current or os.path.expanduser("~")
    if not os.path.isdir(target):
        target = os.path.expanduser("~")

    try:
        entries = []
        for name in sorted(os.listdir(target)):
            full = os.path.join(target, name)
            if os.path.isdir(full) and not name.startswith('.'):
                entries.append({"name": name, "path": full})

        return {
            "current_path": target,
            "entries": entries,
            "parent": os.path.dirname(target) if target != os.path.expanduser("~") else None,
        }
    except PermissionError:
        raise HTTPException(status_code=403, detail="无权限访问该目录")


@app.post("/api/pick-folder")
async def pick_folder():
    """通过原生对话框选择文件夹（macOS/Windows/Linux）"""
    import subprocess
    try:
        if os.uname().sysname == "Darwin":
            # macOS: 使用 osascript 弹出文件夹选择
            script = '''
            tell application "System Events"
                activate
                set folderPath to choose folder with prompt "选择下载保存路径"
                return POSIX path of folderPath
            end tell
            '''
            result = subprocess.run(
                ["osascript", "-e", script],
                capture_output=True, text=True, timeout=30
            )
            if result.returncode == 0:
                path = result.stdout.strip().rstrip('/')
                return {"path": path}
            return {"path": None}
        elif os.name == "nt":
            # Windows: PowerShell
            script = (
                'Add-Type -AssemblyName System.Windows.Forms; '
                '$dialog = New-Object System.Windows.Forms.FolderBrowserDialog; '
                '$dialog.Description = "选择下载保存路径"; '
                '$dialog.ShowNewFolderButton = $true; '
                '$result = $dialog.ShowDialog(); '
                'if ($result -eq "OK") { $dialog.SelectedPath } else { "" }'
            )
            result = subprocess.run(
                ["powershell", "-Command", script],
                capture_output=True, text=True, timeout=30
            )
            path = result.stdout.strip()
            if path:
                return {"path": path}
            return {"path": None}
        else:
            # Linux: zenity
            result = subprocess.run(
                ["zenity", "--file-selection", "--directory", "--title=选择下载保存路径"],
                capture_output=True, text=True, timeout=30
            )
            path = result.stdout.strip()
            if path:
                return {"path": path}
            return {"path": None}
    except Exception:
        return {"path": None}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
