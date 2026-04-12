import { useState } from 'react';
import { MessageSquare, ThumbsUp, Loader2, Pin, User, Trash2, RefreshCw } from 'lucide-react';
import { videoApi } from '../api/videoApi';
import type { VideoComment } from '../types';

interface CommentsPanelProps {
  videoUrl: string;
  videoTitle?: string;
}

function formatTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' });
}

function formatLikes(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export default function CommentsPanel({ videoUrl, videoTitle: _videoTitle }: CommentsPanelProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // 加载已保存的评论
  const loadComments = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await videoApi.getComments(videoUrl);
      setComments(res.comments);
      setLoaded(true);
      if (res.count === 0) setMessage('暂无已保存的评论，点击「抓取评论」获取');
    } catch {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  };

  // 抓取新评论
  const fetchComments = async () => {
    setFetching(true);
    setError('');
    setMessage('');
    try {
      const res = await videoApi.fetchComments(videoUrl);
      setMessage(res.message);
      // 重新加载
      const data = await videoApi.getComments(videoUrl);
      setComments(data.comments);
      setLoaded(true);
    } catch (e: any) {
      setError(e.response?.data?.detail || '抓取失败，请检查网络或 DNS 设置');
    } finally {
      setFetching(false);
    }
  };

  // 删除评论
  const deleteComments = async () => {
    if (!confirm('确定删除该视频的所有已保存评论？')) return;
    await videoApi.deleteComments(videoUrl);
    setComments([]);
    setMessage('已删除');
    setLoaded(false);
  };

  return (
    <div className="mt-4 border-t border-border pt-4">
      {/* 标题栏 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-accent" />
          <span className="text-sm font-semibold">评论</span>
          {comments.length > 0 && (
            <span className="text-xs bg-accent/20 text-accent px-1.5 py-0.5 rounded-full">
              TOP {comments.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!loaded && (
            <button
              onClick={loadComments}
              disabled={loading}
              className="text-xs px-2 py-1 rounded-lg bg-secondary hover:bg-border transition-colors flex items-center gap-1"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageSquare className="w-3 h-3" />}
              查看已保存
            </button>
          )}
          <button
            onClick={fetchComments}
            disabled={fetching}
            className="text-xs px-2 py-1 rounded-lg bg-accent text-white hover:bg-accent/80 transition-colors flex items-center gap-1"
          >
            {fetching ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            {fetching ? '抓取中...' : '抓取评论'}
          </button>
          {comments.length > 0 && (
            <button
              onClick={deleteComments}
              className="p-1 rounded-lg hover:bg-primary transition-colors group"
              title="删除已保存评论"
            >
              <Trash2 className="w-3.5 h-3.5 text-text-secondary group-hover:text-red-400 transition-colors" />
            </button>
          )}
        </div>
      </div>

      {/* 提示信息 */}
      {message && <p className="text-xs text-accent-secondary mb-2">✅ {message}</p>}
      {error && <p className="text-xs text-red-400 mb-2">❌ {error}</p>}

      {/* 评论列表 */}
      {comments.length > 0 && (
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {comments.map((c, i) => (
            <div
              key={c.id}
              className={`rounded-lg p-3 text-sm ${
                c.is_pinned ? 'bg-accent/10 border border-accent/30' : 'bg-primary'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  {/* 作者行 */}
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-xs font-medium text-text-primary truncate">{c.author}</span>
                    {c.is_author === 1 && (
                      <span className="text-xs bg-accent text-white px-1 rounded flex items-center gap-0.5">
                        <User className="w-2.5 h-2.5" /> UP主
                      </span>
                    )}
                    {c.is_pinned === 1 && (
                      <span className="text-xs bg-yellow-500/20 text-yellow-400 px-1 rounded flex items-center gap-0.5">
                        <Pin className="w-2.5 h-2.5" /> 置顶
                      </span>
                    )}
                    {c.published_at && (
                      <span className="text-xs text-text-secondary/60 ml-auto flex-shrink-0">
                        {formatTime(c.published_at)}
                      </span>
                    )}
                  </div>
                  {/* 评论内容 */}
                  <p className="text-text-secondary leading-relaxed break-words">{c.text}</p>
                </div>
                {/* 点赞数 */}
                <div className="flex flex-col items-center gap-0.5 flex-shrink-0 ml-2">
                  <ThumbsUp className="w-3.5 h-3.5 text-accent" />
                  <span className="text-xs font-semibold text-accent">{formatLikes(c.like_count)}</span>
                  {i === 0 && <span className="text-xs text-yellow-400">🥇</span>}
                  {i === 1 && <span className="text-xs text-gray-400">🥈</span>}
                  {i === 2 && <span className="text-xs text-amber-600">🥉</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {loaded && comments.length === 0 && !message && (
        <p className="text-xs text-text-secondary/60 text-center py-4">暂无已保存的评论</p>
      )}
    </div>
  );
}
