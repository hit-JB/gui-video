import axios from 'axios';
import type {
  RecognitionConfig,
  RecognitionTask,
  RecognitionResponse,
  UploadResponse,
  HistoryResponse,
} from '../types/recognition';

const api = axios.create({
  baseURL: '/api',
  timeout: 120000, // 视频识别需要更长的超时时间
});

// ============= 配置相关 =============

export const recognitionApi = {
  // 获取配置状态
  getConfigStatus: async (): Promise<RecognitionConfig> => {
    const res = await api.get('/recognition/config/status');
    return res.data;
  },

  // 获取 OSS 配置（脱敏）
  getConfig: async (): Promise<{ bucket_name: string; endpoint: string; region: string }> => {
    const res = await api.get('/recognition/config');
    return res.data;
  },

  // ============= 上传相关 =============

  // 上传视频到 OSS
  uploadToOSS: async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/recognition/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  // ============= 识别相关 =============

  // 开始识别（通过 URL）
  startRecognition: async (params: {
    video_url: string;
    video_title?: string;
    platform?: string;
    target_platform?: string;  // 目标平台风格：kuaishou/douyin/xiaohongshu
    num_frames?: number;
    interval_seconds?: number;
    force_reanalyze?: boolean;
  }): Promise<RecognitionResponse> => {
    const res = await api.post('/recognition/recognize', params);
    return res.data;
  },

  // 获取识别状态
  getStatus: async (taskId: string): Promise<RecognitionTask> => {
    const res = await api.get(`/recognition/status/${taskId}`);
    return res.data;
  },

  // 获取识别结果
  getResult: async (taskId: string): Promise<RecognitionTask> => {
    const res = await api.get(`/recognition/result/${taskId}`);
    return res.data;
  },

  // ============= 一键识别 =============

  // 识别本地视频
  recognizeLocal: async (
    file: File,
    params: {
      video_title?: string;
      platform?: string;
      num_frames?: number;
      interval_seconds?: number;
      target_platform?: string;
    } = {}
  ): Promise<RecognitionResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    if (params.video_title) formData.append('video_title', params.video_title);
    if (params.platform) formData.append('platform', params.platform);
    if (params.num_frames) formData.append('num_frames', String(params.num_frames));
    if (params.interval_seconds) formData.append('interval_seconds', String(params.interval_seconds));
    if (params.target_platform) formData.append('target_platform', params.target_platform);

    const res = await api.post('/recognition/recognize/local', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000, // 5 分钟超时
    });
    return res.data;
  },

  // ============= 批量识别 =============

  // 批量识别
  batchRecognize: async (
    videos: Array<{
      video_url: string;
      video_title?: string;
      platform?: string;
      num_frames?: number;
    }>
  ): Promise<{ message: string; task_ids: string[] }> => {
    const res = await api.post('/recognition/recognize/batch', videos);
    return res.data;
  },

  // ============= 历史记录 =============

  // 获取识别历史
  getHistory: async (limit: number = 20): Promise<HistoryResponse> => {
    const res = await api.get('/recognition/history', { params: { limit } });
    return res.data;
  },

  // 删除识别记录
  deleteHistory: async (taskId: string): Promise<void> => {
    await api.delete(`/recognition/history/${taskId}`);
  },

  // 清空识别历史
  clearHistory: async (): Promise<{ deleted: number }> => {
    const res = await api.delete('/recognition/history/clear');
    return res.data;
  },

  // ============= 平台风格相关 =============

  // 获取支持的平台列表
  getPlatforms: async (): Promise<{ platforms: Array<{ id: string; name: string; style: string }> }> => {
    const res = await api.get('/recognition/platforms');
    return res.data;
  },

  // 生成平台风格解说词
  generateCommentary: async (params: {
    task_id: string;
    platform: string;
    max_length?: number;
  }): Promise<{ commentary: string; platform: string }> => {
    const res = await api.post('/recognition/commentary', params);
    return res.data;
  },

  // 获取场景详情
  getScenes: async (taskId: string): Promise<{ scenes: Array<{ time: string; description: string }>; task_id: string }> => {
    const res = await api.get(`/recognition/scenes/${taskId}`);
    return res.data;
  },
};

export default api;
