import axios from 'axios';
import type { Platform, VideoDetail, SearchResult, DownloadTask } from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 60000,
});

export const videoApi = {
  // 获取支持的平台
  getPlatforms: async (): Promise<Platform[]> => {
    const res = await api.get('/platforms');
    return res.data.platforms;
  },

  // 搜索视频
  search: async (keyword: string, platforms: string[]): Promise<SearchResult[]> => {
    const res = await api.post('/search', { keyword, platforms });
    return res.data.results;
  },

  // 解析 URL
  parseUrl: async (url: string): Promise<VideoDetail> => {
    const res = await api.post('/parse', url);
    return res.data;
  },

  // 开始下载
  startDownload: async (
    url: string,
    resolution: string,
    outputPath: string
  ): Promise<{ task_id: string }> => {
    const res = await api.post('/download', {
      url,
      resolution,
      output_path: outputPath,
    });
    return res.data;
  },

  // 获取下载状态
  getDownloadStatus: async (taskId: string): Promise<DownloadTask> => {
    const res = await api.get(`/download/status/${taskId}`);
    return res.data;
  },

  // 取消下载
  cancelDownload: async (taskId: string): Promise<void> => {
    await api.post(`/download/cancel/${taskId}`);
  },

  // 获取下载历史
  getDownloadHistory: async (): Promise<{ tasks: DownloadTask[] }> => {
    const res = await api.get('/downloads');
    return res.data;
  },

  // 获取配置
  getConfig: async () => {
    const res = await api.get('/config');
    return res.data;
  },

  // 保存配置
  saveConfig: async (config: { output_path?: string }): Promise<void> => {
    await api.post('/config', config);
  },

  // 原生文件夹选择对话框
  pickFolder: async (): Promise<{ path: string | null }> => {
    const res = await api.post('/pick-folder');
    return res.data;
  },

  // 浏览文件夹
  browseFolder: async (current: string) => {
    const res = await api.get('/browse', { params: { current } });
    return res.data;
  },

  // 获取下载历史（从数据库）
  getHistory: async (limit: number = 50, status?: string): Promise<{ tasks: DownloadTask[] }> => {
    const res = await api.get('/downloads', { params: { limit, status } });
    return res.data;
  },

  // 删除单条历史记录
  deleteHistory: async (taskId: string): Promise<void> => {
    await api.delete(`/download/${taskId}`);
  },

  // 清空历史记录
  clearHistory: async (status?: string): Promise<{ deleted_count: number }> => {
    const res = await api.delete('/downloads/clear', { params: { status } });
    return res.data;
  },

  // 获取统计信息
  getStats: async (): Promise<{ total: number; completed: number; failed: number; downloading: number }> => {
    const res = await api.get('/downloads/stats');
    return res.data;
  },
};

export default api;
