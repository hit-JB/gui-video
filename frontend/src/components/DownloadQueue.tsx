import { Trash2, X, CheckCircle, AlertCircle, Loader2, Clock, ChevronDown, ChevronUp, Trash, RefreshCw } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { DownloadTask, DownloadStatus } from '../types';

interface DownloadQueueProps {
  tasks: DownloadTask[];
  onCancel: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onClearHistory?: (status?: string) => void;
  onRedownload?: (task: DownloadTask) => void;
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

  // 仅在日志框内部滚动到底部，不触发 scrollIntoView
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
          /* 阻止滚动事件冒泡到页面 */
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
}: {
  task: DownloadTask;
  onCancel?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRedownload?: (task: DownloadTask) => void;
}) {
  const status = statusConfig[task.status];
  const StatusIcon = status.icon;

  return (
    <div className="bg-secondary rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        {/* 左侧内容 */}
        <div className="flex-1 min-w-0">
          {/* URL */}
          <p className="text-xs font-mono text-text-secondary truncate mb-2" title={task.url}>
            {task.url}
          </p>

          {/* 状态行 */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <StatusIcon
              className={`w-4 h-4 flex-shrink-0 ${status.color} ${task.status === 'downloading' ? 'animate-spin' : ''}`}
            />
            <span className={`text-sm font-medium ${status.color}`}>{status.text}</span>
            {task.resolution && (
              <span className="text-xs text-text-secondary">• {task.resolution}</span>
            )}
            {task.speed && task.status === 'downloading' && (
              <span className="text-xs text-text-secondary ml-auto">{task.speed}</span>
            )}
          </div>

          {/* 进度条 */}
          {task.status === 'downloading' && (
            <div className="mb-2">
              <div className="h-1.5 bg-primary rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${task.progress}%` }}
                />
              </div>
              <span className="text-xs text-text-secondary mt-0.5 block">
                {task.progress.toFixed(1)}%
              </span>
            </div>
          )}

          {/* 文件名 */}
          {task.filename && (
            <p className="text-xs text-text-secondary truncate" title={task.filename}>
              📁 {task.filename}
            </p>
          )}

          {/* 错误信息 */}
          {task.error && (
            <p className="text-xs text-red-400 mt-1 break-words">
              ❌ {task.error}
            </p>
          )}

          {/* 时间 */}
          <p className="text-xs text-text-secondary/50 mt-1">
            {formatTime(task.created_at)}
            {task.completed_at && ` → ${formatTime(task.completed_at)}`}
          </p>

          {/* 日志 */}
          <TaskLogs logs={task.logs} />
        </div>

        {/* 右侧操作按钮 */}
        <div className="flex flex-col gap-1 flex-shrink-0">
          {(task.status === 'pending' || task.status === 'downloading') && onCancel && (
            <button
              onClick={() => onCancel(task.task_id)}
              className="p-1.5 hover:bg-primary rounded-lg transition-colors"
              title="取消下载"
            >
              <X className="w-4 h-4 text-text-secondary" />
            </button>
          )}
          {(task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') && (
            <>
              {onRedownload && (
                <button
                  onClick={() => onRedownload(task)}
                  className="p-1.5 hover:bg-primary rounded-lg transition-colors group"
                  title="重新下载"
                >
                  <RefreshCw className="w-4 h-4 text-text-secondary group-hover:text-accent transition-colors" />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => onDelete(task.task_id)}
                  className="p-1.5 hover:bg-primary rounded-lg transition-colors group"
                  title="删除记录"
                >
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
export default function DownloadQueue({ tasks, onCancel, onDelete, onClearHistory, onRedownload }: DownloadQueueProps) {
  const activeTasks  = tasks.filter(t => t.status === 'pending' || t.status === 'downloading');
  const historyTasks = tasks.filter(t => t.status !== 'pending' && t.status !== 'downloading');

  if (tasks.length === 0) {
    return (
      <div className="text-center py-16 text-text-secondary">
        <div className="text-5xl mb-4">📥</div>
        <p className="text-base">暂无下载任务</p>
        <p className="text-sm mt-1 opacity-60">搜索视频并开始下载</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 h-full">

      {/* ── 正在下载（不限高，内容少） ── */}
      {activeTasks.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-text-secondary mb-2 uppercase tracking-wide">
            正在下载 ({activeTasks.length})
          </h3>
          <div className="space-y-3">
            {activeTasks.map(task => (
              <TaskCard key={task.task_id} task={task} onCancel={onCancel} />
            ))}
          </div>
        </section>
      )}

      {/* ── 历史记录（固定高度 + 独立滚动） ── */}
      {historyTasks.length > 0 && (
        <section className="flex flex-col min-h-0 flex-1">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
              历史记录 ({historyTasks.length})
            </h3>
            {onClearHistory && (
              <button
                onClick={() => onClearHistory()}
                className="text-xs text-text-secondary hover:text-red-400 transition-colors flex items-center gap-1"
              >
                <Trash className="w-3 h-3" />
                清空历史
              </button>
            )}
          </div>

          {/* 固定高度滚动容器 */}
          <div className="overflow-y-auto space-y-3 pr-1" style={{ maxHeight: 'calc(100vh - 320px)' }}>
            {historyTasks.map(task => (
              <TaskCard key={task.task_id} task={task} onDelete={onDelete} onRedownload={onRedownload} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
