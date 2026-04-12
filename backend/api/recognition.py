"""
识别 API 路由
"""
from fastapi import APIRouter, HTTPException, BackgroundTasks, Body, File, Form, UploadFile, Form
from pydantic import BaseModel
from typing import Optional, List
import asyncio
import sys
import os

# 添加当前目录到路径
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from services.recognition_service import RecognitionService
from services.commentary_service import CommentaryService
from repositories.db import Database
from repositories.task_repo import TaskRepository
from config import DATABASE_PATH

# 初始化
db = Database(DATABASE_PATH)
db.init_tables()
repo = TaskRepository(db)
recognition_service = RecognitionService(repo)
commentary_service = CommentaryService()

router = APIRouter(prefix="/api/recognition", tags=["识别"])

# ============= API 端点 =============

@router.get("/config/status")
async def get_config_status():
    """获取配置状态"""
    from config import DASHSCOPE_API_KEY, OSS_REGION, OSS_BUCKET
    configured = bool(DASHSCOPE_API_KEY)
    return {
        "configured": configured,
        "message": "配置完整" if configured else "缺少 DASHSCOPE_API_KEY",
        "has_oss": bool(OSS_REGION and OSS_BUCKET),
        "has_dashscope": bool(DASHSCOPE_API_KEY),
    }

@router.get("/platforms")
async def get_platforms():
    """获取支持的平台列表"""
    return {"platforms": commentary_service.get_platforms()}

@router.post("/recognize")
async def start_recognition(
    video_url: str = Body(...),
    video_title: str = Body(""),
    platform: str = Body(""),
    target_platform: str = Body("douyin"),
    num_frames: int = Body(8),
    interval_seconds: float = Body(0),
    output_path: str = Body(""),
    background_tasks: BackgroundTasks = None
):
    """开始识别"""
    task = recognition_service.create_task(
        video_url=video_url,
        video_title=video_title,
        platform=platform,
        target_platform=target_platform,
        num_frames=num_frames,
        interval_seconds=interval_seconds,
        output_path=output_path
    )
    
    background_tasks.add_task(
        _run_recognition,
        task.task_id,
        num_frames,
        interval_seconds
    )
    
    return {"task_id": task.task_id, "status": "started", "message": "识别任务已启动"}

async def _run_recognition(task_id: str, num_frames: int, interval_seconds: float):
    """运行识别"""
    await recognition_service.process_recognition(task_id, interval_seconds, num_frames)

@router.get("/status/{task_id}")
async def get_status(task_id: str):
    """获取识别状态"""
    task = recognition_service.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    return task.to_dict()

@router.get("/result/{task_id}")
async def get_result(task_id: str):
    """获取识别结果"""
    task = recognition_service.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="结果不存在")
    
    if task.status != "completed" and not task.result:
        raise HTTPException(status_code=202, detail={"status": task.status, "message": "识别进行中..."})
    
    return task.to_dict()

@router.get("/history")
async def get_history(limit: int = 20):
    """获取识别历史"""
    tasks = recognition_service.list_tasks(limit)
    return {"results": [t.to_dict() for t in tasks], "total": len(tasks)}

@router.delete("/history/{task_id}")
async def delete_history(task_id: str):
    """删除历史"""
    success = recognition_service.delete_task(task_id)
    if not success:
        raise HTTPException(status_code=404, detail="记录不存在")
    return {"deleted": task_id}

@router.delete("/history/clear")
async def clear_history():
    """清空历史"""
    deleted = recognition_service.clear_tasks()
    return {"deleted": deleted}


@router.get("/config")
async def get_recognition_config():
    """获取识别配置（脱敏）"""
    return {
        "bucket_name": os.environ.get("OSS_BUCKET", "boi-file"),
        "endpoint": os.environ.get("OSS_ENDPOINT", ""),
        "region": os.environ.get("OSS_REGION", "cn-beijing")
    }


@router.post("/recognize/local")
async def recognize_local(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    num_frames: int = Form(8),
    interval_seconds: float = Form(1),
    target_platform: str = Form("douyin")
):
    """上传本地视频并开始识别"""
    import os
    from pathlib import Path
    
    # 保存上传的文件
    upload_dir = Path("/tmp/video_uploads")
    upload_dir.mkdir(exist_ok=True)
    
    filename = file.filename or f"upload_{datetime.now().strftime('%Y%m%d_%H%M%S')}.mp4"
    filepath = upload_dir / filename
    
    with open(filepath, "wb") as f:
        content = await file.read()
        f.write(content)
    
    # 创建识别任务
    task = recognition_service.create_task(
        video_url=str(filepath),
        video_title=filename.replace('.mp4', '').replace('.mkv', ''),
        platform="local",
        target_platform=target_platform,
        num_frames=num_frames,
        interval_seconds=interval_seconds,
    )
    
    # 后台处理
    background_tasks.add_task(
        _run_recognition,
        task.task_id,
        num_frames,
        interval_seconds
    )
    
    return {"task_id": task.task_id, "status": "started", "message": "识别任务已启动"}


@router.post("/commentary")
async def generate_commentary(
    task_id: str = Body(...),
    platform: str = Body("douyin")
):
    """生成解说词"""
    task = recognition_service.get_task(task_id)
    if not task or not task.result:
        raise HTTPException(status_code=404, detail="识别结果不存在")
    
    commentary = commentary_service.generate(task.result, platform)
    return {"commentary": commentary, "platform": platform}

@router.get("/scenes/{task_id}")
async def get_scenes(task_id: str):
    """获取场景详情"""
    task = recognition_service.get_task(task_id)
    if not task or not task.result:
        raise HTTPException(status_code=404, detail="识别结果不存在")
    
    return {"scenes": task.result.scenes or [], "task_id": task_id}
