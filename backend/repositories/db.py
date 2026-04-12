"""
数据库仓储 - SQLite 操作封装
"""
import sqlite3
import json
from typing import List, Optional
from datetime import datetime


class Database:
    """数据库连接管理器"""
    
    def __init__(self, db_path: str):
        self.db_path = db_path
    
    def get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn
    
    def init_tables(self):
        """初始化数据库表"""
        conn = self.get_connection()
        cursor = conn.cursor()
        
        # 下载任务表
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS download_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id TEXT UNIQUE NOT NULL,
                url TEXT NOT NULL,
                resolution TEXT,
                output_path TEXT,
                status TEXT NOT NULL,
                progress REAL DEFAULT 0,
                speed TEXT,
                eta TEXT,
                filename TEXT,
                error TEXT,
                logs TEXT,
                created_at TEXT NOT NULL,
                completed_at TEXT,
                video_title TEXT,
                video_thumbnail TEXT,
                video_duration INTEGER,
                platform TEXT
            )
        ''')
        
        # 识别任务表
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS video_recognition (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id TEXT UNIQUE NOT NULL,
                video_url TEXT NOT NULL,
                video_title TEXT,
                platform TEXT,
                status TEXT NOT NULL,
                result_json TEXT,
                target_platform TEXT DEFAULT 'douyin',
                commentary TEXT,
                oss_url TEXT,
                cover_url TEXT,
                frame_count INTEGER DEFAULT 0,
                error TEXT,
                created_at TEXT NOT NULL,
                completed_at TEXT
            )
        ''')
        
        conn.commit()
        conn.close()
