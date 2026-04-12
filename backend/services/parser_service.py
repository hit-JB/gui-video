"""
视频解析服务
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from adapters.ytdlp import YtDlpAdapter
from models import Platform
from config import YT_DLP_BIN, FFMPEG_BIN, PROXY, COOKIES_BROWSER, CLEAN_ENV


class ParserService:
    """视频解析服务"""
    
    def __init__(self):
        self.adapter = YtDlpAdapter(
            ytdlp_bin=YT_DLP_BIN,
            ffmpeg_bin=FFMPEG_BIN,
            proxy=PROXY,
            cookies_browser=COOKIES_BROWSER
        )
    
    def parse_video(self, url: str) -> dict:
        """解析视频信息"""
        video = self.adapter.parse(url, CLEAN_ENV)
        resolutions = self.adapter.get_resolutions(url, CLEAN_ENV, video.info.platform)
        video.resolutions = resolutions
        
        return {
            "video": {
                "id": video.info.id,
                "title": video.info.title,
                "platform": video.info.platform,
                "url": video.info.url,
                "thumbnail": video.info.thumbnail,
                "duration": video.info.duration,
                "description": video.info.description,
                "author": video.info.author,
            },
            "resolutions": [
                {
                    "format_id": r.format_id,
                    "resolution": r.resolution,
                    "ext": r.ext,
                    "filesize": r.filesize,
                    "note": r.note
                }
                for r in resolutions
            ]
        }
    
    def get_platform(self, url: str) -> Platform:
        """获取视频平台"""
        return self.adapter._detect_platform(url)
