export interface CategoryCount {
  category: string;
  count: number;
}

export interface SeverityDistribution {
  severity_score: number;
  count: number;
}

export interface SourceCount {
  source_name: string;
  count: number;
}

export interface OverviewStats {
  total_articles: number;
  articles_today: number;
  sources_active: number;
  avg_severity: number;
  categories: CategoryCount[];
  severity_distribution: SeverityDistribution[];
  top_sources: SourceCount[];
}

export interface TrendPoint {
  date: string;
  count: number;
}

export interface TrendResponse {
  period: string;
  data: TrendPoint[];
}

export interface SourceOut {
  id: string;
  name: string;
  url: string;
  source_type: string;
}

export interface AIAnalysisOut {
  summary: string | null;
  category: string;
  severity_score: number;
  entities: Record<string, unknown> | null;
  mitre_tactics: string[];
  mitre_techniques: string[];
  model_used: string | null;
  processed_at: string | null;
}

export interface ArticleOut {
  id: string;
  correlation_id: string;
  title: string;
  url: string;
  published_at: string | null;
  fetched_at: string;
  source: SourceOut | null;
  ai_analysis: AIAnalysisOut | null;
}

export interface ArticleListResponse {
  total: number;
  page: number;
  per_page: number;
  pages: number;
  items: ArticleOut[];
}

export interface ArticleChatRequest {
  article_id: string;
  title: string;
  summary: string;
  question: string;
}

export interface ArticleChatResponse {
  answer: string;
}

export interface MyNewsChatRequest {
  question: string;
}

export interface MyNewsChatResponse {
  answer: string;
  model: string;
  tokens_used: number;
}

export interface NoteChatResponse {
  answer: string;
  model: string;
  tokens: number;
}

export interface NoteSummary {
  id: string;
  user_id: string;
  title: string;
  content_markdown: string;
  tags: string[];
  linked_article_ids: string[];
  created_at: string | null;
  updated_at: string | null;
}

export interface LinkedNoteArticle {
  id: string;
  title: string;
  url: string;
  published_at: string | null;
  severity: number;
}

export interface NoteAttachment {
  id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  created_at: string | null;
}

export interface NoteDetail {
  id: string;
  user_id: string;
  title: string;
  content_markdown: string;
  tags: string[];
  linked_articles: LinkedNoteArticle[];
  attachments: NoteAttachment[];
  created_at: string | null;
  updated_at: string | null;
}

export interface NoteTagStat {
  name: string;
  count: number;
}

export interface NotesStatsResponse {
  top_tags: NoteTagStat[];
}

export type UserPlan = "free" | "premium" | "pro";

export interface AuthUser {
  id: string;
  email: string;
  plan: UserPlan;
  created_at: string;
}

export interface UserProfile {
  id: string | null;
  user_id: string;
  role: string;
  stack: string;
  sector: string;
  interests: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface UserProfileUpsertRequest {
  role: string;
  stack: string;
  sector: string;
  interests: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface CreateCheckoutSessionResponse {
  checkout_url: string;
}

export interface DashboardNamedCount {
  name: string;
  count: number;
}

export interface DashboardTimeSeriesPoint {
  date: string;
  value: number;
}

export interface ThreatPostureResponse {
  days: number;
  kev_trend: DashboardTimeSeriesPoint[];
  top_vendors: DashboardNamedCount[];
  epss_buckets: DashboardNamedCount[];
  high_risk_count: number;
  kev_total: number;
  critical_kev_last_7d: number;
  high_epss_vulnerabilities: number;
  top_affected_vendor: string | null;
  new_cves_today: number;
  avg_severity_7d: number | null;
  last_sync_at: string | null;
}

export interface AIBenchmarkPoint {
  model: string;
  elo: number;
  type: "open" | "closed";
  updated_at: string;
  category_tags: string | null;
  size: string | null;
  license: string | null;
}

export interface AIBenchmarkTrendPoint {
  date: string;
  model: string;
  elo: number;
}

export interface AIBenchmarksResponse {
  top_models: AIBenchmarkPoint[];
  elo_trend: AIBenchmarkTrendPoint[];
  last_sync_at: string | null;
}

export interface PriceSeriesData {
  series_key: string;
  source: string;
  points: DashboardTimeSeriesPoint[];
}

export interface HardwarePricesResponse {
  range_months: number;
  series: PriceSeriesData[];
  memory_prices_note: string | null;
  last_sync_at: string | null;
}

export interface DashboardAlert {
  id: string;
  title: string;
  severity: number;
  category: string;
  sector: string;
  cves: string[];
  score: number;
  published_at: string | null;
  source: string;
}

export interface DashboardAlertsResponse {
  alerts: DashboardAlert[];
}

export interface MitreSummaryItem {
  id: string;
  name: string;
  count: number;
}

export interface MitreSummaryResponse {
  top_tactics: MitreSummaryItem[];
  top_techniques: MitreSummaryItem[];
}

export interface CriticalAlert {
  id: string;
  title: string;
  severity: number;
  affected_stack: string[];
  reason: string;
  recommended_action: string;
  score: number;
  category: string;
  cves: string[];
  published_at: string | null;
  source: string;
}

export interface CriticalAlertsResponse {
  alerts: CriticalAlert[];
}

export interface UserAlertItem {
  id: string;
  article_id: string;
  title: string;
  severity: number;
  reason: string;
  recommended_action: string;
  acknowledged: boolean;
  created_at: string | null;
  category: string;
}

export interface UserAlertsResponse {
  alerts: UserAlertItem[];
  unread_count: number;
}
