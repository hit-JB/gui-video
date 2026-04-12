import { Trash2, X, CheckCircle, AlertCircle, Loader2, Clock, ChevronDown, ChevronUp, Trash, Brain } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { DownloadTask, DownloadStatus } from '../types';

interface DownloadQueueProps {
  tasks: DownloadTask[];
  onCancel: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onClearHistory?: (status?: string) => void;
  onRedownload?: (task: DownloadTask) => void;
  onRecognize?: (task: DownloadTask) => void;  // 新增：识别回调
  filter?: string;
  onFilterChange?: (filter: string) => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  counts?: Record<string, number>;
}

const statusConfig: Record<DownloadStatus, { icon: any; color: string; text: string }> = {
  pending:     { icon: Clock,        color: 'text-yellow-500',      text: '等待中' },
  downloading: { icon: Loader2,      color: 'text-accent',          text: '下载中' },
  completed:   { icon: CheckCircle,  color: 'text-accent-secondary', text: '已完成' },
  failed:      { icon: AlertCircle,  color: 'text-red-500',         text: '失败'   },
  cancelled:   { icon: X,            color: 'text-text-secondary',  text: '已取消' },
};

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* -------- 日志面板（独立滚动，不影响外层） -------- */
function TaskLogs({ logs }: { logs?: string[] }) {
  const [expanded, setExpanded] = useState(false);
  const logBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (expanded && logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs, expanded]);

  if (!logs || logs.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        onClick={() => setExpanded(v => !v)}
        className="flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary transition-colors select-none"
      >
        {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        日志 ({logs.length} 条)
      </button>

      {expanded && (
        <div
          ref={logBoxRef}
          className="mt-2 bg-primary rounded-lg p-2 h-36 overflow-y-auto font-mono text-xs"
          onWheel={e => e.stopPropagation()}
        >
          {logs.map((log, i) => (
            <div key={i} className="text-text-secondary py-0.5 leading-relaxed whitespace-pre-wrap break-all">
              {log}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------- 单条任务卡片 -------- */
function TaskCard({
  task,
  onCancel,
  onDelete,
  onRedownload,
  onRecognize,
}: {
  task: DownloadTask;
  onCancel?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRedownload?: (task: DownloadTask) => void;
  onRecognize?: (task: DownloadTask) => void;  // 新增：识别回调
}) {
  const status = statusConfig[task.status];
  const StatusIcon = status.icon;

  return (
    <div className="bg-secondary rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-mono text-text-secondary truncate mb-2" title={task.url}>
            {task.url}
          </p>

          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <StatusIcon className={`w-4 h-4 flex-shrink-0 ${status.color} ${task.status === 'downloading' ? 'animate-spin' : ''}`} />
            <span className={`text-sm font-medium ${status.color}`}>{status.text}</span>
            {task.resolution && <span className="text-xs text-text-secondary">• {task.resolution}</span>}
            {task.speed && task.status === 'downloading' && (
              <span className="text-xs text-text-secondary ml-auto">{task.speed}</span>
            )}
          </div>

          {task.status === 'downloading' && (
            <div className="mb-2">
              <div className="h-1.5 bg-primary rounded-full overflow-hidden">
                <div className="h-full bg-accent transition-all duration-300" style={{ width: `${task.progress}%` }} />
              </div>
              <span className="text-xs text-text-secondary mt-0.5 block">{task.progress.toFixed(1)}%</span>
            </div>
          )}

          {task.filename && (
            <p className="text-xs text-text-secondary truncate" title={task.filename}>📁 {task.filename}</p>
          )}

          {task.error && (
            <p className="text-xs text-red-400 mt-1 break-words">❌ {task.error}</p>
          )}

          <p className="text-xs text-text-secondary/50 mt-1">
            {formatTime(task.created_at)}
            {task.completed_at && ` → ${formatTime(task.completed_at)}`}
          </p>

          <TaskLogs logs={task.logs} />
        </div>

        <div className="flex flex-col gap-1 flex-shrink-0">
          {(task.status === 'pending' || task.status === 'downloading') && onCancel && (
            <button onClick={() => onCancel(task.task_id)} className="p-1.5 hover:bg-primary rounded-lg transition-colors" title="取消下载">
              <X className="w-4 h-4 text-text-secondary" />
            </button>
          )}
          {(task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') && (
            <>
              {/* AI 识别按钮（仅已完成） */}
              {task.status === 'completed' && onRecognize && (
                <button
                  onClick={() => onRecognize(task)}
                  className="p-1.5 hover:bg-purple-500/20 rounded-lg transition-colors group"
                  title="AI 识别视频内容"
                >
                  <Brain className="w-4 h-4 text-purple-400 group-hover:text-purple-300 transition-colors" />
                </button>
              )}
              {onRedownload && (
                <button onClick={() => onRedownload(task)} className="p-1.5 hover:bg-primary rounded-lg transition-colors group" title="重新下载">
                  <svg className="w-4 h-4 text-text-secondary group-hover:text-accent transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                </button>
              )}
              {onDelete && (
                <button onClick={() => onDelete(task.task_id)} className="p-1.5 hover:bg-primary rounded-lg transition-colors group" title="删除记录">
                  <Trash2 className="w-4 h-4 text-text-secondary group-hover:text-red-400 transition-colors" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------- 主组件 -------- */
export default function DownloadQueue({
  tasks, onCancel, onDelete, onClearHistory, onRedownload, onRecognize,
  filter, onFilterChange,
  page = 1, totalPages = 1, onPageChange,
  counts = {},
}: DownloadQueueProps) {
  const activeTasks = tasks.filter(t => t.status === 'pending' || t.status === 'downloading');

  // 筛选栏（始终渲染，不受 tasks 是否为空影响）
  const filterBar = onFilterChange ? (
    <div className="flex items-center gap-1 flex-wrap">
      {[
        { value: 'all',         label: '全部' },
        { value: 'downloading', label: '下载中' },
        { value: 'pending',     label: '等待中' },
        { value: 'completed',   label: '已完成' },
        { value: 'failed',      label: '失败' },
        { value: 'cancelled',   label: '已取消' },
      ].map(({ value, label }) => (
        <button
          key={value}
          onClick={() => onFilterChange(value)}
          className={`text-xs px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
            filter === value ? 'bg-accent text-white' : 'bg-secondary text-text-secondary hover:bg-border'
          }`}
        >
          {label}
          {value !== 'all' && counts[value] !== undefined && (
            <span className={`ml-0.5 ${filter === value ? 'opacity-80' : 'opacity-60'}`}>
              {counts[value]}
            </span>
          )}
        </button>
      ))}
    </div>
  ) : null;

  if (tasks.length === 0 && activeTasks.length === 0) {
    return (
      <div className="flex flex-col gap-4 h-full">
        {filterBar}
        <div className="text-center py-12 text-text-secondary">
          <div className="text-5xl mb-4">📥</div>
          <p className="text-base">暂无下载任务</p>
          <p className="text-sm mt-1 opacity-60">搜索视频并开始下载</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 h-full">

      {/* ── 筛选栏 ── */}
      {filterBar}

      {/* ── 正在下载（实时任务，不分页） ── */}
      {activeTasks.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-accent mb-2 uppercase tracking-wide">
            正在下载 ({activeTasks.length})
          </h3>
          <div className="space-y-3">
            {activeTasks.map(task => (
              <TaskCard key={task.task_id} task={task} onCancel={onCancel} />
            ))}
          </div>
        </section>
      )}

      {/* ── 历史记录（分页） ── */}
      <section className="flex flex-col min-h-0 flex-1">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
            {filter && filter !== 'all'
              ? `${statusConfig[filter as DownloadStatus]?.text || filter} (${counts[filter] || 0})`
              : `历史记录 (${counts.all || 0})`
            }
          </h3>
          {onClearHistory && (
            <button onClick={() => onClearHistory()} className="text-xs text-text-secondary hover:text-red-400 transition-colors flex items-center gap-1">
              <Trash className="w-3 h-3" />清空
            </button>
          )}
        </div>

        <div className="overflow-y-auto space-y-3 pr-1 flex-1" style={{ maxHeight: 'calc(100vh - 420px)' }} onWheel={e => e.stopPropagation()}>
          {tasks.filter(t => t.status !== 'pending' && t.status !== 'downloading').length === 0 ? (
            <div className="text-center py-8 text-text-secondary/60 text-sm">
              {filter && filter !== 'all' ? `暂无${statusConfig[filter as DownloadStatus]?.text || filter}记录` : '暂无历史记录'}
            </div>
          ) : (
            tasks
              .filter(t => t.status !== 'pending' && t.status !== 'downloading')
              .map(task => (
                <TaskCard key={task.task_id} task={task} onDelete={onDelete} onRedownload={onRedownload} onRecognize={onRecognize} />
              ))
          )}
        </div>

        {/* ── 分页 ── */}
        {onPageChange && totalPages > 1 && (
          <div className="flex items-center justify-center gap-1 pt-2">
            <button
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 rounded-lg text-sm bg-secondary hover:bg-border disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >‹ 上一页</button>
            <span className="text-xs text-text-secondary px-3">{page} / {totalPages}</span>
            <button
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 rounded-lg text-sm bg-secondary hover:bg-border disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >下一页 ›</button>
          </div>
        )}
      </section>
    </div>
  );
}
