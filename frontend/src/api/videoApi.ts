import axios from 'axios';
import type { Platform, VideoDetail, SearchResult, DownloadTask, VideoComment } from '../types';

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
    const res = await api.get('/browse', { params: { path: current } });
    return res.data;
  },

  // 获取下载历史（分页 + 状态筛选）
  getHistory: async (params: { page?: number; page_size?: number; status?: string } = {}): Promise<{
    tasks: DownloadTask[];
    pagination: { page: number; page_size: number; total: number; total_pages: number };
    counts: Record<string, number>;
  }> => {
    const { page = 1, page_size = 20, status } = params;
    const query = new URLSearchParams({ page: String(page), page_size: String(page_size) });
    if (status && status !== 'all') query.set('status', status);
    const res = await api.get(`/downloads?${query}`);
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

  // ===== 评论相关 =====

  // 抓取并保存评论（点赞最高 20 条）
  fetchComments: async (url: string): Promise<{
    video_url: string;
    video_title: string;
    total_fetched: number;
    saved: number;
    message: string;
  }> => {
    const res = await api.post('/comments/fetch', { url });
    return res.data;
  },

  // 获取已保存的评论
  getComments: async (url: string): Promise<{
    video_url: string;
    count: number;
    comments: VideoComment[];
  }> => {
    const res = await api.get('/comments', { params: { url } });
    return res.data;
  },

  // 获取所有已保存评论的视频列表
  getAllCommentVideos: async (): Promise<{
    videos: { video_url: string; video_title: string; platform: string; comment_count: number; last_fetched: string }[];
    total: number;
  }> => {
    const res = await api.get('/comments/all');
    return res.data;
  },

  // 删除某视频的评论
  deleteComments: async (url: string): Promise<void> => {
    await api.delete('/comments', { params: { url } });
  },
};

export default api;
