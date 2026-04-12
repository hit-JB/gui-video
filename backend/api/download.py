"""
下载 API 路由
"""
import os
from fastapi import APIRouter, HTTPException, BackgroundTasks, Query, Body
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

# 导入服务和仓储
from services.download_service import DownloadService
from services.parser_service import ParserService
from repositories.db import Database
from repositories.task_repo import TaskRepository
from config import DATABASE_PATH

# 初始化
db = Database(DATABASE_PATH)
db.init_tables()
repo = TaskRepository(db)
parser_service = ParserService()
download_service = DownloadService(repo)

router = APIRouter(prefix="/api", tags=["下载"])

# ============= 请求模型 =============

class ParseRequest(BaseModel):
    url: str

class DownloadRequest(BaseModel):
    url: str
    resolution: str = "best"
    output_path: str = "/Users/boi/Downloads"
    filename_template: str = "%(title)s.%(ext)s"

# ============= API 端点 =============

@router.post("/parse")
async def parse_video(body: str = Body(...)):
    """解析视频信息"""
    try:
        result = parser_service.parse_video(body)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"解析失败: {str(e)}")

@router.get("/platforms")
async def get_platforms():
    """获取支持的平台"""
    return {
        "platforms": [
            {"id": "youtube", "name": "YouTube"},
            {"id": "bilibili", "name": "Bilibili"},
            {"id": "kuaishou", "name": "快手"},
            {"id": "douyin", "name": "抖音"},
        ]
    }

@router.post("/download")
async def start_download(request: DownloadRequest, background_tasks: BackgroundTasks):
    """开始下载"""
    os.makedirs(request.output_path, exist_ok=True)
    
    task = download_service.create_task(
        url=request.url,
        resolution=request.resolution,
        output_path=request.output_path
    )
    
    background_tasks.add_task(download_service.start_download, task.task_id)
    
    return {"task_id": task.task_id, "status": "started"}

@router.get("/download/status/{task_id}")
async def get_download_status(task_id: str):
    """获取下载状态"""
    task = download_service.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    return task.to_dict()

@router.get("/download/cancel/{task_id}")
async def cancel_download(task_id: str):
    """取消下载"""
    success = download_service.cancel_task(task_id)
    if not success:
        raise HTTPException(status_code=400, detail="无法取消任务")
    return {"success": True}

@router.get("/downloads")
async def get_downloads(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None
):
    """获取下载列表"""
    tasks = download_service.list_tasks(limit=page_size, status=status)
    counts = download_service.get_counts()
    return {
        "tasks": [t.to_dict() for t in tasks],
        "pagination": {"total": len(tasks), "page": page, "page_size": page_size},
        "counts": counts
    }


@router.get("/downloads/counts")
async def get_download_counts():
    """获取各状态的任务数量"""
    counts = download_service.get_counts()
    return counts


@router.get("/browse")
async def browse_folder(path: str = "/Users/boi"):
    """浏览文件夹"""
    import os
    from pathlib import Path
    
    try:
        path = os.path.expanduser(path)
        if not os.path.exists(path):
            return {"error": "路径不存在", "entries": []}
        
        if not os.path.isdir(path):
            return {"error": "不是有效的文件夹", "entries": []}
        
        entries = []
        try:
            items = list(Path(path).iterdir())
            for item in sorted(items, key=lambda x: (not x.is_dir(), x.name.lower())):
                if item.name.startswith('.'):
                    continue
                entries.append({
                    "name": item.name,
                    "path": str(item),
                    "is_dir": item.is_dir(),
                    "size": item.stat().st_size if item.is_file() else 0
                })
        except PermissionError:
            return {"error": "没有权限访问该文件夹", "entries": []}
        
        return {"entries": entries, "path": path}
        
    except Exception as e:
        return {"error": str(e), "entries": []}






# ============= 下载路径持久化 =============

SETTINGS_FILE = os.path.join(os.path.dirname(__file__), '..', 'settings.json')


@router.get("/settings/output-path")
async def get_output_path():
    """获取保存的下载路径"""
    import json
    try:
        if os.path.exists(SETTINGS_FILE):
            with open(SETTINGS_FILE, 'r') as f:
                data = json.load(f)
                return {"path": data.get("output_path", "/Users/boi/Downloads")}
    except:
        pass
    return {"path": "/Users/boi/Downloads"}


@router.post("/settings/output-path")
async def save_output_path(body: dict):
    """保存下载路径"""
    import json
    try:
        path = body.get("path")
        if not path:
            raise HTTPException(status_code=400, detail="缺少 path 参数")
        data = {}
        if os.path.exists(SETTINGS_FILE):
            with open(SETTINGS_FILE, 'r') as f:
                data = json.load(f)
        data["output_path"] = path
        with open(SETTINGS_FILE, 'w') as f:
            json.dump(data, f, ensure_ascii=False)
        return {"success": True, "path": path}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"保存失败: {str(e)}")


# ============= 文件浏览 =============
