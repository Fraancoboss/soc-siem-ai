import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { ApiRequestError, getMyNewsChatAnswer } from "../../services/api";

type ChatRole = "user" | "assistant";
type MessageState = "done" | "loading" | "error";

interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  state: MessageState;
  model?: string;
  tokensUsed?: number;
}

interface MyNewsChatSidebarProps {
  className?: string;
}

const QUICK_QUESTIONS = [
  "Most relevant threats for me today",
  "Main attack trends right now",
  "What should I patch first?"
];

function createMessageId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatChatError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return "Session expired, please login.";
  }
  if (error instanceof ApiRequestError && error.status === 403 && error.code === "pro_required") {
    return "Pro plan is required for My News AI chat.";
  }
  if (error instanceof ApiRequestError && error.status === 0) {
    return "Network error. Check API availability and try again.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unable to get AI response.";
}

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

export default function MyNewsChatSidebar({ className }: MyNewsChatSidebarProps) {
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
    if (!question || loading) return;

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
        text: "Analyzing your personalized threat feed...",
        state: "loading"
      }
    ]);
    setLoading(true);
    setInput("");

    try {
      const response = await getMyNewsChatAnswer(question);
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                text: response.answer,
                state: "done",
                model: response.model,
                tokensUsed: response.tokens_used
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
        <h2 className="text-sm font-semibold text-soc-text">My News Assistant</h2>
        <p className="mt-1 text-xs text-soc-muted">
          Answers are based on your personalized threat feed.
        </p>
      </header>

      <div className="border-b border-soc-border bg-soc-bg px-4 py-3">
        <p className="mb-2 text-xs uppercase tracking-[0.1em] text-soc-muted">Quick questions</p>
        <div className="flex flex-wrap gap-2">
          {QUICK_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(question)}
              className="rounded-full border border-soc-border px-3 py-1 text-xs text-soc-text hover:bg-soc-accent-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              {question}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="text-sm text-soc-muted">
            Ask about risks, trends, and patch priorities across your full feed.
          </p>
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
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-[11px] text-soc-muted">
                      {message.model ? `model: ${message.model}` : ""}
                      {typeof message.tokensUsed === "number"
                        ? `${message.model ? " · " : ""}${message.tokensUsed} tokens`
                        : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(message.text)}
                      className="rounded-md border border-soc-border px-2 py-1 text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                      title="Read aloud"
                      aria-label="Read answer aloud"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
                        <path d="M3 8.5a1 1 0 0 1 1-1h2.8l3.2-3.1a.75.75 0 0 1 1.27.54v10.2a.75.75 0 0 1-1.27.54L6.8 12.5H4a1 1 0 0 1-1-1v-3z" />
                        <path d="M14.2 7.1a.75.75 0 0 1 1.06 0 4.2 4.2 0 0 1 0 5.8.75.75 0 0 1-1.06-1.06 2.7 2.7 0 0 0 0-3.68.75.75 0 0 1 0-1.06z" />
                        <path d="M16.6 4.9a.75.75 0 0 1 1.06 0 7.2 7.2 0 0 1 0 10.2.75.75 0 1 1-1.06-1.06 5.7 5.7 0 0 0 0-8.08.75.75 0 0 1 0-1.06z" />
                      </svg>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm">{message.text}</p>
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
            disabled={loading}
            placeholder="Ask about your threat feed..."
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
          />
          <button
            type="button"
            onClick={() => void sendQuestion(input)}
            disabled={loading || !input.trim()}
            className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </footer>
    </aside>
  );
}
