import { useState } from 'react';
import { Play, Check, Download, X, Clock, User } from 'lucide-react';
import type { SearchResult, ResolutionOption, VideoDetail } from '../types';

interface VideoCardProps {
  video: SearchResult;
  resolutions?: ResolutionOption[];
  onDownload: (resolution: string) => void;
  isDownloading?: boolean;
  downloadProgress?: number;
}

const platformColors: Record<string, string> = {
  youtube: 'bg-red-500',
  bilibili: 'bg-pink-500',
  kuaishou: 'bg-amber-500',
  douyin: 'bg-cyan-500',
};

const platformNames: Record<string, string> = {
  youtube: 'YouTube',
  bilibili: 'Bilibili',
  kuaishou: '快手',
  douyin: '抖音',
};

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function VideoCard({
  video,
  resolutions = [],
  onDownload,
  isDownloading = false,
  downloadProgress = 0,
}: VideoCardProps) {
  const [selectedResolution, setSelectedResolution] = useState('best');
  const [showResolutions, setShowResolutions] = useState(false);

  const handleDownload = () => {
    if (resolutions.length > 0 && !resolutions.find(r => r.resolution === '音频')) {
      // 有分辨率选项，显示选择
      setShowResolutions(!showResolutions);
    } else {
      onDownload(selectedResolution);
    }
  };

  const handleSelectResolution = (res: ResolutionOption) => {
    setSelectedResolution(res.resolution);
    setShowResolutions(false);
    onDownload(res.resolution);
  };

  return (
    <div className="bg-secondary rounded-xl border border-border overflow-hidden hover:border-accent/50 transition-colors animate-fade-in">
      <div className="flex gap-4 p-4">
        {/* 缩略图 */}
        <div className="relative w-40 h-24 flex-shrink-0 rounded-lg overflow-hidden bg-primary">
          {video.thumbnail ? (
            <img
              src={video.thumbnail}
              alt={video.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Play className="w-8 h-8 text-text-secondary" />
            </div>
          )}
          {/* 时长 */}
          <div className="absolute bottom-1 right-1 bg-black/80 px-1.5 py-0.5 rounded text-xs font-mono">
            {formatDuration(video.duration)}
          </div>
          {/* 平台标签 */}
          <div
            className={`absolute top-1 left-1 px-2 py-0.5 rounded text-xs font-medium text-white ${
              platformColors[video.platform] || 'bg-gray-500'
            }`}
          >
            {platformNames[video.platform] || video.platform}
          </div>
        </div>

        {/* 信息 */}
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-sm line-clamp-2 mb-2">{video.title}</h3>
          
          {video.author && (
            <div className="flex items-center gap-1 text-text-secondary text-xs mb-2">
              <User className="w-3 h-3" />
              <span className="truncate">{video.author}</span>
            </div>
          )}

          {video.description && (
            <p className="text-text-secondary text-xs line-clamp-2">
              {video.description}
            </p>
          )}
        </div>
      </div>

      {/* 下载区域 */}
      <div className="px-4 pb-4">
        <div className="relative">
          {/* 分辨率选择器 */}
          {resolutions.length > 0 && showResolutions && (
            <div className="absolute bottom-full mb-2 left-0 right-0 bg-primary border border-border rounded-xl overflow-hidden z-10">
              {resolutions.map((res) => (
                <button
                  key={res.format_id}
                  onClick={() => handleSelectResolution(res)}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-secondary flex items-center justify-between"
                >
                  <span>{res.resolution}</span>
                  {res.note && (
                    <span className="text-text-secondary text-xs">{res.note}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* 下载进度 */}
          {isDownloading && (
            <div className="mb-3">
              <div className="flex justify-between text-xs text-text-secondary mb-1">
                <span>下载中...</span>
                <span>{downloadProgress.toFixed(1)}%</span>
              </div>
              <div className="h-1.5 bg-primary rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* 操作按钮 */}
          <div className="flex gap-2">
            {resolutions.length > 0 && (
              <select
                value={selectedResolution}
                onChange={(e) => setSelectedResolution(e.target.value)}
                className="bg-primary border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent"
                disabled={isDownloading}
              >
                {resolutions.map((res) => (
                  <option key={res.format_id} value={res.resolution}>
                    {res.resolution} {res.note ? `(${res.note})` : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleDownload}
              disabled={isDownloading}
              className={`flex-1 py-2 rounded-lg font-medium text-sm transition-all ${
                isDownloading
                  ? 'bg-primary border border-border text-text-secondary cursor-not-allowed'
                  : 'bg-accent text-white hover:bg-accent/90'
              }`}
            >
              {isDownloading ? (
                <span className="flex items-center justify-center gap-2">
                  <Download className="w-4 h-4 animate-pulse" />
                  下载中...
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <Download className="w-4 h-4" />
                  下载
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
