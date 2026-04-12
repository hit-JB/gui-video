// API Types

export interface Platform {
  id: string;
  name: string;
  icon: string;
}

export interface VideoInfo {
  id: string;
  title: string;
  thumbnail: string;
  duration: number;
  platform: string;
  url: string;
  description?: string;
  author?: string;
  upload_date?: string;
}

export interface ResolutionOption {
  format_id: string;
  ext: string;
  resolution: string;
  filesize?: number;
  note?: string;
}

export interface VideoDetail {
  video: VideoInfo;
  resolutions: ResolutionOption[];
}

export type DownloadStatus = 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled';

export interface DownloadTask {
  task_id: string;
  url: string;
  video_title?: string;  // 视频标题（可选）
  resolution: string;
  output_path: string;
  status: DownloadStatus;
  progress: number;
  speed?: string;
  eta?: string;
  filename?: string;
  error?: string;
  created_at: string;
  completed_at?: string;
  logs?: string[];  // 新增：日志列表
}

export interface SearchResult {
  id: string;
  title: string;
  thumbnail: string;
  duration: number;
  platform: string;
  url: string;
  description: string;
  author: string;
}

// UI State Types
export interface AppState {
  // Search
  keyword: string;
  selectedPlatforms: string[];
  searchResults: SearchResult[];
  isSearching: boolean;
  
  // Download
  outputPath: string;
  selectedResolution: string;
  downloadQueue: DownloadTask[];
  activeTaskId: string | null;
  
  // UI
  activeTab: 'search' | 'downloads';
  showResolutionModal: boolean;
  selectedVideo: SearchResult | null;
}

// Stats
export interface DownloadStats {
  total: number;
  completed: number;
  failed: number;
  downloading: number;
}

// Comment
export interface VideoComment {
  id: number;
  video_url: string;
  video_title: string;
  platform: string;
  comment_id: string;
  author: string;
  text: string;
  like_count: number;
  is_pinned: number;
  is_author: number;
  published_at: string | null;
  fetched_at: string;
}
