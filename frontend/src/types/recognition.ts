// 视频内容识别相关类型

export interface RecognitionConfig {
  configured: boolean;
  message: string;
  has_oss: boolean;
  has_dashscope: boolean;
}

export interface RecognitionTask {
  task_id: string;
  video_url: string;
  video_title: string;
  platform: string;
  status: RecognitionStatus;
  progress: number;
  message: string;
  result?: RecognitionResult;
  target_platform?: string;  // 目标平台风格
  commentary?: string;       // 生成的解说词
  oss_url?: string;
  cover_url?: string;
  created_at?: string;
  completed_at?: string;
}

export type RecognitionStatus = 
  | 'pending'
  | 'preparing'
  | 'downloading'
  | 'extracting'
  | 'uploading'
  | 'analyzing'
  | 'saving'
  | 'completed'
  | 'failed';

export interface RecognitionResult {
  summary: string;
  tags: string[];
  categories: string[];
  scenes: SceneInfo[];
  entities: EntityInfo[];
  ocr_text: string;
  audio_text?: string;
  confidence: number;
  model: string;
  frames_analyzed: number;
  error?: string;
}

export interface SceneInfo {
  time: string;
  description: string;
}

export interface EntityInfo {
  type: string;
  name: string;
}

export interface RecognitionResponse {
  task_id: string;
  status: string;
  message: string;
}

export interface UploadResponse {
  task_id: string;
  oss_url: string;
  oss_key: string;
  filename: string;
  size: number;
}

export interface HistoryResponse {
  results: RecognitionTask[];
  total: number;
}

// Helper functions
export function getStatusColor(status: RecognitionStatus): string {
  const colors: Record<RecognitionStatus, string> = {
    pending: 'text-gray-400',
    preparing: 'text-blue-400',
    downloading: 'text-blue-400',
    extracting: 'text-yellow-400',
    uploading: 'text-yellow-400',
    analyzing: 'text-purple-400',
    saving: 'text-yellow-400',
    completed: 'text-green-400',
    failed: 'text-red-400',
  };
  return colors[status] || 'text-gray-400';
}

export function getStatusText(status: RecognitionStatus): string {
  const texts: Record<RecognitionStatus, string> = {
    pending: '等待中',
    preparing: '准备中',
    downloading: '下载中',
    extracting: '提取帧中',
    uploading: '上传中',
    analyzing: 'AI分析中',
    saving: '保存中',
    completed: '已完成',
    failed: '失败',
  };
  return texts[status] || status;
}

export function getProgressPercentage(status: RecognitionStatus, progress: number): number {
  if (status === 'completed') return 100;
  if (status === 'failed') return 100;
  return progress;
}

// 平台类型
export interface PlatformStyle {
  id: string;
  name: string;
  style: string;
}

// 解说词生成请求
export interface CommentaryRequest {
  task_id: string;
  platform: string;
  max_length?: number;
}

// 解说词响应
export interface CommentaryResponse {
  commentary: string;
  platform: string;
}

// 场景详情
export interface SceneDetail {
  time: string;
  description: string;
}
