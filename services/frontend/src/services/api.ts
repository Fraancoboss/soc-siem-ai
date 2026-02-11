import type {
  ArticleChatRequest,
  ArticleChatResponse,
  ArticleListResponse,
  ArticleOut,
  AIBenchmarksResponse,
  CriticalAlertsResponse,
  CreateCheckoutSessionResponse,
  DashboardAlertsResponse,
  HardwarePricesResponse,
  MitreSummaryResponse,
  MyNewsChatResponse,
  NoteChatResponse,
  NoteDetail,
  NotesStatsResponse,
  NoteSummary,
  OverviewStats,
  ThreatPostureResponse,
  TrendResponse,
  UserProfile,
  UserAlertsResponse,
  UserProfileUpsertRequest
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(
  /\/+$/,
  ""
);
const AUTH_TOKEN_KEY = "soc_siem_ai_jwt";
const ENABLE_MOCK_CHAT = import.meta.env.DEV && import.meta.env.VITE_MOCK_CHAT === "true";

export class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

function buildMockChatAnswer(payload: ArticleChatRequest): ArticleChatResponse {
  return {
    answer: [
      "Mock chat mode enabled.",
      `Question: ${payload.question}`,
      `Article: ${payload.title}`,
      "No backend response was available."
    ].join(" ")
  };
}

async function request<T>(
  path: string,
  query?: Record<string, string | number>,
  init?: RequestInit
) {
  const url = new URL(`${API_BASE}${path}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      url.searchParams.set(key, String(value));
    });
  }

  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(url.toString(), {
    ...init,
    headers
  });

  if (!response.ok) {
    let message = `API request failed (${response.status})`;
    let code: string | undefined;

    try {
      const body = (await response.json()) as {
        error?: string;
        detail?: string | { error?: string };
      };
      if (typeof body.error === "string") {
        code = body.error;
        message = body.error;
      } else if (typeof body.detail === "string") {
        message = body.detail;
      } else if (body.detail && typeof body.detail === "object" && body.detail.error) {
        code = body.detail.error;
        message = body.detail.error;
      }
    } catch {
      // Keep default message when body is not JSON.
    }

    throw new ApiRequestError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export function getOverviewStats() {
  return request<OverviewStats>("/stats/overview");
}

export function getTrends(days = 30) {
  return request<TrendResponse>("/stats/trends", { days });
}

export function getThreatPostureDashboard(days = 30) {
  return request<ThreatPostureResponse>("/dashboard/threat-posture", { days });
}

export function getAIBenchmarksDashboard() {
  return request<AIBenchmarksResponse>("/dashboard/ai-benchmarks");
}

export function getDashboardAlerts() {
  return request<DashboardAlertsResponse>("/dashboard/alerts");
}

export function getMitreSummary(days = 30) {
  return request<MitreSummaryResponse>("/dashboard/mitre-summary", { days });
}

export function getHardwarePricesDashboard(range = "24m") {
  return request<HardwarePricesResponse>("/dashboard/hardware-prices", { range });
}

export function getArticles(params: {
  page: number;
  perPage: number;
  category?: string;
  source?: string;
  minSeverity?: number;
}) {
  const safePerPage = Math.max(1, Math.min(params.perPage, 100));
  const query: Record<string, string | number> = {
    page: params.page,
    per_page: safePerPage
  };

  if (params.category) {
    query.category = params.category;
  }

  if (params.source) {
    query.source = params.source;
  }

  if (params.minSeverity) {
    query.min_severity = params.minSeverity;
  }

  return request<ArticleListResponse>("/articles", query);
}

export function searchArticles(query: string, limit = 100) {
  const safeLimit = Math.max(1, Math.min(limit, 100));
  return request<ArticleOut[]>("/search", { q: query, limit: safeLimit });
}

export function getFreshArticles(limit = 20) {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  return request<ArticleOut[]>("/articles/fresh", { limit: safeLimit });
}

export function getMyNewsArticles(limit = 50) {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  return request<ArticleOut[]>("/articles/my-news", { limit: safeLimit });
}

export function getUserProfile() {
  return request<UserProfile>("/profile");
}

export function upsertUserProfile(payload: UserProfileUpsertRequest) {
  return request<UserProfile>("/profile", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function chatAboutArticle(
  payload: ArticleChatRequest
): Promise<ArticleChatResponse> {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const chatUrl = `${API_BASE}/chat/article`;

  try {
    const response = await fetch(chatUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });

    if (import.meta.env.DEV) {
      console.debug("[chat] POST", chatUrl, response.status);
    }

    if (!response.ok) {
      let code: string | undefined;
      let message = `API request failed (${response.status})`;

      try {
        const body = (await response.json()) as { error?: string; detail?: string };
        if (body.error) {
          code = body.error;
          message = body.error;
        } else if (body.detail) {
          message = body.detail;
        }
      } catch {
        // Keep default message when body is not JSON.
      }

      throw new ApiRequestError(message, response.status, code);
    }

    return (await response.json()) as ArticleChatResponse;
  } catch (error) {
    if (import.meta.env.DEV && !(error instanceof ApiRequestError)) {
      console.debug("[chat] POST", chatUrl, "network_error");
    }

    if (
      ENABLE_MOCK_CHAT &&
      !(error instanceof ApiRequestError && (error.status === 401 || error.status === 402))
    ) {
      if (import.meta.env.DEV) {
        console.debug("[chat] mock fallback enabled for", chatUrl);
      }
      return buildMockChatAnswer(payload);
    }

    if (error instanceof ApiRequestError) {
      throw error;
    }

    throw new ApiRequestError("Network error while contacting chat service", 0);
  }
}

export function getMyNewsChatAnswer(question: string) {
  return request<MyNewsChatResponse>("/chat/my-news", undefined, {
    method: "POST",
    body: JSON.stringify({ question })
  });
}

export function getNotes() {
  return request<NoteSummary[]>("/notes");
}

export function getNoteById(noteId: string) {
  return request<NoteDetail>(`/notes/${noteId}`);
}

export function getNotesStats() {
  return request<NotesStatsResponse>("/notes/stats");
}

export function createNote(payload: { title: string; content_markdown: string }) {
  return request<NoteDetail>("/notes", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateNote(
  noteId: string,
  payload: { title: string; content_markdown: string; tags: string[] }
) {
  return request<NoteDetail>(`/notes/${noteId}`, undefined, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function deleteNote(noteId: string) {
  return request<{ ok: boolean }>(`/notes/${noteId}`, undefined, {
    method: "DELETE"
  });
}

export function linkArticleToNote(noteId: string, articleId: string) {
  return request<NoteDetail>(`/notes/${noteId}/articles`, undefined, {
    method: "POST",
    body: JSON.stringify({ article_id: articleId })
  });
}

export function unlinkArticleFromNote(noteId: string, articleId: string) {
  return request<NoteDetail>(`/notes/${noteId}/articles/${articleId}`, undefined, {
    method: "DELETE"
  });
}

export function chatAboutNote(noteId: string, question: string) {
  return request<NoteChatResponse>("/chat/note", undefined, {
    method: "POST",
    body: JSON.stringify({ note_id: noteId, question })
  });
}

export async function createCheckoutSession(): Promise<CreateCheckoutSessionResponse> {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const response = await fetch(`${API_BASE}/billing/create-checkout-session`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });

  if (!response.ok) {
    let message = `API request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        message = body.detail;
      }
    } catch {
      // Keep default message.
    }
    throw new ApiRequestError(message, response.status);
  }

  return (await response.json()) as CreateCheckoutSessionResponse;
}

export function getCriticalArticles() {
  return request<CriticalAlertsResponse>("/articles/critical");
}

export function getUserAlerts() {
  return request<UserAlertsResponse>("/alerts");
}

export function acknowledgeAlert(alertId: string) {
  return request<{ status: string }>(`/alerts/${alertId}/ack`, undefined, { method: "POST" });
}
