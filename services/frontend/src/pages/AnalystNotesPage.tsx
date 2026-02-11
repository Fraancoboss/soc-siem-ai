import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import NoteChatSidebar from "../components/chat/NoteChatSidebar";
import {
  ApiRequestError,
  createNote,
  deleteNote,
  getNoteById,
  getNotes,
  getNotesStats,
  linkArticleToNote,
  unlinkArticleFromNote,
  updateNote
} from "../services/api";
import type { NoteDetail, NoteSummary, NotesStatsResponse } from "../types/api";

type EditorTab = "view" | "edit";

function formatDateTime(raw: string | null | undefined) {
  if (!raw) return "n/a";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString();
}

function parseTags(tagsInput: string) {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const token of tagsInput.split(",")) {
    const normalized = token.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    tags.push(normalized);
  }
  return tags;
}

function toSummary(note: NoteDetail): NoteSummary {
  return {
    id: note.id,
    user_id: note.user_id,
    title: note.title,
    content_markdown: note.content_markdown,
    tags: note.tags,
    linked_article_ids: note.linked_articles.map((article) => article.id),
    created_at: note.created_at,
    updated_at: note.updated_at
  };
}

export default function AnalystNotesPage() {
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [stats, setStats] = useState<NotesStatsResponse>({ top_tags: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNote, setSelectedNote] = useState<NoteDetail | null>(null);
  const [tab, setTab] = useState<EditorTab>("view");
  const [notesLoading, setNotesLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [articleToAttach, setArticleToAttach] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setNotesLoading(true);
      setPageError(null);
      try {
        const [notesResponse, statsResponse] = await Promise.all([
          getNotes(),
          getNotesStats()
        ]);
        if (!active) return;
        setNotes(notesResponse);
        setStats(statsResponse);
        setSelectedId((current) => {
          if (current && notesResponse.some((item) => item.id === current)) {
            return current;
          }
          return notesResponse[0]?.id ?? null;
        });
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          setPageError("Session expired, please login.");
        } else {
          setPageError(error instanceof Error ? error.message : "Failed to load notes");
        }
      } finally {
        if (active) setNotesLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSelectedNote(null);
      setTitle("");
      setContent("");
      setTagsInput("");
      setDetailsError(null);
      return;
    }

    let active = true;
    const loadDetail = async () => {
      setDetailsLoading(true);
      setDetailsError(null);
      try {
        const detail = await getNoteById(selectedId);
        if (!active) return;
        setSelectedNote(detail);
        setTitle(detail.title);
        setContent(detail.content_markdown);
        setTagsInput(detail.tags.join(", "));
      } catch (error) {
        if (!active) return;
        setDetailsError(error instanceof Error ? error.message : "Failed to load selected note");
      } finally {
        if (active) setDetailsLoading(false);
      }
    };
    void loadDetail();

    return () => {
      active = false;
    };
  }, [selectedId]);

  const maxTagCount = useMemo(
    () => Math.max(...stats.top_tags.map((tag) => tag.count), 1),
    [stats.top_tags]
  );

  const refreshStats = async () => {
    const nextStats = await getNotesStats();
    setStats(nextStats);
  };

  const handleCreateNote = async () => {
    setSaving(true);
    setPageError(null);
    try {
      const created = await createNote({
        title: "New note",
        content_markdown: ""
      });
      const createdSummary = toSummary(created);
      setNotes((prev) => [createdSummary, ...prev]);
      setSelectedId(created.id);
      setTab("edit");
      await refreshStats();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Failed to create note");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!selectedId) return;
    setSaving(true);
    setDetailsError(null);
    try {
      const updated = await updateNote(selectedId, {
        title: title.trim() || "Untitled note",
        content_markdown: content,
        tags: parseTags(tagsInput)
      });
      setSelectedNote(updated);
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? toSummary(updated) : item))
      );
      await refreshStats();
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    setSaving(true);
    setDetailsError(null);
    try {
      await deleteNote(selectedId);
      setNotes((prev) => {
        const filtered = prev.filter((item) => item.id !== selectedId);
        setSelectedId(filtered[0]?.id ?? null);
        return filtered;
      });
      await refreshStats();
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : "Failed to delete note");
    } finally {
      setSaving(false);
    }
  };

  const handleAttachArticle = async () => {
    if (!selectedId || !articleToAttach.trim()) return;
    setSaving(true);
    setDetailsError(null);
    try {
      const updated = await linkArticleToNote(selectedId, articleToAttach.trim());
      setSelectedNote(updated);
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? toSummary(updated) : item))
      );
      setArticleToAttach("");
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : "Failed to attach article");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveArticle = async (articleId: string) => {
    if (!selectedId) return;
    setSaving(true);
    setDetailsError(null);
    try {
      const updated = await unlinkArticleFromNote(selectedId, articleId);
      setSelectedNote(updated);
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? toSummary(updated) : item))
      );
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : "Failed to unlink article");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden">
      <section className="rounded-xl border border-soc-border bg-soc-card p-3 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Analyst Notes</p>
            <h1 className="text-xl font-semibold text-soc-text">Your investigation focus</h1>
          </div>
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            disabled={saving}
            className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            New note
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {stats.top_tags.length === 0 ? (
            <p className="text-sm text-soc-muted">No tags yet. Start creating notes.</p>
          ) : (
            stats.top_tags.map((tag) => (
              <div key={tag.name} className="rounded-lg border border-soc-border bg-soc-bg p-2">
                <p className="truncate text-xs uppercase tracking-[0.08em] text-soc-muted">{tag.name}</p>
                <div className="mt-2 h-2 rounded-full bg-soc-accent-soft">
                  <div
                    className="h-2 rounded-full bg-soc-accent"
                    style={{ width: `${(tag.count / maxTagCount) * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-sm font-semibold text-soc-text">{tag.count}</p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="grid min-h-0 grid-cols-1 gap-3 overflow-hidden xl:grid-cols-[280px_minmax(0,1fr)_360px]">
        <aside className="min-h-0 overflow-hidden rounded-xl border border-soc-border bg-soc-card shadow-panel">
          <div className="border-b border-soc-border px-3 py-2">
            <p className="text-xs uppercase tracking-[0.1em] text-soc-muted">Notes list</p>
          </div>
          <div className="h-full overflow-y-auto px-2 py-2">
            {notesLoading ? (
              <p className="px-2 py-1 text-sm text-soc-muted">Loading notes...</p>
            ) : notes.length === 0 ? (
              <p className="px-2 py-1 text-sm text-soc-muted">No notes created yet.</p>
            ) : (
              <div className="space-y-1">
                {notes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
                    className={`w-full rounded-md border px-2 py-2 text-left ${
                      selectedId === note.id
                        ? "border-soc-accent bg-soc-accent-soft/40"
                        : "border-transparent hover:border-soc-border hover:bg-soc-bg"
                    }`}
                  >
                    <p className="line-clamp-1 text-sm font-medium text-soc-text">{note.title}</p>
                    <p className="mt-1 text-xs text-soc-muted">
                      {formatDateTime(note.updated_at)}
                    </p>
                  </button>
                ))}
              </div>
            )}
            {pageError && (
              <p className="mt-2 rounded-md border border-soc-critical/20 bg-soc-critical/10 px-2 py-1 text-xs text-soc-critical">
                {pageError}
              </p>
            )}
          </div>
        </aside>

        <section className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-2 overflow-hidden rounded-xl border border-soc-border bg-soc-card p-3 shadow-panel">
          <div className="grid gap-2 md:grid-cols-2">
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Note title"
              disabled={!selectedId || detailsLoading}
              className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
            />
            <input
              value={tagsInput}
              onChange={(event) => setTagsInput(event.target.value)}
              placeholder="Tags (comma separated)"
              disabled={!selectedId || detailsLoading}
              className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab("view")}
              className={`rounded-md px-3 py-1.5 text-sm ${
                tab === "view"
                  ? "bg-soc-accent text-white"
                  : "border border-soc-border text-soc-text hover:bg-soc-accent-soft"
              }`}
            >
              View
            </button>
            <button
              type="button"
              onClick={() => setTab("edit")}
              className={`rounded-md px-3 py-1.5 text-sm ${
                tab === "edit"
                  ? "bg-soc-accent text-white"
                  : "border border-soc-border text-soc-text hover:bg-soc-accent-soft"
              }`}
            >
              Edit
            </button>
          </div>

          <div className="min-h-0 overflow-hidden rounded-lg border border-soc-border bg-soc-bg p-2">
            {!selectedId ? (
              <p className="text-sm text-soc-muted">Select or create a note.</p>
            ) : detailsLoading ? (
              <p className="text-sm text-soc-muted">Loading note...</p>
            ) : tab === "edit" ? (
              <textarea
                value={content}
                onChange={(event) => setContent(event.target.value)}
                className="h-full min-h-0 w-full resize-none rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
              />
            ) : (
              <div className="h-full overflow-y-auto pr-1 text-sm text-soc-text">
                <div className="max-w-none [&_a]:text-soc-accent [&_a]:underline [&_code]:rounded [&_code]:border [&_code]:border-soc-border/60 [&_code]:bg-soc-card [&_code]:px-1 [&_code]:py-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-soc-border/60 [&_pre]:bg-soc-card [&_pre]:p-2 [&_ul]:list-disc [&_ul]:pl-5">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {content || "No note content yet."}
                  </ReactMarkdown>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={articleToAttach}
                onChange={(event) => setArticleToAttach(event.target.value)}
                placeholder="Article UUID to attach"
                disabled={!selectedId || saving}
                className="min-w-[220px] flex-1 rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 disabled:cursor-not-allowed disabled:bg-soc-accent-soft/40"
              />
              <button
                type="button"
                onClick={() => void handleAttachArticle()}
                disabled={!selectedId || !articleToAttach.trim() || saving}
                className="rounded-md border border-soc-border px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft disabled:opacity-50"
              >
                Attach to note
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!selectedId || saving}
                className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={!selectedId || saving}
                className="rounded-md border border-soc-critical/40 px-3 py-2 text-sm text-soc-critical hover:bg-soc-critical/10 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
            <div className="max-h-28 overflow-y-auto rounded-lg border border-soc-border bg-soc-bg px-2 py-2">
              <p className="mb-1 text-xs uppercase tracking-[0.08em] text-soc-muted">
                Linked articles
              </p>
              {!selectedNote || selectedNote.linked_articles.length === 0 ? (
                <p className="text-sm text-soc-muted">No linked articles.</p>
              ) : (
                <div className="space-y-1">
                  {selectedNote.linked_articles.map((article) => (
                    <div key={article.id} className="flex items-center justify-between gap-2">
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noreferrer"
                        className="truncate text-sm text-soc-text hover:underline"
                      >
                        {article.title}
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleRemoveArticle(article.id)}
                        className="rounded border border-soc-border px-2 py-0.5 text-xs text-soc-muted hover:bg-soc-accent-soft"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {detailsError && (
              <p className="rounded-md border border-soc-critical/20 bg-soc-critical/10 px-2 py-1 text-xs text-soc-critical">
                {detailsError}
              </p>
            )}
          </div>
        </section>

        <div className="min-h-0">
          <NoteChatSidebar noteId={selectedId} className="h-full" />
        </div>
      </section>
    </div>
  );
}
