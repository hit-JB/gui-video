"""
下载服务
"""
import os
import uuid
import re
from datetime import datetime
from typing import Dict, Callable, Optional
from models import DownloadTask, DownloadStatus, Platform
from adapters.ytdlp import YtDlpAdapter
from repositories.task_repo import TaskRepository
from config import YT_DLP_BIN, FFMPEG_BIN, PROXY, COOKIES_BROWSER, CLEAN_ENV


class DownloadService:
    """下载服务"""
    
    def __init__(self, repo: TaskRepository):
        self.repo = repo
        self.tasks: Dict[str, DownloadTask] = {}
        self._adapter = None
    
    @property
    def adapter(self) -> YtDlpAdapter:
        if self._adapter is None:
            self._adapter = YtDlpAdapter(
                ytdlp_bin=YT_DLP_BIN,
                ffmpeg_bin=FFMPEG_BIN,
                proxy=PROXY,
                cookies_browser=COOKIES_BROWSER
            )
        return self._adapter
    
    def sanitize_filename(self, title: str) -> str:
        """清理文件名"""
        cleaned = re.sub(r'[\\/:*?"<>|]', '', title)
        cleaned = re.sub(r'[\x00-\x1f\x7f]', '', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned)
        cleaned = cleaned.strip(' .')
        if len(cleaned) > 100:
            cleaned = cleaned[:100]
        return cleaned or "video"
    
    def create_task(
        self,
        url: str,
        resolution: str,
        output_path: str
    ) -> DownloadTask:
        """创建下载任务"""
        task_id = str(uuid.uuid4())[:8]
        task = DownloadTask(
            task_id=task_id,
            url=url,
            resolution=resolution,
            output_path=output_path,
            status=DownloadStatus.PENDING,
            created_at=datetime.now().isoformat(),
            logs=[f"[{datetime.now().strftime('%H:%M:%S')}] 任务创建..."],
        )
        self.tasks[task_id] = task
        self.repo.save_download_task(task)
        return task
    
    def get_task(self, task_id: str) -> Optional[DownloadTask]:
        """获取任务"""
        return self.tasks.get(task_id) or self.repo.get_download_task(task_id)
    
    def start_download(
        self,
        task_id: str,
        on_progress: Callable = None
    ):
        """开始下载"""
        import subprocess
        
        task = self.get_task(task_id)
        if not task:
            return
        
        task.status = DownloadStatus.DOWNLOADING
        self._add_log(task, "开始下载...")
        
        platform = self.adapter._detect_platform(task.url)
        task.platform = platform.value
        
        # 先解析获取标题
        try:
            parse_result = self.adapter.parse(task.url, CLEAN_ENV)
            task.video_title = parse_result.info.title
            task.filename = self.sanitize_filename(parse_result.info.title) + '.mp4'
            self._add_log(task, f"视频标题: {parse_result.info.title}")
        except Exception as e:
            self._add_log(task, f"获取标题失败: {str(e)[:50]}")
        
        # 确定格式
        if task.resolution == '音频':
            format_spec = 'bestaudio/best'
        elif platform == Platform.BILIBILI:
            format_spec = 'bestvideo[vcodec^=avc1]+bestaudio/bestvideo+bestaudio/best'
        else:
            format_spec = None
        
        # 执行下载
        success, result = self.adapter.download(
            url=task.url,
            output_path=task.output_path,
            format_spec=format_spec,
            clean_env=CLEAN_ENV
        )
        
        if success:
            task.status = DownloadStatus.COMPLETED
            task.progress = 100
            task.completed_at = datetime.now().isoformat()
            # 尝试从输出目录获取实际文件名
            if result:  # yt-dlp 返回的文件名
                task.filename = result
            elif not task.filename:
                # 从目录中查找最新的 mp4 文件
                import glob
                mp4_files = glob.glob(os.path.join(task.output_path, '*.mp4'))
                if mp4_files:
                    latest = max(mp4_files, key=os.path.getmtime)
                    task.filename = os.path.basename(latest)
            self._add_log(task, "✅ 下载成功!")
        else:
            task.status = DownloadStatus.FAILED
            task.error = result[:300]
            self._add_log(task, f"❌ 下载失败: {result[:100]}")
        
        self.repo.save_download_task(task)
    
    def cancel_task(self, task_id: str) -> bool:
        """取消任务"""
        task = self.get_task(task_id)
        if task and task.status in [DownloadStatus.PENDING, DownloadStatus.DOWNLOADING]:
            task.status = DownloadStatus.CANCELLED
            self.repo.save_download_task(task)
            return True
        return False
    
    def list_tasks(self, limit: int = 50, status: str = None) -> list:
        """列出任务"""
        return self.repo.list_download_tasks(limit, status)
    
    def get_counts(self) -> dict:
        """获取各状态的任务数量"""
        return self.repo.get_download_counts()
    
    def _add_log(self, task: DownloadTask, msg: str):
        task.logs.append(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")
        if len(task.logs) > 100:
            task.logs = task.logs[-100:]
