import { useState, useEffect, useCallback } from 'react';
import { Video, Download, BarChart3, Brain } from 'lucide-react';
import SearchPanel from './components/SearchPanel';
import VideoCard from './components/VideoCard';
import DownloadQueue from './components/DownloadQueue';
import RecognitionPanel from './components/RecognitionPanel';
import { videoApi } from './api/videoApi';
import type { Platform, SearchResult, DownloadTask, ResolutionOption, DownloadStats } from './types';

type TabType = 'search' | 'downloads' | 'recognition';

export default function App() {
  // State
  const [activeTab, setActiveTab] = useState<TabType>('search');
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['youtube', 'bilibili', 'kuaishou', 'douyin']);
  const [outputPath, setOutputPath] = useState('/Users/boi/Downloads');

  // 启动时从后端加载保存的下载路径
  useEffect(() => {
    fetch('http://localhost:8001/api/settings/output-path')
      .then(r => r.json())
      .then(data => { if (data.path) setOutputPath(data.path); })
      .catch(() => {});
  }, []);

  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [downloadTasks, setDownloadTasks] = useState<DownloadTask[]>([]);
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [videoDetails, setVideoDetails] = useState<Record<string, { resolutions: ResolutionOption[] }>>({});
  const [error, setError] = useState<string | null>(null);
  const [taskTimeouts, setTaskTimeouts] = useState<Record<string, number>>({}); // 记录任务超时时间
  const [stats, setStats] = useState<DownloadStats>({ total: 0, completed: 0, failed: 0, downloading: 0 });
  const [historyFilter, setHistoryFilter] = useState<string>('all'); // 状态筛选
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState<Record<string, number>>({});
  // 识别相关状态
  const [recognitionVideoPath, setRecognitionVideoPath] = useState<string>('');
  const [recognitionVideoTitle, setRecognitionVideoTitle] = useState<string>('');

  // 筛选变化时重置页码
  const handleFilterChange = (filter: string) => {
    setHistoryFilter(filter);
    setPage(1);
  };

  // 加载平台列表
  useEffect(() => {
    const loadPlatforms = async () => {
      try {
        const data = await videoApi.getPlatforms();
        setPlatforms(data);
      } catch (err) {
        console.error('加载平台失败:', err);
      }
    };
    loadPlatforms();
  }, []);

  // 加载下载历史
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const data = await videoApi.getHistory({ page, status: historyFilter === 'all' ? undefined : historyFilter, page_size: 20 });
        setDownloadTasks(data.tasks);
        setStats({
          total: data.counts?.all || 0,
          completed: data.counts?.completed || 0,
          failed: data.counts?.failed || 0,
          downloading: (data.counts?.downloading || 0) + (data.counts?.pending || 0),
        });
        setCounts(data.counts || {});
        setTotalPages(data.pagination.total_pages);
      } catch (err) {
        console.error('加载历史失败:', err);
      }
    };
    loadHistory();
  }, [historyFilter, page]);

  // 加载保存的配置（下载路径）
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const config = await videoApi.getConfig();
        if (config.output_path) {
          setOutputPath(config.output_path);
        }
      } catch (err) {
        console.error('加载配置失败:', err);
      }
    };
    loadConfig();
  }, []);

  // 保存下载路径
  const handleSetOutputPath = useCallback(async (path: string) => {
    setOutputPath(path);
    try {
      await videoApi.saveConfig({ output_path: path });
    } catch (err) {
      console.error('保存配置失败:', err);
    }
  }, []);

  // 轮询下载状态
  useEffect(() => {
    const pollStatus = async () => {
      const activeTasks = downloadTasks.filter(
        (t) => t.status === 'pending' || t.status === 'downloading'
      );
      if (activeTasks.length === 0) return;

      const now = Date.now();
      
      for (const task of activeTasks) {
        try {
          const status = await videoApi.getDownloadStatus(task.task_id);
          
          // 超时检测：pending 状态超过 60 秒视为失败
          const lastProgress = taskTimeouts[task.task_id] || now;
          const timeSinceLastUpdate = now - lastProgress;
          
          if (status.status === 'pending' && timeSinceLastUpdate > 60000) {
            // 超时，标记为失败
            setDownloadTasks((prev) =>
              prev.map((t) =>
                t.task_id === task.task_id
                  ? { 
                      ...t, 
                      status: 'failed' as const, 
                      error: '下载超时（60秒无响应），可能是网络问题或视频不可用',
                      logs: [...(t.logs || []), `[${new Date().toLocaleTimeString()}] ⚠️ 下载超时，请检查网络或视频链接`]
                    }
                  : t
              )
            );
            continue;
          }
          
          // 更新任务状态
          setDownloadTasks((prev) =>
            prev.map((t) =>
              t.task_id === task.task_id
                ? { ...t, ...status }
                : t
            )
          );
          
          // 如果有进度变化，重置超时计时
          if (status.progress > (task.progress || 0) || status.status === 'downloading') {
            setTaskTimeouts((prev) => ({ ...prev, [task.task_id]: now }));
          }
          
        } catch (err) {
          console.error('获取状态失败:', err);
        }
      }
    };

    const interval = setInterval(pollStatus, 1000); // 改为 1 秒轮询
    return () => clearInterval(interval);
  }, [downloadTasks, taskTimeouts]);

  // 处理搜索/解析
  const handleSearch = useCallback(async () => {
    if (!keyword.trim()) return;

    setIsSearching(true);
    setError(null);
    setSearchResults([]);

    try {
      // 检测是否是 URL
      const isUrl = keyword.startsWith('http://') || keyword.startsWith('https://');

      if (isUrl) {
        // 直接解析 URL
        const detail = await videoApi.parseUrl(keyword);
        // 转换为 SearchResult 格式
        const searchResult: SearchResult = {
          ...detail.video,
          description: detail.video.description || '',
          author: detail.video.author || '',
        };
        setSearchResults([searchResult]);
        setVideoDetails({
          [detail.video.id]: { resolutions: detail.resolutions },
        });
        setActiveTab('search');
      } else {
        // 关键词搜索
        const results = await videoApi.search(keyword, selectedPlatforms);
        setSearchResults(results);
        setActiveTab('search');
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || '搜索失败');
    } finally {
      setIsSearching(false);
    }
  }, [keyword, selectedPlatforms]);

  // 开始下载
  const handleDownload = useCallback(async (video: SearchResult, resolution: string) => {
    try {
      const { task_id } = await videoApi.startDownload(
        video.url,
        resolution,
        outputPath
      );

      const newTask: DownloadTask = {
        task_id,
        url: video.url,
        resolution,
        output_path: outputPath,
        status: 'pending',
        progress: 0,
        created_at: new Date().toISOString(),
      };

      setDownloadTasks((prev) => [newTask, ...prev]);
      setDownloadingIds((prev) => new Set([...prev, video.id]));
      setActiveTab('downloads');
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || '下载失败');
    }
  }, [outputPath]);

  // 重新下载（根据历史记录）
  const handleRedownload = useCallback(async (task: DownloadTask) => {
    try {
      const { task_id } = await videoApi.startDownload(
        task.url,
        task.resolution,
        task.output_path || outputPath
      );
      const newTask: DownloadTask = {
        task_id,
        url: task.url,
        resolution: task.resolution,
        output_path: task.output_path || outputPath,
        status: 'pending',
        progress: 0,
        created_at: new Date().toISOString(),
        logs: [`[${new Date().toLocaleTimeString()}] 重新下载任务创建...`],
      };
      setDownloadTasks((prev) => [newTask, ...prev]);
      setActiveTab('downloads');
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || '重新下载失败');
    }
  }, [outputPath]);

  // 取消下载
  const handleCancel = useCallback(async (taskId: string) => {
    try {
      await videoApi.cancelDownload(taskId);
      setDownloadTasks((prev) =>
        prev.map((t) =>
          t.task_id === taskId
            ? { ...t, status: 'cancelled' as const }
            : t
        )
      );
    } catch (err) {
      console.error('取消失败:', err);
    }
  }, []);

  // 删除历史记录
  const handleDeleteTask = useCallback(async (taskId: string) => {
    try {
      await videoApi.deleteHistory(taskId);
      setDownloadTasks((prev) => prev.filter((t) => t.task_id !== taskId));
      // 更新统计
      const statsData = await videoApi.getStats();
      setStats(statsData);
    } catch (err) {
      console.error('删除失败:', err);
    }
  }, []);

  // 清空历史记录
  const handleClearHistory = useCallback(async (status?: string) => {
    if (!confirm(status ? `确定清空所有${status}状态的记录？` : '确定清空所有历史记录？')) return;
    try {
      await videoApi.clearHistory(status);
      setDownloadTasks((prev) => status ? prev.filter((t) => t.status !== status) : []);
      const statsData = await videoApi.getStats();
      setStats(statsData);
    } catch (err) {
      console.error('清空失败:', err);
    }
  }, []);

  // 识别已下载的视频
  const handleRecognize = useCallback(async (task: DownloadTask) => {
    // 使用视频标题构建文件名
    let videoPath = '';
    if (task.video_title) {
      // 将标题转换为合法的文件名
      const safeName = task.video_title
        .replace(/[<>:"/\|?*]/g, '_')  // 替换非法字符
        .replace(/\s+/g, '_')           // 空格替换为下划线
        .substring(0, 100);             // 限制长度
      videoPath = `${task.output_path}/${safeName}.mp4`;
    } else if (task.filename) {
      videoPath = `${task.output_path}/${task.filename}`;
    } else {
      videoPath = task.output_path;
    }
    
    setRecognitionVideoPath(videoPath);
    setRecognitionVideoTitle(task.video_title || task.filename || '已下载视频');
    setActiveTab('recognition');
  }, []);

  return (
    <div className="min-h-screen bg-primary">
      {/* Header */}
      <header className="sticky top-0 z-50 glass">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center">
                <Download className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="font-outfit text-xl font-bold">Video Downloader</h1>
                <p className="text-xs text-text-secondary">多平台视频下载器</p>
              </div>
            </div>

            {/* 标签切换 */}
            <div className="flex items-center gap-3">
              {/* 统计信息 */}
              {stats.total > 0 && (
                <div className="hidden md:flex items-center gap-2 text-xs text-text-secondary">
                  <span className="flex items-center gap-1">
                    <BarChart3 className="w-3 h-3" />
                    {stats.total} 总计
                  </span>
                  <span className="text-accent-secondary">✓ {stats.completed}</span>
                  <span className="text-red-400">✗ {stats.failed}</span>
                </div>
              )}
              
              <div className="flex gap-1 bg-secondary rounded-xl p-1">
                <button
                onClick={() => setActiveTab('search')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === 'search'
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Video className="w-4 h-4" />
                  搜索
                </span>
              </button>
              <button
                onClick={() => setActiveTab('downloads')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === 'downloads'
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4" />
                  下载
                  {downloadTasks.filter((t) => t.status === 'downloading').length > 0 && (
                    <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                  )}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('recognition')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === 'recognition'
                    ? 'bg-purple-500 text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Brain className="w-4 h-4" />
                  AI识别
                </span>
              </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Error Toast */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/50 rounded-xl text-red-400 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
              ✕
            </button>
          </div>
        )}

        {activeTab === 'recognition' ? (
          /* 识别模式：单列全宽布局 */
          <RecognitionPanel
            videoUrl={recognitionVideoPath}
            videoTitle={recognitionVideoTitle}
          />
        ) : (
        <div className="grid lg:grid-cols-12 gap-8">
          {/* 左侧：搜索面板 */}
          <div className="lg:col-span-4">
            <SearchPanel
              keyword={keyword}
              setKeyword={setKeyword}
              platforms={platforms}
              selectedPlatforms={selectedPlatforms}
              setSelectedPlatforms={setSelectedPlatforms}
              outputPath={outputPath}
              setOutputPath={setOutputPath}
              onSearch={handleSearch}
              isSearching={isSearching}
              onPathChange={handleSetOutputPath}
            />
          </div>

          {/* 右侧：结果/下载列表 */}
          <div className="lg:col-span-8">
            {activeTab === 'search' ? (
              <div>
                <h2 className="font-outfit text-lg font-semibold mb-4">
                  搜索结果 {searchResults.length > 0 && `(${searchResults.length})`}
                </h2>

                {searchResults.length === 0 ? (
                  <div className="text-center py-16 text-text-secondary">
                    <div className="text-6xl mb-4">🎬</div>
                    <p className="text-lg mb-2">还没有搜索结果</p>
                    <p className="text-sm">输入视频链接或关键词开始搜索</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {searchResults.map((video) => (
                      <VideoCard
                        key={video.id}
                        video={video}
                        resolutions={videoDetails[video.id]?.resolutions}
                        onDownload={(resolution) => handleDownload(video, resolution)}
                        isDownloading={downloadingIds.has(video.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <h2 className="font-outfit text-lg font-semibold mb-4">
                  下载队列 {downloadTasks.length > 0 && `(${downloadTasks.length})`}
                </h2>
                <DownloadQueue
                  tasks={downloadTasks}
                  onCancel={handleCancel}
                  onDelete={handleDeleteTask}
                  onClearHistory={handleClearHistory}
                  onRedownload={handleRedownload}
                  onRecognize={handleRecognize}
                  filter={historyFilter}
                  onFilterChange={handleFilterChange}
                  page={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  counts={counts}
                />
              </div>
            )}
          </div>
        </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-12 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-text-secondary text-sm">
          <p>Video Downloader © 2024 | 支持 YouTube、Bilibili、快手、抖音</p>
        </div>
      </footer>
    </div>
  );
}
