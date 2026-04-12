"""
任务仓储 - 下载和识别任务的数据操作
"""
import sqlite3
import json
from typing import List, Optional, Dict, Any
from datetime import datetime
from models import DownloadTask, DownloadStatus, RecognitionTask, RecognitionResult


class TaskRepository:
    """任务仓储"""
    
    def __init__(self, db):
        self.db = db
    
    # ============= 下载任务 =============
    
    def save_download_task(self, task: DownloadTask):
        """保存下载任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        
        cursor.execute('''
            INSERT OR REPLACE INTO download_history 
            (task_id, url, resolution, output_path, status, progress, speed, eta,
             filename, error, logs, created_at, completed_at, 
             video_title, video_thumbnail, video_duration, platform)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            task.task_id, task.url, task.resolution, task.output_path,
            task.status.value if isinstance(task.status, DownloadStatus) else task.status,
            task.progress, task.speed, task.eta, task.filename, task.error,
            json.dumps(task.logs, ensure_ascii=False) if task.logs else "[]",
            task.created_at, task.completed_at,
            task.video_title, task.video_thumbnail, task.video_duration, task.platform
        ))
        
        conn.commit()
        conn.close()
    
    def get_download_task(self, task_id: str) -> Optional[DownloadTask]:
        """获取下载任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        cursor.execute(
            'SELECT * FROM download_history WHERE task_id = ?',
            (task_id,)
        )
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            return None
        
        return self._row_to_download_task(row)
    
    def list_download_tasks(self, limit: int = 50, status: str = None) -> List[DownloadTask]:
        """列出下载任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        
        if status:
            cursor.execute(
                'SELECT * FROM download_history WHERE status = ? ORDER BY created_at DESC LIMIT ?',
                (status, limit)
            )
        else:
            cursor.execute(
                'SELECT * FROM download_history ORDER BY created_at DESC LIMIT ?',
                (limit,)
            )
        
        rows = cursor.fetchall()
        conn.close()
        
        return [self._row_to_download_task(row) for row in rows]
    
    def get_download_counts(self) -> dict:
        """获取各状态的任务数量"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        counts = {}
        statuses = ['pending', 'downloading', 'completed', 'failed', 'cancelled']
        for s in statuses:
            cursor.execute("SELECT COUNT(*) FROM download_history WHERE status = ?", (s,))
            counts[s] = cursor.fetchone()[0]
        counts['all'] = sum(counts.values())
        conn.close()
        return counts
    
    def _row_to_download_task(self, row) -> DownloadTask:
        logs = []
        try:
            logs = json.loads(row['logs']) if row['logs'] else []
        except:
            logs = []
        
        return DownloadTask(
            task_id=row['task_id'],
            url=row['url'],
            resolution=row['resolution'] or 'best',
            output_path=row['output_path'] or '',
            status=DownloadStatus(row['status']) if row['status'] else DownloadStatus.PENDING,
            progress=row['progress'] or 0,
            speed=row['speed'],
            eta=row['eta'],
            filename=row['filename'],
            error=row['error'],
            logs=logs,
            created_at=row['created_at'] or '',
            completed_at=row['completed_at'],
            video_title=row['video_title'],
            video_thumbnail=row['video_thumbnail'],
            video_duration=row['video_duration'],
            platform=row['platform'] or '',
        )
    
    # ============= 识别任务 =============
    
    def save_recognition_task(self, task: RecognitionTask):
        """保存识别任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        
        result_json = json.dumps(task.result.to_dict(), ensure_ascii=False) if task.result else None
        
        cursor.execute('''
            INSERT OR REPLACE INTO video_recognition 
            (task_id, video_url, video_title, platform, status, result_json,
             target_platform, commentary, oss_url, cover_url, frame_count,
             error, created_at, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            task.task_id, task.video_url, task.video_title, task.platform,
            task.status, result_json, task.target_platform, task.commentary,
            task.oss_url, task.cover_url, task.frame_count,
            task.error, task.created_at, task.completed_at
        ))
        
        conn.commit()
        conn.close()
    
    def get_recognition_task(self, task_id: str) -> Optional[RecognitionTask]:
        """获取识别任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        cursor.execute(
            'SELECT * FROM video_recognition WHERE task_id = ?',
            (task_id,)
        )
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            return None
        
        return self._row_to_recognition_task(row)
    
    def list_recognition_tasks(self, limit: int = 50) -> List[RecognitionTask]:
        """列出识别任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        cursor.execute(
            'SELECT * FROM video_recognition ORDER BY created_at DESC LIMIT ?',
            (limit,)
        )
        rows = cursor.fetchall()
        conn.close()
        
        return [self._row_to_recognition_task(row) for row in rows]
    
    def delete_recognition_task(self, task_id: str) -> bool:
        """删除识别任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        cursor.execute('DELETE FROM video_recognition WHERE task_id = ?', (task_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        conn.close()
        return deleted
    
    def clear_recognition_tasks(self) -> int:
        """清空识别任务"""
        conn = self.db.get_connection()
        cursor = conn.cursor()
        cursor.execute('DELETE FROM video_recognition')
        deleted = cursor.rowcount
        conn.commit()
        conn.close()
        return deleted
    
    def _row_to_recognition_task(self, row) -> RecognitionTask:
        result = None
        if row['result_json']:
            try:
                data = json.loads(row['result_json'])
                result = RecognitionResult(
                    summary=data.get('summary', ''),
                    tags=data.get('tags', []),
                    categories=data.get('categories', []),
                    scenes=data.get('scenes', []),
                    entities=data.get('entities', []),
                    ocr_text=data.get('ocr_text', ''),
                    confidence=float(data.get('confidence', 0)),
                    model=data.get('model', ''),
                    frames_analyzed=data.get('frames_analyzed', 0),
                )
            except:
                pass
        
        return RecognitionTask(
            task_id=row['task_id'],
            video_url=row['video_url'],
            video_title=row['video_title'],
            platform=row['platform'] or '',
            status=row['status'] or 'pending',
            result=result,
            target_platform=row['target_platform'] or 'douyin',
            commentary=row['commentary'] or '',
            oss_url=row['oss_url'] or '',
            cover_url=row['cover_url'] or '',
            frame_count=row['frame_count'] or 0,
            error=row['error'],
            created_at=row['created_at'] or '',
            completed_at=row['completed_at'],
        )
