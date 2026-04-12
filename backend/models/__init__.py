"""
数据模型 - 统一的数据结构和类型定义
"""
from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional, Dict, Any


# ============= 枚举 =============

class Platform(Enum):
    YOUTUBE = "youtube"
    BILIBILI = "bilibili"
    KUAISHOU = "kuaishou"
    DOUYIN = "douyin"
    UNKNOWN = "unknown"


class DownloadStatus(Enum):
    PENDING = "pending"
    DOWNLOADING = "downloading"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


# ============= 值对象 =============

@dataclass
class Resolution:
    """分辨率选项"""
    format_id: str
    resolution: str  # e.g., "1080p", "720p"
    ext: str = "mp4"
    filesize: Optional[int] = None
    note: Optional[str] = None


@dataclass
class VideoInfo:
    """视频基本信息"""
    id: str
    title: str
    platform: str
    url: str
    thumbnail: str = ""
    duration: int = 0
    description: str = ""
    author: str = ""
    upload_date: str = ""


# ============= 实体 =============

@dataclass
class Video:
    """视频实体"""
    info: VideoInfo
    resolutions: List[Resolution] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.info.id,
            "title": self.info.title,
            "platform": self.info.platform,
            "url": self.info.url,
            "thumbnail": self.info.thumbnail,
            "duration": self.info.duration,
            "description": self.info.description,
            "author": self.info.author,
            "resolutions": [
                {"format_id": r.format_id, "resolution": r.resolution, "ext": r.ext, "filesize": r.filesize}
                for r in self.resolutions
            ]
        }


@dataclass
class DownloadTask:
    """下载任务实体"""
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
    created_at: str = ""
    completed_at: Optional[str] = None
    logs: List[str] = field(default_factory=list)
    video_title: Optional[str] = None
    video_thumbnail: Optional[str] = None
    video_duration: Optional[int] = None
    platform: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "task_id": self.task_id,
            "url": self.url,
            "resolution": self.resolution,
            "output_path": self.output_path,
            "status": self.status.value if isinstance(self.status, DownloadStatus) else self.status,
            "progress": self.progress,
            "speed": self.speed,
            "eta": self.eta,
            "filename": self.filename,
            "error": self.error,
            "created_at": self.created_at,
            "completed_at": self.completed_at,
            "logs": self.logs[-20:] if self.logs else [],  # 只返回最后20条日志
            "video_title": self.video_title,
            "video_thumbnail": self.video_thumbnail,
            "video_duration": self.video_duration,
            "platform": self.platform,
        }


@dataclass
class RecognitionResult:
    """识别结果"""
    summary: str = ""
    tags: List[str] = field(default_factory=list)
    categories: List[str] = field(default_factory=list)
    scenes: List[Dict[str, str]] = field(default_factory=list)
    entities: List[Dict[str, str]] = field(default_factory=list)
    ocr_text: str = ""
    confidence: float = 0.0
    model: str = ""
    frames_analyzed: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "summary": self.summary,
            "tags": self.tags,
            "categories": self.categories,
            "scenes": self.scenes,
            "entities": self.entities,
            "ocr_text": self.ocr_text,
            "confidence": self.confidence,
            "model": self.model,
            "frames_analyzed": self.frames_analyzed,
        }


@dataclass
class RecognitionTask:
    """识别任务"""
    task_id: str
    video_url: str
    video_title: str = ""
    platform: str = ""
    output_path: str = ""
    status: str = "pending"
    progress: float = 0.0
    message: str = ""
    result: Optional[RecognitionResult] = None
    target_platform: str = "douyin"
    commentary: str = ""
    oss_url: str = ""
    cover_url: str = ""
    frame_count: int = 0
    error: Optional[str] = None
    created_at: str = ""
    completed_at: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "task_id": self.task_id,
            "video_url": self.video_url,
            "video_title": self.video_title,
            "platform": self.platform,
            "output_path": self.output_path,
            "status": self.status,
            "progress": self.progress,
            "message": self.message,
            "result": self.result.to_dict() if self.result else None,
            "target_platform": self.target_platform,
            "commentary": self.commentary,
            "oss_url": self.oss_url,
            "cover_url": self.cover_url,
            "frame_count": self.frame_count,
            "error": self.error,
            "created_at": self.created_at,
            "completed_at": self.completed_at,
        }
