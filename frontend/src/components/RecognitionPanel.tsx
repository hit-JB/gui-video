import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Brain,
  Upload,
  Loader2,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileVideo,
  Tag,
  Clock,
  Trash2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Eye,
  Copy,
  Sparkles,
} from 'lucide-react';
import { recognitionApi } from '../api/recognitionApi';
import {
  RecognitionTask,
  RecognitionStatus,
  getStatusColor,
  getStatusText,
} from '../types/recognition';

interface RecognitionPanelProps {
  videoUrl?: string;
  videoTitle?: string;
  platform?: string;
  onResult?: (result: RecognitionTask['result']) => void;
}

export default function RecognitionPanel({
  videoUrl: initialVideoUrl = '',
  videoTitle: initialVideoTitle = '',
  platform: initialPlatform = '',
  onResult,
}: RecognitionPanelProps) {
  // State
  const [configStatus, setConfigStatus] = useState<{
    configured: boolean;
    message: string;
    has_oss: boolean;
    has_dashscope: boolean;
  } | null>(null);

  const [activeTask, setActiveTask] = useState<RecognitionTask | null>(null);
  const [history, setHistory] = useState<RecognitionTask[]>([]);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [videoUrl, setVideoUrl] = useState(initialVideoUrl);
  const [videoTitle, setVideoTitle] = useState(initialVideoTitle);
  const [numFrames, setNumFrames] = useState(8);
  const [intervalSeconds, setIntervalSeconds] = useState(1);  // 0=均匀分布，>0=按秒间隔
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(true);  // 默认展开历史记录
  const [resultCopied, setResultCopied] = useState(false);
  
  // 平台风格相关
  const [platforms, setPlatforms] = useState<Array<{ id: string; name: string; style: string }>>([]);
  const [selectedPlatform, setSelectedPlatform] = useState('kuaishou');
  const [_commentary, setCommentary] = useState<string>('');  // 保留用于重新生成
  const [isGeneratingCommentary, setIsGeneratingCommentary] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 加载配置状态
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const status = await recognitionApi.getConfigStatus();
        setConfigStatus(status);
      } catch (err) {
        console.error('加载配置失败:', err);
        setConfigStatus({
          configured: false,
          message: '无法连接到服务器',
          has_oss: false,
          has_dashscope: false,
        });
      }
    };
    loadConfig();
  }, []);

  // 加载历史记录
  const loadHistory = useCallback(async () => {
    try {
      const data = await recognitionApi.getHistory(20);
      setHistory(data.results);
    } catch (err) {
      console.error('加载历史失败:', err);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // 加载平台列表
  useEffect(() => {
    const loadPlatforms = async () => {
      try {
        const data = await recognitionApi.getPlatforms();
        setPlatforms(data.platforms);
      } catch (err) {
        console.error('加载平台列表失败:', err);
      }
    };
    loadPlatforms();
  }, []);

  // 当传入的 videoUrl 或 videoTitle 变化时更新状态
  useEffect(() => {
    if (initialVideoUrl) {
      setVideoUrl(initialVideoUrl);
      setSelectedFile(null);
    }
    if (initialVideoTitle) {
      setVideoTitle(initialVideoTitle);
    }
  }, [initialVideoUrl, initialVideoTitle]);

  // 轮询任务状态
  useEffect(() => {
    if (!activeTask || activeTask.status === 'completed' || activeTask.status === 'failed') {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (activeTask?.status === 'completed' && onResult) {
        onResult(activeTask.result);
      }
      return;
    }

    pollIntervalRef.current = setInterval(async () => {
      try {
        const task = await recognitionApi.getStatus(activeTask.task_id);
        setActiveTask(task);
        if (task.status === 'completed' || task.status === 'failed') {
          // 获取完整结果（包括 commentary）
          try {
            const fullResult = await recognitionApi.getResult(activeTask.task_id);
            setActiveTask(fullResult);
          } catch (e) {
            console.error('获取完整结果失败:', e);
          }
          loadHistory();
        }
      } catch (err) {
        console.error('轮询失败:', err);
      }
    }, 2000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [activeTask, onResult, loadHistory]);

  // 开始识别
  const handleStartRecognition = useCallback(async () => {
    if (!videoUrl.trim() && !selectedFile) {
      setError('请输入视频 URL 或上传视频文件');
      return;
    }

    setIsRecognizing(true);
    setError(null);

    try {
      let taskId: string;

      if (selectedFile) {
        // 上传并识别本地视频
        const uploadRes = await recognitionApi.recognizeLocal(selectedFile, {
          video_title: videoTitle || selectedFile.name,
          platform: initialPlatform,
          num_frames: numFrames,
          interval_seconds: intervalSeconds,
          target_platform: selectedPlatform,
        });
        taskId = uploadRes.task_id;
      } else {
        // 识别 URL 视频
        const res = await recognitionApi.startRecognition({
          video_url: videoUrl,
          video_title: videoTitle || initialVideoTitle,
          platform: initialPlatform,
          num_frames: numFrames,
          interval_seconds: intervalSeconds,
          target_platform: selectedPlatform,
        });
        taskId = res.task_id;
      }

      setActiveTask({
        task_id: taskId,
        video_url: videoUrl || selectedFile?.name || '',
        video_title: videoTitle || initialVideoTitle || selectedFile?.name || '',
        platform: initialPlatform || '',
        status: 'pending',
        progress: 0,
        message: '任务已创建...',
      });

      // 开始轮询
      setTimeout(async () => {
        try {
          const task = await recognitionApi.getStatus(taskId);
          setActiveTask(task);
        } catch (err) {
          console.error('获取初始状态失败:', err);
        }
      }, 1000);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || '识别失败');
      setIsRecognizing(false);
    }
  }, [videoUrl, videoTitle, selectedFile, numFrames, intervalSeconds, initialVideoTitle, initialPlatform]);

  // 上传文件
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // 检查文件类型
      const validTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
      if (!validTypes.includes(file.type)) {
        setError('请选择有效的视频文件（MP4、WebM、MOV、AVI）');
        return;
      }
      // 检查文件大小（限制 500MB）
      if (file.size > 500 * 1024 * 1024) {
        setError('视频文件过大，请选择小于 500MB 的文件');
        return;
      }
      setSelectedFile(file);
      setVideoTitle(file.name.replace(/\.[^/.]+$/, ''));
      setError(null);
    }
  }, []);

  // 复制结果
  const handleCopyResult = useCallback((result: RecognitionTask['result']) => {
    if (!result) return;
    const text = JSON.stringify(result, null, 2);
    navigator.clipboard.writeText(text);
    setResultCopied(true);
    setTimeout(() => setResultCopied(false), 2000);
  }, []);

  // 删除历史记录
  const handleDeleteHistory = useCallback(async (taskId: string) => {
    if (!confirm('确定删除这条识别记录？')) return;
    try {
      await recognitionApi.deleteHistory(taskId);
      setHistory((prev) => prev.filter((t) => t.task_id !== taskId));
    } catch (err) {
      console.error('删除失败:', err);
    }
  }, []);

  // 清空历史
  const handleClearHistory = useCallback(async () => {
    if (!confirm('确定清空所有识别历史？')) return;
    try {
      await recognitionApi.clearHistory();
      setHistory([]);
    } catch (err) {
      console.error('清空失败:', err);
    }
  }, []);

  // 重新识别历史记录
  const handleReRecognize = useCallback(
    async (task: RecognitionTask) => {
      setVideoUrl(task.video_url);
      setVideoTitle(task.video_title);
      setShowHistory(false);
      setTimeout(() => handleStartRecognition(), 100);
    },
    [handleStartRecognition]
  );

  // 渲染进度条
  const renderProgress = (task: RecognitionTask) => {
    const status = task.status as RecognitionStatus;

    const getStepStatus = (step: string): 'done' | 'active' | 'pending' => {
      const steps = ['pending', 'preparing', 'downloading', 'extracting', 'uploading', 'analyzing', 'saving', 'completed'];
      const currentIndex = steps.indexOf(status === 'failed' ? 'saving' : status);
      const stepIndex = steps.indexOf(step);

      if (stepIndex < currentIndex) return 'done';
      if (stepIndex === currentIndex) return 'active';
      return 'pending';
    };

    const steps = [
      { key: 'preparing', label: '准备' },
      { key: 'extracting', label: '提取帧' },
      { key: 'uploading', label: '上传' },
      { key: 'analyzing', label: 'AI分析' },
      { key: 'completed', label: '完成' },
    ];

    return (
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2">
          {steps.map((step, index) => {
            const stepStatus = getStepStatus(step.key);
            return (
              <div key={step.key} className="flex items-center">
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      stepStatus === 'done'
                        ? 'bg-green-500 text-white'
                        : stepStatus === 'active'
                        ? 'bg-purple-500 text-white animate-pulse'
                        : 'bg-secondary text-text-secondary'
                    }`}
                  >
                    {stepStatus === 'done' ? <CheckCircle className="w-4 h-4" /> : index + 1}
                  </div>
                  <span className={`text-xs mt-1 ${stepStatus === 'active' ? 'text-purple-400' : 'text-text-secondary'}`}>
                    {step.label}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`w-8 h-0.5 mx-1 ${
                      stepStatus === 'done' ? 'bg-green-500' : 'bg-secondary'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
        {task.message && (
          <p className="text-xs text-text-secondary mt-2">{task.message}</p>
        )}
      </div>
    );
  };

  // 渲染识别结果
  const renderResult = (result: RecognitionTask['result']) => {
    if (!result) return null;

    return (
      <div className="mt-4 space-y-4">
        {/* 摘要 */}
        {result.summary && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">内容摘要</span>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed">{result.summary}</p>
          </div>
        )}

        {/* 标签 */}
        {result.tags && result.tags.length > 0 && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Tag className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">标签</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {result.tags.map((tag, i) => (
                <span
                  key={i}
                  className="px-2 py-1 bg-accent/20 text-accent rounded-full text-xs"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 分类 */}
        {result.categories && result.categories.length > 0 && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <FileVideo className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">分类</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {result.categories.map((cat, i) => (
                <span
                  key={i}
                  className="px-2 py-1 bg-accent-secondary/20 text-accent-secondary rounded-full text-xs"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 实体 */}
        {result.entities && result.entities.length > 0 && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Eye className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">识别的实体</span>
            </div>
            <div className="space-y-1">
              {result.entities.map((entity, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="px-1.5 py-0.5 bg-secondary rounded text-text-secondary">
                    {entity.type}
                  </span>
                  <span className="text-text-primary">{entity.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 场景 */}
        {result.scenes && result.scenes.length > 0 && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">场景分段</span>
            </div>
            <div className="space-y-2">
              {result.scenes.map((scene, i) => (
                <div key={i} className="flex gap-3 text-xs">
                  <span className="text-accent font-mono flex-shrink-0">{scene.time}</span>
                  <span className="text-text-secondary">{scene.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OCR 文字 */}
        {result.ocr_text && (
          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <FileVideo className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">OCR 识别</span>
            </div>
            <p className="text-xs text-text-secondary font-mono whitespace-pre-wrap">
              {result.ocr_text}
            </p>
          </div>
        )}

        {/* 元信息 */}
        <div className="flex items-center gap-4 text-xs text-text-secondary">
          <span>分析帧数: {result.frames_analyzed}</span>
          <span>模型: {result.model}</span>
          <span>置信度: {(result.confidence * 100).toFixed(0)}%</span>
        </div>

        {/* 复制按钮 */}
        <button
          onClick={() => handleCopyResult(result)}
          className="flex items-center gap-2 px-3 py-1.5 bg-secondary hover:bg-border rounded-lg text-xs transition-colors"
        >
          <Copy className="w-3 h-3" />
          {resultCopied ? '已复制!' : '复制结果'}
        </button>

        {/* 平台风格解说生成 */}
        {result && activeTask && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold">平台风格解说</span>
            </div>
            
            {/* 显示已有的解说词 */}
            {activeTask.commentary && (
              <div className="bg-primary rounded-lg p-4 mb-3">
                <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                  {activeTask.commentary}
                </p>
                <div className="flex items-center gap-2 mt-3">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(activeTask.commentary || '');
                      setResultCopied(true);
                      setTimeout(() => setResultCopied(false), 2000);
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 bg-secondary hover:bg-border rounded-lg text-xs transition-colors"
                  >
                    <Copy className="w-3 h-3" />
                    {resultCopied ? '已复制!' : '复制解说词'}
                  </button>
                  {activeTask.target_platform && (
                    <span className="text-xs text-text-secondary">
                      生成平台: {platforms.find(p => p.id === activeTask.target_platform)?.name || activeTask.target_platform}
                    </span>
                  )}
                </div>
              </div>
            )}
            
            {/* 平台选择按钮 - 重新生成 */}
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-text-secondary">重新生成:</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              {platforms.filter(p => ['douyin', 'kuaishou', 'xiaohongshu'].includes(p.id)).map(platform => (
                <button
                  key={platform.id}
                  onClick={async () => {
                    if (!activeTask?.task_id) return;
                    setSelectedPlatform(platform.id);
                    setIsGeneratingCommentary(true);
                    try {
                      const data = await recognitionApi.generateCommentary({
                        task_id: activeTask.task_id,
                        platform: platform.id,
                        max_length: 300
                      });
                      setCommentary(data.commentary);
                      // 更新 activeTask
                      setActiveTask(prev => prev ? { ...prev, commentary: data.commentary, target_platform: platform.id } : prev);
                    } catch (err) {
                      console.error('生成解说失败:', err);
                    } finally {
                      setIsGeneratingCommentary(false);
                    }
                  }}
                  disabled={isGeneratingCommentary || !activeTask?.task_id}
                  className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
                    selectedPlatform === platform.id
                      ? 'bg-purple-500 text-white'
                      : 'bg-secondary text-text-secondary hover:bg-border'
                  }`}
                >
                  {platform.name}
                </button>
              ))}
            </div>
            
            {/* 正在生成提示 */}
            {isGeneratingCommentary && (
              <div className="flex items-center gap-2 mt-2 text-xs text-text-secondary">
                <Loader2 className="w-3 h-3 animate-spin" />
                正在生成解说...
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-secondary rounded-xl p-6">
      {/* 标题 */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center">
          <Brain className="w-6 h-6 text-purple-400" />
        </div>
        <div>
          <h2 className="font-outfit text-lg font-bold">视频内容识别</h2>
          <p className="text-xs text-text-secondary">基于 AI 大模型分析视频内容</p>
        </div>
        {configStatus && (
          <div className="ml-auto flex items-center gap-2">
            {configStatus.configured ? (
              <span className="flex items-center gap-1 text-xs text-green-400">
                <CheckCircle className="w-3 h-3" />
                已配置
              </span>
            ) : (
              <span className="flex items-center gap-1 text-xs text-yellow-400">
                <AlertCircle className="w-3 h-3" />
                未配置
              </span>
            )}
          </div>
        )}
      </div>

      {/* 配置提示 */}
      {configStatus && !configStatus.configured && (
        <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-yellow-400">
              <p className="font-semibold mb-1">阿里云配置不完整</p>
              <p className="text-yellow-400/80">
                {configStatus.message || '请配置 ALIYUN_OSS_* 和 DASHSCOPE_API_KEY 环境变量'}
              </p>
              <p className="mt-1">参考: backend/.env.example</p>
            </div>
          </div>
        </div>
      )}

      {/* 错误提示 */}
      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400">
          {error}
        </div>
      )}

      {/* 输入区域 */}
      <div className="space-y-4">
        {/* 视频 URL 输入 */}
        <div>
          <label className="block text-sm font-medium text-text-secondary mb-2">
            视频 URL / 文件路径
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={selectedFile ? selectedFile.name : videoUrl}
              onChange={(e) => {
                setVideoUrl(e.target.value);
                setSelectedFile(null);
              }}
              placeholder="输入视频 URL 或本地路径，或上传文件"
              className="flex-1 bg-primary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-secondary/50 focus:outline-none focus:border-accent"
              disabled={isRecognizing || !!selectedFile}
            />
            <label className="relative">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileSelect}
                className="hidden"
                disabled={isRecognizing}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isRecognizing}
                className={`h-[42px] px-4 rounded-lg border transition-colors flex items-center gap-2 ${
                  selectedFile
                    ? 'bg-accent text-white border-accent'
                    : 'bg-secondary border-border hover:bg-border text-text-secondary'
                }`}
              >
                <Upload className="w-4 h-4" />
                {selectedFile ? selectedFile.name.slice(0, 15) : '上传'}
              </button>
            </label>
          </div>
          {selectedFile && (
            <p className="text-xs text-text-secondary mt-1">
              已选择: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
            </p>
          )}
        </div>

        {/* 视频标题 */}
        <div>
          <label className="block text-sm font-medium text-text-secondary mb-2">
            视频标题（可选）
          </label>
          <input
            type="text"
            value={videoTitle}
            onChange={(e) => setVideoTitle(e.target.value)}
            placeholder="给视频起个名字，方便识别"
            className="w-full bg-primary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-secondary/50 focus:outline-none focus:border-accent"
            disabled={isRecognizing}
          />
        </div>

        {/* 分析参数 */}
        <div className="flex items-center gap-4">
          <div className="flex-1">
            {/* 模式切换：均匀分布 vs 按秒间隔 */}
            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setIntervalSeconds(0)}
                disabled={isRecognizing}
                className={`px-3 py-1 text-xs rounded-lg transition-colors ${
                  intervalSeconds === 0
                    ? 'bg-purple-500 text-white'
                    : 'bg-secondary text-text-secondary hover:bg-border'
                }`}
              >
                均匀分布
              </button>
              <button
                type="button"
                onClick={() => setIntervalSeconds(1)}
                disabled={isRecognizing}
                className={`px-3 py-1 text-xs rounded-lg transition-colors ${
                  intervalSeconds > 0
                    ? 'bg-purple-500 text-white'
                    : 'bg-secondary text-text-secondary hover:bg-border'
                }`}
              >
                按秒间隔
              </button>
            </div>
            
            {/* 参数滑块 */}
            {intervalSeconds === 0 ? (
              <>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  提取帧数: {numFrames}
                </label>
                <input
                  type="range"
                  min="4"
                  max="16"
                  step="2"
                  value={numFrames}
                  onChange={(e) => setNumFrames(Number(e.target.value))}
                  className="w-full accent-accent"
                  disabled={isRecognizing}
                />
                <div className="flex justify-between text-xs text-text-secondary">
                  <span>4帧(快速)</span>
                  <span>16帧(精准)</span>
                </div>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  每 {intervalSeconds} 秒提取一帧
                </label>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="1"
                  value={intervalSeconds}
                  onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                  className="w-full accent-accent"
                  disabled={isRecognizing}
                />
                <div className="flex justify-between text-xs text-text-secondary">
                  <span>1秒(精准)</span>
                  <span>5秒(快速)</span>
                </div>
              </>
            )}
          </div>

          {/* 目标平台选择 */}
          <div className="flex flex-col gap-2">
            <label className="block text-sm font-medium text-text-secondary">
              目标平台
            </label>
            <div className="flex gap-1">
              {platforms.filter(p => ['douyin', 'kuaishou', 'xiaohongshu'].includes(p.id)).map(platform => (
                <button
                  key={platform.id}
                  type="button"
                  onClick={() => setSelectedPlatform(platform.id)}
                  disabled={isRecognizing}
                  className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                    selectedPlatform === platform.id
                      ? 'bg-accent text-white'
                      : 'bg-secondary text-text-secondary hover:bg-border'
                  }`}
                >
                  {platform.name}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleStartRecognition}
            disabled={isRecognizing || (!videoUrl.trim() && !selectedFile) || !configStatus?.configured}
            className={`h-10 px-6 rounded-lg font-medium text-sm transition-all flex items-center gap-2 ${
              isRecognizing || (!videoUrl.trim() && !selectedFile) || !configStatus?.configured
                ? 'bg-secondary text-text-secondary cursor-not-allowed'
                : 'bg-purple-500 hover:bg-purple-600 text-white'
            }`}
          >
            {isRecognizing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                识别中...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                开始识别
              </>
            )}
          </button>
        </div>
      </div>

      {/* 当前任务 */}
      {activeTask && (activeTask.status !== 'completed' || activeTask.result) && (
        <div className="mt-6 border-t border-border pt-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Brain className="w-4 h-4 text-purple-400" />
              当前任务
            </h3>
            <span className={`text-xs font-medium ${getStatusColor(activeTask.status as RecognitionStatus)}`}>
              {getStatusText(activeTask.status as RecognitionStatus)}
            </span>
          </div>

          <div className="bg-primary rounded-lg p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{activeTask.video_title}</p>
                <p className="text-xs text-text-secondary truncate mt-1">
                  {activeTask.video_url}
                </p>
              </div>
            </div>

            {activeTask.status !== 'completed' && activeTask.status !== 'failed' && (
              renderProgress(activeTask)
            )}

            {activeTask.result && renderResult(activeTask.result)}

            {activeTask.status === 'failed' && (
              <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400">
                <XCircle className="w-4 h-4 inline mr-1" />
                {activeTask.message || '识别失败'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 历史记录 */}
      <div className="mt-6 border-t border-border pt-6">
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="w-full flex items-center justify-between text-sm font-semibold mb-4 hover:text-accent transition-colors"
        >
          <span className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            识别历史 ({history.length})
          </span>
          {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showHistory && (
          <div className="space-y-3">
            {history.length === 0 ? (
              <p className="text-center text-text-secondary text-sm py-8">暂无识别历史</p>
            ) : (
              <>
                <div className="flex justify-end">
                  <button
                    onClick={handleClearHistory}
                    className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    清空全部
                  </button>
                </div>
                {history.slice(0, 10).map((task) => (
                  <div
                    key={task.task_id}
                    className="bg-primary rounded-lg p-3 hover:bg-border transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => {
                          setExpandedTask(expandedTask === task.task_id ? null : task.task_id);
                          // 点击时加载到主面板
                          setActiveTask(task);
                          setVideoUrl(task.video_url);
                          setVideoTitle(task.video_title);
                        }}
                      >
                        <p className="text-sm font-medium truncate">{task.video_title}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-xs ${getStatusColor(task.status as RecognitionStatus)}`}
                          >
                            {getStatusText(task.status as RecognitionStatus)}
                          </span>
                          <span className="text-xs text-text-secondary">
                            {task.created_at
                              ? new Date(task.created_at).toLocaleDateString('zh-CN')
                              : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 ml-2">
                        <button
                          onClick={() => handleReRecognize(task)}
                          className="p-1.5 rounded hover:bg-secondary transition-colors"
                          title="重新识别"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-text-secondary hover:text-accent" />
                        </button>
                        <button
                          onClick={() => handleDeleteHistory(task.task_id)}
                          className="p-1.5 rounded hover:bg-secondary transition-colors"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-text-secondary hover:text-red-400" />
                        </button>
                      </div>
                    </div>

                    {expandedTask === task.task_id && task.result && (
                      <div className="mt-3 pt-3 border-t border-border">
                        {renderResult(task.result)}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
