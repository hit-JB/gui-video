"""
yt-dlp 适配器 - 封装 yt-dlp 命令行工具
"""
import json
import subprocess
from typing import List, Optional
from models import Platform, Resolution, Video, VideoInfo


class YtDlpAdapter:
    """yt-dlp 适配器"""
    
    def __init__(self, ytdlp_bin: str, ffmpeg_bin: str, proxy: str, cookies_browser: str):
        self.ytdlp_bin = ytdlp_bin
        self.ffmpeg_bin = ffmpeg_bin
        self.proxy = proxy
        self.cookies_browser = cookies_browser
    
    def parse(self, url: str, clean_env: dict) -> Video:
        """
        解析视频信息
        
        Args:
            url: 视频URL
            clean_env: 干净的环境变量
            
        Returns:
            Video: 视频对象
        """
        platform = self._detect_platform(url)
        
        cmd = [
            self.ytdlp_bin,
            '--no-warnings',
            '--dump-json',
            '--skip-download',
            '--cookies-from-browser', self.cookies_browser,
            '--proxy', self.proxy,
            '--no-check-certificate',
            url,
        ]
        
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=60,
            env=clean_env
        )
        
        if result.returncode != 0:
            raise Exception(f"解析失败: {result.stderr[:300]}")
        
        info = json.loads(result.stdout.strip())
        
        return self._parse_video_info(info, url, platform)
    
    def get_resolutions(self, url: str, clean_env: dict, platform: Platform) -> List[Resolution]:
        """获取可用分辨率列表"""
        resolutions = []
        
        cmd = [
            self.ytdlp_bin,
            '--no-warnings',
            '--dump-json',
            '--skip-download',
            '--cookies-from-browser', self.cookies_browser,
            '--proxy', self.proxy,
            '--no-check-certificate',
            url,
        ]
        
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=60,
            env=clean_env
        )
        
        if result.returncode != 0:
            return resolutions
        
        info = json.loads(result.stdout.strip())
        
        if 'formats' in info:
            seen = set()
            for fmt in info.get('formats', []):
                h = fmt.get('height')
                vc = fmt.get('vcodec', 'none')
                if vc != 'none' and h and h not in seen:
                    seen.add(h)
                    resolutions.append(Resolution(
                        format_id=fmt.get('format_id', ''),
                        resolution=f"{h}p",
                        ext=fmt.get('ext', 'mp4'),
                        filesize=fmt.get('filesize') or fmt.get('filesize_approx'),
                    ))
        
        resolutions.sort(key=lambda x: int(x.resolution.replace('p','')) if x.resolution.replace('p','').isdigit() else 0, reverse=True)
        resolutions.append(Resolution(
            format_id='bestaudio',
            resolution='音频',
            ext='mp3',
            note='仅音频'
        ))
        
        return resolutions
    
    def download(
        self,
        url: str,
        output_path: str,
        format_spec: Optional[str],
        clean_env: dict,
        on_progress: callable = None
    ) -> tuple[bool, str]:
        """
        下载视频
        
        Returns:
            (success, error_message)
        """
        import os
        import glob
        
        cmd = [
            self.ytdlp_bin,
            '--no-warnings',
            '--cookies-from-browser', self.cookies_browser,
            '--proxy', self.proxy,
            '--no-check-certificate',
            '--output', os.path.join(output_path, '%(title)s.%(ext)s'),
            '--restrict-filenames',
            '--ffmpeg-location', self.ffmpeg_bin,
            '--merge-output-format', 'mp4',
            '--format-sort', 'vcodec:h264,acodec:aac,res,fps',
            '--concurrent-fragments', '4',
            '-R', '20',
            '--fragment-retries', '20',
            '--no-playlist',
            '--sleep-requests', '0.5',
            '--http-chunk-size', '1M',
            '--downloader', 'http',
        ]
        
        if format_spec:
            cmd += ['-f', format_spec]
        
        cmd.append(url)
        
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=7200,
            env=clean_env
        )
        
        if result.returncode == 0:
            # 查找下载的文件
            files = glob.glob(os.path.join(output_path, '*.mp4'))
            if files:
                return True, os.path.basename(files[0])
            return True, ""
        else:
            return False, result.stderr[:500]
    
    def _detect_platform(self, url: str) -> Platform:
        """检测平台"""
        url_lower = url.lower()
        if 'youtube.com' in url_lower or 'youtu.be' in url_lower:
            return Platform.YOUTUBE
        elif 'bilibili.com' in url_lower:
            return Platform.BILIBILI
        elif 'kuaishou.com' in url_lower:
            return Platform.KUAISHOU
        elif 'douyin.com' in url_lower:
            return Platform.DOUYIN
        return Platform.UNKNOWN
    
    def _parse_video_info(self, info: dict, url: str, platform: Platform) -> Video:
        """解析视频信息"""
        return Video(
            info=VideoInfo(
                id=info.get('id', ''),
                title=info.get('title', 'Unknown'),
                platform=platform.value,
                url=url,
                thumbnail=info.get('thumbnail', ''),
                duration=info.get('duration', 0),
                description=info.get('description', ''),
                author=info.get('uploader', ''),
                upload_date=info.get('upload_date', ''),
            )
        )
