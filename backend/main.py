"""
Video Downloader - FastAPI 应用入口
简化架构版本
"""
import os
import sys

# 添加当前目录到路径
sys.path.insert(0, os.path.dirname(__file__))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config import API_HOST, API_PORT

# 导入 API 路由
from api.download import router as download_router
from api.recognition import router as recognition_router

# 创建 FastAPI 应用
app = FastAPI(
    title="Video Downloader API",
    description="多平台视频下载与 AI 识别服务",
    version="2.0.0"
)

# CORS 配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册路由
app.include_router(download_router)
app.include_router(recognition_router)


@app.get("/")
async def root():
    return {"message": "Video Downloader API", "version": "2.0.0"}


@app.get("/health")
async def health():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=API_HOST, port=API_PORT)
