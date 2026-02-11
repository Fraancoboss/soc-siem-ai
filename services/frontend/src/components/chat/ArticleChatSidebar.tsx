import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { ApiRequestError, chatAboutArticle } from "../../services/api";
import type { ArticleChatRequest, ArticleOut } from "../../types/api";

type ChatRole = "user" | "assistant";
type MessageState = "done" | "loading" | "error";

interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  state: MessageState;
}

interface ArticleChatSidebarProps {
  article: ArticleOut | null;
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

const DEFAULT_WIDTH = 380;
const MIN_WIDTH = 280;
const MAX_WIDTH = 700;

function createMessageId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatChatError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return "Session expired, please login.";
  }
  if (error instanceof ApiRequestError && error.status === 0) {
    return "Network error. Check API availability and try again.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unable to get AI response.";
}

export default function ArticleChatSidebar({
  article,
  isOpen,
  onClose,
  className
}: ArticleChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [retryPayload, setRetryPayload] = useState<ArticleChatRequest | null>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    setMessages([]);
    setInput("");
    setLoading(false);
    setLimitReached(false);
    setErrorBanner(null);
    setRetryPayload(null);
  }, [article?.id]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (event: MouseEvent) => {
      const nextWidth = window.innerWidth - event.clientX;
      const clampedWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, nextWidth));
      setWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const userMessageCount = useMemo(
    () => messages.filter((message) => message.role === "user").length,
    [messages]
  );

  const sendPayload = async (payload: ArticleChatRequest, includeUserMessage: boolean) => {
    if (!article || loading) return;

    if (limitReached) {
      return;
    }

    const assistantMessageId = createMessageId();
    const nextMessages: ChatMessage[] = [];

    if (includeUserMessage) {
      nextMessages.push({
        id: createMessageId(),
        role: "user",
        text: payload.question,
        state: "done"
      });
    }

    nextMessages.push({
      id: assistantMessageId,
      role: "assistant",
      text: "Analyzing threat context...",
      state: "loading"
    });

    setMessages((prev) => [...prev, ...nextMessages]);
    setLoading(true);
    setErrorBanner(null);

    try {
      const response = await chatAboutArticle(payload);

      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantMessageId
            ? { ...message, text: response.answer, state: "done" }
            : message
        )
      );
      setRetryPayload(null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "free_limit_reached") {
        setLimitReached(true);
        setMessages((prev) =>
          prev.filter((message) => message.id !== assistantMessageId)
        );
        setRetryPayload(null);
        return;
      }

      const readableError = formatChatError(error);
      setErrorBanner(readableError);
      setRetryPayload(payload);
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantMessageId
            ? { ...message, text: readableError, state: "error" }
            : message
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!article || !input.trim()) return;

    const question = input.trim();
    setInput("");

    const payload: ArticleChatRequest = {
      article_id: article.id,
      title: article.title,
      summary: article.ai_analysis?.summary ?? "",
      question
    };

    await sendPayload(payload, true);
  };

  const retryLast = async () => {
    if (!retryPayload) return;
    await sendPayload(retryPayload, false);
  };

  if (!isOpen) {
    return null;
  }

  return (
    <aside
      className={`relative flex h-full flex-col overflow-hidden rounded-xl border border-soc-border bg-soc-card shadow-panel ${className ?? ""}`}
      style={{ width }}
    >
      <div
        onMouseDown={(event) => {
          event.preventDefault();
          setIsResizing(true);
        }}
        className="absolute left-0 top-0 z-20 h-full w-1 cursor-col-resize bg-soc-border/70 transition-colors hover:bg-soc-accent"
      />

      <header className="flex items-center justify-between border-b border-soc-border px-4 py-3">
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">AI chat</p>
          <h2 className="line-clamp-1 text-sm font-semibold text-soc-text">
            {article?.title ?? "No article selected"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-soc-border px-2 py-1 text-xs text-soc-text hover:bg-soc-accent-soft"
        >
          Close
        </button>
      </header>

      <div className="border-b border-soc-border bg-soc-bg px-4 py-3">
        <p className="text-xs uppercase tracking-[0.1em] text-soc-muted">Article summary</p>
        <p className="mt-1 text-sm text-soc-text">
          {article?.ai_analysis?.summary ?? "Select an article to begin chat analysis."}
        </p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="text-sm text-soc-muted">
            Ask a question about this article to start contextual analysis.
          </p>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`rounded-lg px-3 py-2 text-sm ${
                message.role === "user"
                  ? "ml-6 bg-soc-accent text-white"
                  : "mr-6 border border-soc-border/70 bg-soc-card text-[rgb(var(--soc-ai-text))]"
              } ${message.state === "loading" ? "animate-pulse" : ""}`}
            >
              {message.role === "assistant" ? (
                <div className="max-w-none text-sm text-[rgb(var(--soc-ai-text))] [&_a]:text-[rgb(var(--soc-ai-text))] [&_a]:underline [&_code]:rounded [&_code]:border [&_code]:border-soc-border/60 [&_code]:bg-transparent [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:mb-2 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-sm [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-soc-border/60 [&_pre]:bg-transparent [&_pre]:p-2 [&_ul]:list-disc [&_ul]:pl-5">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: (props) => <a {...props} target="_blank" rel="noreferrer" />
                    }}
                  >
                    {message.text}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm">{message.text}</p>
              )}
            </div>
          ))
        )}
      </div>

      <footer className="border-t border-soc-border bg-soc-input-bg px-4 py-3">
        <p className="mb-2 text-xs text-soc-muted">
          Messages in this chat: {userMessageCount}
        </p>

        {limitReached && (
          <p className="mb-2 rounded-md border border-soc-high/30 bg-soc-high/10 px-2 py-1 text-xs text-soc-high">
            Upgrade to premium to continue.
          </p>
        )}

        {!limitReached && errorBanner && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-soc-critical/30 bg-soc-critical/10 px-2 py-1 text-xs text-soc-critical">
            <span>{errorBanner}</span>
            {retryPayload && (
              <button
                type="button"
                onClick={() => void retryLast()}
                disabled={loading}
                className="rounded border border-soc-critical/40 px-2 py-0.5 text-[11px] font-medium text-soc-critical hover:bg-soc-critical/15 disabled:opacity-50"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void sendMessage();
              }
            }}
            disabled={!article || loading || limitReached}
            placeholder="Ask about indicators, impact, or mitigation..."
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
          />
          <button
            type="button"
            onClick={() => void sendMessage()}
            disabled={!article || loading || !input.trim() || limitReached}
            className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </footer>
    </aside>
  );
}
