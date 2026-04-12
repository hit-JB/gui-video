import { useState } from 'react';
import { Loader2, FolderOpen, ChevronRight } from 'lucide-react';
import { videoApi } from '../api/videoApi';

interface Platform { id: string; name: string; icon: string; }

interface SearchPanelProps {
  keyword: string;
  setKeyword: (k: string) => void;
  platforms: Platform[];
  selectedPlatforms: string[];
  setSelectedPlatforms: (p: string[]) => void;
  outputPath: string;
  setOutputPath: (p: string) => void;
  onSearch: () => void;
  isSearching: boolean;
  onPathChange?: (p: string) => void;
  onSavePath?: () => void;
}

export default function SearchPanel({
  keyword,
  setKeyword,
  platforms,
  selectedPlatforms,
  setSelectedPlatforms,
  outputPath,
  setOutputPath,
  onSearch,
  isSearching,
  onPathChange,
  onSavePath,
}: SearchPanelProps) {
  const [showBrowser, setShowBrowser] = useState(false);
  const [browsePath, setBrowsePath] = useState('');
  const [folderEntries, setFolderEntries] = useState<{ name: string; path: string }[]>([]);
  const [browseParent, setBrowseParent] = useState<string | null>(null);
  const [isBrowsing, setIsBrowsing] = useState(false);

  const togglePlatform = (platformId: string) => {
    if (selectedPlatforms.includes(platformId)) {
      setSelectedPlatforms(selectedPlatforms.filter(id => id !== platformId));
    } else {
      setSelectedPlatforms([...selectedPlatforms, platformId]);
    }
  };

  const handlePathInputChange = (path: string) => {
    setOutputPath(path);
    if (onPathChange) onPathChange(path);
  };

  const handlePickFolder = () => {
    setShowBrowser(true);
    loadFolderEntries(outputPath || '/Users/boi');
  };

  const handleBrowseOpen = async () => {
    setShowBrowser(true);
    const startPath = outputPath || '/Users/boi';
    await loadFolderEntries(startPath);
  };

  const loadFolderEntries = async (path: string) => {
    setIsBrowsing(true);
    try {
      const result = await videoApi.browseFolder(path);
      setBrowsePath(result.path || path);
      setFolderEntries(result.entries || []);
      setBrowseParent(result.parent);
    } catch (err) {
      console.error('浏览文件夹失败:', err);
    } finally {
      setIsBrowsing(false);
    }
  };

  const handleSelectFolder = (path: string) => {
    setOutputPath(path);
    if (onPathChange) onPathChange(path);
    setShowBrowser(false);
  };

  const handleGoUp = () => {
    if (browseParent) {
      loadFolderEntries(browseParent);
    }
  };

  return (
    <div className="bg-secondary rounded-2xl p-6">
      {/* 关键词搜索 */}
      <div className="mb-6">
        <label className="block text-text-secondary text-sm mb-2">视频链接或关键词</label>
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSearch()}
          placeholder="输入视频链接或关键词"
          className="w-full bg-primary border border-border rounded-xl px-4 py-3 text-text-primary placeholder-text-secondary/50 focus:outline-none focus:border-accent transition-colors"
        />
      </div>

      {/* 平台选择 */}
      <div className="mb-6">
        <label className="block text-text-secondary text-sm mb-2">选择平台</label>
        <div className="flex flex-wrap gap-2">
          {platforms.map((platform) => (
            <button
              key={platform.id}
              onClick={() => togglePlatform(platform.id)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-all ${
                selectedPlatforms.includes(platform.id)
                  ? 'bg-accent text-white'
                  : 'bg-primary border border-border text-text-secondary hover:border-accent'
              }`}
            >
              <span className="mr-1">{platform.icon}</span>
              {platform.name}
            </button>
          ))}
        </div>
      </div>

      {/* 下载路径 */}
      <div className="mb-6">
        <label className="block text-text-secondary text-sm mb-2">下载保存路径</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={outputPath}
            onChange={(e) => handlePathInputChange(e.target.value)}
            placeholder="./downloads"
            className="flex-1 bg-primary border border-border rounded-xl px-4 py-3 text-text-primary font-mono text-sm placeholder-text-secondary/50 focus:outline-none focus:border-accent transition-colors"
          />
          <button
            onClick={handlePickFolder}
            className="p-2 hover:bg-border rounded-xl transition-colors"
            title="选择文件夹"
          >
            <FolderOpen className="w-5 h-5 text-text-secondary" />
          </button>
          <button
            onClick={() => showBrowser ? setShowBrowser(false) : handleBrowseOpen()}
            className="p-2 hover:bg-border rounded-xl transition-colors"
            title="浏览文件夹"
          >
            <ChevronRight className="w-5 h-5 text-text-secondary" />
          </button>
          {onSavePath && (
            <button
              onClick={onSavePath}
              className="p-2 hover:bg-border rounded-xl transition-colors"
              title="保存路径"
            >
              <span className="text-sm">💾</span>
            </button>
          )}
        </div>

        {/* 内嵌文件夹浏览器 */}
        {showBrowser && (
          <div className="mt-3 bg-primary border border-border rounded-xl p-3 max-h-60 overflow-auto animate-fade-in">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-text-secondary font-mono truncate flex-1">
                📂 {browsePath}
              </span>
              <div className="flex gap-2">
                {browseParent && (
                  <button
                    onClick={handleGoUp}
                    disabled={isBrowsing}
                    className="p-1 hover:bg-secondary rounded text-text-secondary text-xs"
                  >
                    ⬆️ 返回
                  </button>
                )}
                <button
                  onClick={() => setShowBrowser(false)}
                  className="p-1 hover:bg-secondary rounded text-text-secondary text-xs"
                >
                  ✕ 关闭
                </button>
              </div>
            </div>
            {isBrowsing ? (
              <div className="text-center py-4 text-text-secondary text-sm">加载中...</div>
            ) : folderEntries.length === 0 ? (
              <div className="text-center py-4 text-text-secondary text-sm">
                {folderEntries.length === 0 ? '空文件夹' : '无访问权限'}
              </div>
            ) : (
              <div className="space-y-0.5">
                {folderEntries.map((entry) => (
                  <button
                    key={entry.path}
                    onClick={() => handleSelectFolder(entry.path)}
                    onDoubleClick={() => loadFolderEntries(entry.path)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-secondary text-sm transition-colors group flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <span>📁</span>
                      <span className="truncate">{entry.name}</span>
                    </span>
                    <span className="text-text-secondary opacity-0 group-hover:opacity-100 text-xs">
                      选择
                    </span>
                  </button>
                ))}
              </div>
            )}
            {/* 选择当前文件夹按钮 */}
            <div className="mt-3 pt-2 border-t border-border">
              <button
                onClick={() => handleSelectFolder(browsePath)}
                className="w-full py-2 bg-accent text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
              >
                ✓ 选择此文件夹
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 搜索按钮 */}
      <button
        onClick={onSearch}
        disabled={isSearching || !keyword.trim()}
        className={`w-full py-4 rounded-xl font-semibold text-lg transition-all ${
          isSearching || !keyword.trim()
            ? 'bg-primary border border-border text-text-secondary cursor-not-allowed'
            : 'bg-accent text-white hover:bg-accent/90 hover:scale-[1.02] active:scale-[0.98]'
        }`}
      >
        {isSearching ? (
          <span className="flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            搜索中...
          </span>
        ) : (
          '🔍 搜索视频'
        )}
      </button>

      {/* 提示 */}
      <p className="text-text-secondary/60 text-xs mt-4 text-center">
        支持直接输入视频链接自动解析，或输入关键词跨平台搜索
      </p>
    </div>
  );
}
