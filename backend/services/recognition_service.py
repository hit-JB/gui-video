"""
视频识别服务
"""
import os
import uuid
import tempfile
import asyncio
from datetime import datetime
from typing import Dict, Optional
from models import RecognitionTask, RecognitionResult
from adapters.dashscope import DashScopeAdapter
from repositories.task_repo import TaskRepository
from config import DASHSCOPE_API_KEY, PROXY, OSS_REGION, OSS_BUCKET, ENABLE_OSS_UPLOAD


class RecognitionService:
    """视频识别服务"""
    
    def __init__(self, repo: TaskRepository):
        self.repo = repo
        self.tasks: Dict[str, RecognitionTask] = {}
        self._dashscope = DashScopeAdapter(
            api_key=DASHSCOPE_API_KEY,
            proxy=PROXY if ENABLE_OSS_UPLOAD else None
        )
    
    def create_task(
        self,
        video_url: str,
        video_title: str = "",
        platform: str = "",
        target_platform: str = "douyin",
        num_frames: int = 8,
        interval_seconds: float = 0,
        output_path: str = ""
    ) -> RecognitionTask:
        """创建识别任务"""
        task_id = str(uuid.uuid4())[:8]
        task = RecognitionTask(
            task_id=task_id,
            video_url=video_url,
            video_title=video_title,
            platform=platform,
            status="pending",
            progress=0,
            message="任务已创建",
            target_platform=target_platform,
            created_at=datetime.now().isoformat(),
            output_path=output_path,
        )
        self.tasks[task_id] = task
        self.repo.save_recognition_task(task)
        return task
    
    def get_task(self, task_id: str) -> Optional[RecognitionTask]:
        """获取任务"""
        return self.tasks.get(task_id) or self.repo.get_recognition_task(task_id)
    
    async def process_recognition(
        self,
        task_id: str,
        interval_seconds: float = 0,
        num_frames: int = 8
    ):
        """处理识别"""
        task = self.get_task(task_id)
        if not task:
            return
        
        def update(status: str, progress: float, message: str):
            task.status = status
            task.progress = progress
            task.message = message
            self.repo.save_recognition_task(task)
        
        try:
            update("preparing", 10, "准备处理...")
            
            # 获取视频路径
            video_url = task.video_url
            video_path = None
            
            if video_url.startswith('/') or video_url.startswith('~'):
                expanded_path = os.path.expanduser(video_url)
                
                if os.path.isdir(expanded_path):
                    from pathlib import Path
                    video_files = []
                    for ext in ['.mp4', '.mkv', '.webm', '.mov', '.avi']:
                        video_files.extend(Path(expanded_path).glob(f'*{ext}'))
                        video_files.extend(Path(expanded_path).glob(f'*{ext.upper()}'))
                    
                    if video_files:
                        latest_video = max(video_files, key=lambda p: p.stat().st_mtime)
                        video_path = str(latest_video)
                    else:
                        raise FileNotFoundError(f"目录中未找到视频文件")
                else:
                    video_path = expanded_path
            
            if not video_path or not os.path.exists(video_path):
                # 尝试从目录中查找匹配的视频文件
                video_dir = task.output_path if task.output_path else os.path.dirname(video_path) if video_path else '/Users/boi/Desktop/video'
                if os.path.isdir(video_dir):
                    from pathlib import Path
                    video_files = []
                    for ext in ['.mp4', '.mkv', '.webm', '.mov', '.avi']:
                        video_files.extend(Path(video_dir).glob(f'*{ext}'))
                        video_files.extend(Path(video_dir).glob(f'*{ext.upper()}'))
                    
                    if video_files:
                        # 按修改时间排序，返回最新的
                        latest_video = max(video_files, key=lambda p: p.stat().st_mtime)
                        video_path = str(latest_video)
                    else:
                        raise FileNotFoundError(f"视频文件不存在: {video_path}")
                else:
                    raise FileNotFoundError(f"视频文件不存在: {video_path}")
            
            update("extracting", 30, "提取帧中...")
            
            # 提取帧
            temp_dir = tempfile.mkdtemp(prefix="recognition_")
            success, frame_paths, frame_timestamps, error = self._extract_frames(
                video_path, temp_dir, num_frames, interval_seconds
            )
            
            if not success:
                raise Exception(f"帧提取失败: {error}")
            
            update("analyzing", 60, "AI分析中...")
            
            # 分批分析帧（DashScope 最多4帧/请求）
            all_results = []
            batch_size = 4
            for batch_start in range(0, len(frame_paths), batch_size):
                batch = frame_paths[batch_start:batch_start + batch_size]
                # 获取对应的时间戳
                batch_timestamps = frame_timestamps[batch_start:batch_start + batch_size]
                batch_result = await asyncio.to_thread(
                    self._dashscope.analyze_frames, batch, frame_timestamps=batch_timestamps
                )
                if batch_result.summary:
                    all_results.append(batch_result)
            
            # 合并结果
            if all_results:
                result = all_results[0]
                for r in all_results[1:]:
                    if r.summary:
                        result.summary += "\n" + r.summary
                    result.tags.extend(r.tags)
                    result.categories.extend(r.categories)
                    result.scenes.extend(r.scenes)
                    result.entities.extend(r.entities)
                    result.frames_analyzed += r.frames_analyzed
                # 去重
                result.tags = list(dict.fromkeys(result.tags))
                result.categories = list(dict.fromkeys(result.categories))
            else:
                result = RecognitionResult(error="AI 分析无结果")
            
            update("saving", 90, "保存结果...")
            
            # 生成解说词
            commentary = self._dashscope.generate_commentary(result, task.target_platform)
            
            task.result = result
            task.commentary = commentary
            task.frame_count = result.frames_analyzed
            task.status = "completed"
            task.progress = 100
            task.message = "识别完成"
            task.completed_at = datetime.now().isoformat()
            
            self.repo.save_recognition_task(task)
            
        except Exception as e:
            task.status = "failed"
            task.error = str(e)
            task.message = f"识别失败: {str(e)[:50]}"
            self.repo.save_recognition_task(task)
    
    def _extract_frames(
        self,
        video_path: str,
        output_dir: str,
        num_frames: int,
        interval_seconds: float
    ) -> tuple:
        """提取视频帧"""
        import subprocess
        
        try:
            os.makedirs(output_dir, exist_ok=True)
            
            result = subprocess.run(
                ['ffprobe', '-v', 'error', '-show_entries', 
                 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', video_path],
                capture_output=True, text=True, timeout=30
            )
            
            if result.returncode != 0:
                return False, [], "获取视频信息失败"
            
            duration = float(result.stdout.strip())
            
            timestamps = []
            if interval_seconds > 0:
                t = interval_seconds
                while t < duration:
                    timestamps.append(min(t, duration - 0.1))
                    t += interval_seconds
            else:
                for i in range(num_frames):
                    t = duration * i / num_frames + duration / (num_frames * 2)
                    timestamps.append(min(t, duration - 0.1))
            
            frame_paths = []
            for i, timestamp in enumerate(timestamps):
                output_path = os.path.join(output_dir, f"frame_{i:03d}.jpg")
                r = subprocess.run(
                    ['ffmpeg', '-y', '-ss', str(timestamp), '-i', video_path,
                     '-vframes', '1', '-q:v', '2', '-s', '1344x768', output_path],
                    capture_output=True, timeout=30  # 增加超时到30秒
                )
                if r.returncode == 0 and os.path.exists(output_path):
                    frame_paths.append(output_path)
            
            if not frame_paths:
                return False, [], [], "未能提取到任何帧"
            
            return True, frame_paths, timestamps, ""
            
        except Exception as e:
            return False, [], str(e)
    
    def list_tasks(self, limit: int = 50) -> list:
        """列出任务"""
        return self.repo.list_recognition_tasks(limit)
    
    def delete_task(self, task_id: str) -> bool:
        """删除任务"""
        return self.repo.delete_recognition_task(task_id)
    
    def clear_tasks(self) -> int:
        """清空任务"""
        return self.repo.clear_recognition_tasks()
