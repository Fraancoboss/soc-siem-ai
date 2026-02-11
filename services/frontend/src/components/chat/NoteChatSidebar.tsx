import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { ApiRequestError, chatAboutNote } from "../../services/api";

type ChatRole = "user" | "assistant";
type MessageState = "done" | "loading" | "error";

interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  state: MessageState;
  model?: string;
  tokens?: number;
}

interface NoteChatSidebarProps {
  noteId: string | null;
  className?: string;
}

const QUICK_ACTIONS = [
  "Summarize this note",
  "Extract IoCs",
  "Generate executive summary"
];

function createMessageId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatChatError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return "Session expired, please login.";
  }
  if (error instanceof ApiRequestError && error.status === 404) {
    return "Note not found.";
  }
  if (error instanceof ApiRequestError && error.status === 0) {
    return "Network error. Check API availability and try again.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unable to get AI response.";
}

export default function NoteChatSidebar({ noteId, className }: NoteChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const userMessageCount = useMemo(
    () => messages.filter((message) => message.role === "user").length,
    [messages]
  );

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading || !noteId) return;

    const assistantMessageId = createMessageId();
    setErrorBanner(null);
    setMessages((prev) => [
      ...prev,
      {
        id: createMessageId(),
        role: "user",
        text: question,
        state: "done"
      },
      {
        id: assistantMessageId,
        role: "assistant",
        text: "Analyzing note context...",
        state: "loading"
      }
    ]);
    setLoading(true);
    setInput("");

    try {
      const response = await chatAboutNote(noteId, question);
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                text: response.answer,
                state: "done",
                model: response.model,
                tokens: response.tokens
              }
            : message
        )
      );
    } catch (error) {
      const readableError = formatChatError(error);
      setErrorBanner(readableError);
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

  return (
    <aside
      className={`flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-soc-border bg-soc-card shadow-panel ${className ?? ""}`}
    >
      <header className="border-b border-soc-border px-4 py-3">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">AI chat</p>
        <h2 className="text-sm font-semibold text-soc-text">Note Assistant</h2>
      </header>

      <div className="border-b border-soc-border bg-soc-bg px-4 py-3">
        <p className="mb-2 text-xs uppercase tracking-[0.1em] text-soc-muted">Quick actions</p>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action}
              type="button"
              disabled={loading || !noteId}
              onClick={() => void sendQuestion(action)}
              className="rounded-full border border-soc-border px-3 py-1 text-xs text-soc-text hover:bg-soc-accent-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              {action}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!noteId ? (
          <p className="text-sm text-soc-muted">Select a note to start chatting.</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-soc-muted">Ask about this note investigation context.</p>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`rounded-lg px-3 py-2 text-sm ${
                message.role === "user"
                  ? "ml-4 bg-soc-accent text-white"
                  : "mr-4 border border-soc-border/70 bg-soc-card text-[rgb(var(--soc-ai-text))]"
              } ${message.state === "loading" ? "animate-pulse" : ""}`}
            >
              {message.role === "assistant" ? (
                <div>
                  <div className="max-w-none text-sm text-[rgb(var(--soc-ai-text))] [&_a]:text-[rgb(var(--soc-ai-text))] [&_a]:underline [&_code]:rounded [&_code]:border [&_code]:border-soc-border/60 [&_code]:bg-transparent [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-soc-border/60 [&_pre]:bg-transparent [&_pre]:p-2 [&_ul]:list-disc [&_ul]:pl-5">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: (props) => <a {...props} target="_blank" rel="noreferrer" />
                      }}
                    >
                      {message.text}
                    </ReactMarkdown>
                  </div>
                  <p className="mt-2 text-[11px] text-soc-muted">
                    {message.model ? `model: ${message.model}` : ""}
                    {typeof message.tokens === "number"
                      ? `${message.model ? " · " : ""}${message.tokens} tokens`
                      : ""}
                  </p>
                </div>
              ) : (
                <p className="whitespace-pre-wrap">{message.text}</p>
              )}
            </div>
          ))
        )}
      </div>

      <footer className="border-t border-soc-border bg-soc-input-bg px-4 py-3">
        <p className="mb-2 text-xs text-soc-muted">Messages in this chat: {userMessageCount}</p>
        {errorBanner && (
          <p className="mb-2 rounded-md border border-soc-critical/30 bg-soc-critical/10 px-2 py-1 text-xs text-soc-critical">
            {errorBanner}
          </p>
        )}
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void sendQuestion(input);
              }
            }}
            disabled={loading || !noteId}
            placeholder="Ask about this note..."
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
          />
          <button
            type="button"
            onClick={() => void sendQuestion(input)}
            disabled={loading || !input.trim() || !noteId}
            className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </footer>
    </aside>
  );
}
