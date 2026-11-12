export type Account = {
  id: number;
  platform: string;
  sub_type: "pc" | "creator" | string;
  external_user_id: string | null;
  nickname: string;
  avatar_url: string;
  status: string;
  status_message: string;
  profile: Record<string, unknown>;
  created_at: string | null;
  updated_at: string | null;
};

export type Page<T> = {
  total: number;
  page: number;
  page_size: number;
  items: T[];
};

export type LoginSession = {
  session_id: number;
  status: string;
  message?: string;
  qr_url?: string;
  qr_image_data_url?: string;
  account?: Account;
  creator_account?: Account | null;
};

export type Tag = {
  id: number;
  name: string;
  color?: string;
};

/** engine 存下来的原始响应：顶层是采集时拍平的指标，下面挂 note_card。 */
export type RawNote = {
  likes?: number;
  collects?: number;
  comments?: number;
  shares?: number;
  note_url?: string;
  tags?: Array<string | { name?: string }>;
  note_card?: {
    display_title?: string;
    desc?: string;
    interact_info?: {
      liked_count?: string;
      collected_count?: string;
      comment_count?: string;
      shared_count?: string;
    };
    tag_list?: Array<{ name?: string }>;
  };
};

export type Note = {
  id: number;
  platform: string;
  platform_account_id: number | null;
  note_id: string;
  title: string;
  content: string;
  author_id: string;
  author_name: string;
  author_fans: number | null;
  liked: number;
  collected: number;
  comment: number;
  share: number;
  publish_ts: number | null;
  publish_text: string;
  note_type: string;
  image_count: number;
  url: string;
  keyword: string;
  engagement: number;
  age_hours: number | null;
  velocity: number;
  collect_rate: number;
  comment_rate: number;
  raw_json: RawNote | null;
  asset_urls: string[];
  cover_url: string;
  video_url: string;
  video_addr: string;
  created_at: string;
  last_seen: string | null;
  tags?: Tag[];
};

export type NoteSort = "latest" | "engagement" | "velocity" | "collect_rate" | "comment_rate";

export type InsightGroup = {
  notes: number;
  dated: number;
  median_engagement: number;
  p90_engagement: number;
  median_velocity: number;
  p90_velocity: number;
  median_collect_rate: number;
  median_comment_rate: number;
  video_share: number;
  median_images: number;
};

export type InsightNote = {
  id: number;
  note_id: string;
  title: string;
  author: string;
  author_fans: number | null;
  url: string;
  keyword: string;
  publish_text: string;
  note_type: string;
  image_count: number;
  cover_url: string;
  tags: string[];
  liked: number;
  collected: number;
  comment: number;
  share: number;
  engagement: number;
  age_hours: number | null;
  velocity: number;
  collect_rate: number;
  comment_rate: number;
};

export type InsightKeyword = InsightGroup & {
  keyword: string;
  top_notes: InsightNote[];
  fans_known: number;
  novice_hits: number;
};

export type InsightStructure = {
  count: number;
  median_title_len: number;
  median_images: number;
  video_share: number;
  median_collect_rate: number;
  median_comment_rate: number;
  top_tags: Array<{ name: string; count: number }>;
};

export type Insights = {
  generated_at: string;
  window_days: number;
  novice_fans: number;
  sample: { notes: number; dated: number; ranked: number; keywords: number; fans_known: number };
  overall: InsightGroup;
  keywords: InsightKeyword[];
  structure: { top: InsightStructure; rest: InsightStructure };
  top_notes: InsightNote[];
  novice_hits: InsightNote[];
};

export type TaskStatus = "pending" | "running" | "completed" | "failed" | "cancelled" | "exhausted";

export type Task = {
  id: number;
  platform: string;
  task_type: string;
  status: TaskStatus | string;
  progress: number;
  payload: Record<string, unknown>;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  error_type: string | null;
  retry_count: number;
  max_retries: number;
  parent_task_id: number | null;
};

export type Draft = {
  id: number;
  platform: string;
  title: string;
  body: string;
  source_note_id: number | null;
  created_at: string;
};

export type RecentActivity = {
  type: string;
  title: string;
  status: string;
};

export type AnalyticsOverview = {
  platform: string;
  today_crawls: number;
  saved_notes: number;
  pending_publishes: number;
  healthy_accounts: number;
  at_risk_accounts: number;
  comment_count: number;
  total_engagement: number;
  hot_topics: unknown[];
  recent_activity: RecentActivity[];
};
