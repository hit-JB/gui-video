"""
配置模块 - 从环境变量加载所有配置
"""
import os

# ============= 代理配置 =============
PROXY = os.getenv("HTTP_PROXY", "http://127.0.0.1:7890")
os.environ["HTTP_PROXY"] = PROXY
os.environ["HTTPS_PROXY"] = PROXY
os.environ["ALL_PROXY"] = PROXY
os.environ["NO_PROXY"] = "127.0.0.1,localhost,::1"

# yt-dlp 使用的干净环境（不继承代理环境变量）
CLEAN_ENV = {k: v for k, v in os.environ.items()
              if k not in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", 
                          "http_proxy", "https_proxy", "all_proxy")}

# ============= 路径配置 =============
YT_DLP_BIN = "/Users/boi/anaconda3/envs/video-dl/bin/yt-dlp"
FFMPEG_BIN = "/opt/homebrew/bin/ffmpeg"
COOKIES_BROWSER = "chrome"

# ============= 阿里云 OSS 配置 =============
OSS_REGION = os.getenv("OSS_REGION", "cn-beijing")
OSS_BUCKET = os.getenv("OSS_BUCKET", "boi-file")
ENABLE_OSS_UPLOAD = os.getenv("ENABLE_OSS_UPLOAD", "false").lower() == "true"

# ============= 阿里云 DashScope 配置 =============
DASHSCOPE_API_KEY = os.getenv("DASHSCOPE_API_KEY", "")

# ============= 数据库配置 =============
DATABASE_PATH = os.path.join(os.path.dirname(__file__), "downloads.db")

# ============= API 配置 =============
API_HOST = "0.0.0.0"
API_PORT = 8001
