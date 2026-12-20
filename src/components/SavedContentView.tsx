import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  History,
  MessageSquare,
  Pencil,
  Plus,
  Printer,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, Language, NoteKind, SavedNote } from '../types/app';
import type { WhiteboardScene } from '../types/whiteboard';
import { sanitizeWhiteboardScene } from '../utils/whiteboardEngine';
import { MarkdownView } from './MarkdownView';
import { WhiteboardPlayer } from './WhiteboardPlayer';

interface SavedContentViewProps {
  notes: SavedNote[];
  conversations: Conversation[];
  language: Language;
  whiteboardMap: Record<string, string>;
  onSaveNote: (note: {
    id?: string;
    title: string;
    content: string;
    subject: string;
    topic: string;
    kind: NoteKind;
    offlineSaved: boolean;
  }) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onOpenInTutor: (prompt: string) => void;
  onSelectConversation: (convId: string) => void;
  onToggleStarConversation: (convId: string) => void;
}

type VaultFilter = 'all' | 'doubts' | NoteKind;

const FILTER_TABS: Array<{ id: VaultFilter; label: string }> = [
  { id: 'all', label: 'All Saved' },
  { id: 'doubts', label: 'Doubt History' },
  { id: 'bookmark', label: 'Bookmarks' },
  { id: 'explanation', label: 'Explanations' },
  { id: 'whiteboard', label: 'Whiteboards' },
  { id: 'note', label: 'Notes' },
];

export const SavedContentView: React.FC<SavedContentViewProps> = ({
  notes,
  conversations,
  language,
  whiteboardMap,
  onSaveNote,
  onDeleteNote,
  onOpenInTutor,
  onSelectConversation,
  onToggleStarConversation,
}) => {
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [starredOnly, setStarredOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    conversations[0]?.id ?? null
  );
  const [creating, setCreating] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState('General');
  const [draftTopic, setDraftTopic] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftKind, setDraftKind] = useState<NoteKind>('note');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filter !== 'all' && filter !== 'doubts' && n.kind !== filter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q)
      );
    });
  }, [notes, filter, search]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...conversations]
      .filter((c) => {
        if (starredOnly && !c.starred) return false;
        if (!q) return true;
        const inHeader =
          c.title.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          (c.topic || '').toLowerCase().includes(q) ||
          c.lastMessage.toLowerCase().includes(q);
        if (inHeader) return true;
        return c.messages.some((m) => m.content.toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.starred)) - Number(Boolean(a.starred)) ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }, [conversations, search, starredOnly]);

  const activeNote = filtered.find((n) => n.id === selectedId) || filtered[0] || null;
  const activeConv =
    filteredConversations.find((c) => c.id === selectedConvId) ||
    filteredConversations[0] ||
    null;

  const activeWhiteboard: WhiteboardScene | null = useMemo(() => {
    if (!activeNote) return null;
    const raw = activeNote.whiteboardJson || whiteboardMap[activeNote.id];
    if (!raw) return null;
    try {
      return sanitizeWhiteboardScene(JSON.parse(raw));
    } catch {
      return null;
    }
  }, [activeNote, whiteboardMap]);

  const openEditNote = (item: SavedNote) => {
    setEditingNoteId(item.id);
    setDraftTitle(item.title);
    setDraftSubject(item.subject);
    setDraftTopic(item.topic);
    setDraftContent(item.content);
    setDraftKind(item.kind);
    setCreating(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftContent.trim()) return;
    setSaving(true);
    try {
      await onSaveNote({
        id: editingNoteId || undefined,
        title: draftTitle.trim(),
        content: draftContent.trim(),
        subject: draftSubject.trim() || 'General',
        topic: draftTopic.trim() || 'Saved Study Item',
        kind: draftKind,
        offlineSaved: true,
      });
      setEditingNoteId(null);
      setDraftTitle('');
      setDraftContent('');
      setDraftTopic('');
      setCreating(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="pt-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Saved Vault &amp; Doubt History
          </h1>
          <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Search across past doubts, starred bookmarks, saved explanations, and offline whiteboard animations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="pt-btn pt-btn-quiet print:hidden"
          >
            <Printer className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (creating) {
                setCreating(false);
                setEditingNoteId(null);
              } else {
                setEditingNoteId(null);
                setDraftTitle('');
                setDraftContent('');
                setDraftTopic('');
                setCreating(true);
              }
            }}
            className="pt-btn pt-btn-primary print:hidden"
          >
            {creating ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{creating ? 'Cancel' : 'Add Own Note'}</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Note Drawer */}
      {creating && (
        <form onSubmit={handleCreateSubmit} className="pt-card p-6 space-y-4 print:hidden">
          <span className="pt-label">
            {editingNoteId ? 'Edit Saved Item' : 'Create New Saved Item'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Note title..."
              className="pt-input sm:col-span-2"
              required
            />
            <select
              value={draftKind}
              onChange={(e) => setDraftKind(e.target.value as NoteKind)}
              className="pt-input"
            >
              <option value="note">Note</option>
              <option value="explanation">Explanation</option>
              <option value="bookmark">Bookmark</option>
              <option value="flashcard">Flashcard</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={draftSubject}
              onChange={(e) => setDraftSubject(e.target.value)}
              placeholder="Subject (e.g., Geometry, Physics)"
              className="pt-input"
            />
            <input
              type="text"
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
              placeholder="Topic tag"
              className="pt-input"
            />
          </div>
          <textarea
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            placeholder="Write your notes, formulas ($E = mc^2$), or key ideas in Markdown..."
            rows={5}
            className="pt-input resize-y"
            required
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="pt-btn pt-btn-quiet">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="pt-btn pt-btn-primary">
              {saving ? 'Saving...' : 'Save to Vault'}
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_TABS.map((t) => {
            const active = filter === t.id;
            const count =
              t.id === 'all'
                ? notes.length
                : t.id === 'doubts'
                  ? conversations.length
                  : notes.filter((n) => n.kind === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`gemini-chip ${active ? 'gemini-chip-active' : ''}`}
              >
                {t.id === 'doubts' && <History className="w-3.5 h-3.5" />}
                <span>{t.label}</span>
                <span className="tabular-nums opacity-75">({count})</span>
              </button>
            );
          })}

          {filter === 'doubts' && (
            <button
              type="button"
              onClick={() => setStarredOnly((v) => !v)}
              className={`gemini-chip ${starredOnly ? 'gemini-chip-active' : ''}`}
            >
              <Star className={`w-3.5 h-3.5 ${starredOnly ? 'fill-current' : ''}`} />
              <span>Starred Only</span>
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-80">
          <span
            className="pointer-events-none absolute inset-y-0 left-0 w-10 flex items-center justify-center"
            style={{ color: 'var(--text-muted)' }}
          >
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              filter === 'doubts'
                ? 'Search past doubts, subjects, formulas...'
                : 'Search saved vault & bookmarks...'
            }
            className="pt-input pt-input-search"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute inset-y-0 right-2 my-auto w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ================= DOUBT HISTORY & STARRED DOUBTS VIEW ================= */}
      {filter === 'doubts' ? (
        filteredConversations.length === 0 ? (
          <div className="pt-card p-12 text-center space-y-3">
            <span
              className="w-12 h-12 rounded-full inline-flex items-center justify-center mx-auto"
              style={{ background: 'var(--selected)', color: 'var(--accent)' }}
            >
              <History className="w-6 h-6" />
            </span>
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              {search || starredOnly ? 'No matching doubts found' : 'No doubt history yet'}
            </h2>
            <p className="text-[13.5px] max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
              Every question you ask in VidyaMitra Chat is automatically indexed by subject and topic so you can search or star it anytime.
            </p>
            <button
              type="button"
              onClick={() => onOpenInTutor('Solve x^2 - 5x + 6 = 0 step by step')}
              className="pt-btn pt-btn-primary mt-2"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask a Doubt</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-2.5 max-h-[680px] overflow-y-auto pr-1 print:hidden">
              {filteredConversations.map((conv) => {
                const active = activeConv?.id === conv.id;
                return (
                  <div
                    key={conv.id}
                    onClick={() => setSelectedConvId(conv.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedConvId(conv.id);
                      }
                    }}
                    className="w-full text-left p-4 rounded-2xl cursor-pointer transition-colors"
                    style={{
                      background: active ? 'var(--selected)' : 'var(--card)',
                      border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="pt-badge">{conv.subject}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {conv.updatedAt.slice(0, 10)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStarConversation(conv.id);
                          }}
                          aria-label={conv.starred ? 'Remove star' : 'Star doubt'}
                          title={conv.starred ? 'Starred doubt' : 'Star this doubt'}
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
                          style={{ color: conv.starred ? 'var(--gold)' : 'var(--text-muted)' }}
                        >
                          <Star className={`w-3.5 h-3.5 ${conv.starred ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                    <h3
                      className="text-sm font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {conv.title}
                    </h3>
                    <p
                      className="text-xs line-clamp-2 mt-1"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {conv.lastMessage.replace(/[#*`$]/g, '').slice(0, 120)}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-8">
              {activeConv && (
                <div className="pt-card p-6 space-y-5 vm-print-sheet">
                  <div
                    className="flex flex-wrap items-start justify-between gap-3 pb-4"
                    style={{ borderBottom: '1px solid var(--border)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="pt-badge" style={{ color: 'var(--accent)' }}>
                          {activeConv.subject}
                        </span>
                        {activeConv.topic && <span className="pt-badge">{activeConv.topic}</span>}
                        <span className="pt-badge">{activeConv.language.toUpperCase()}</span>
                      </div>
                      <h2
                        className="text-xl font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {activeConv.title}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => onToggleStarConversation(activeConv.id)}
                        className="gemini-chip h-8 px-3 text-xs"
                        style={{ color: activeConv.starred ? 'var(--gold)' : undefined }}
                      >
                        <Star className={`w-3.5 h-3.5 ${activeConv.starred ? 'fill-current' : ''}`} />
                        <span>{activeConv.starred ? 'Starred' : 'Star'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(activeConv.id)}
                        className="pt-btn pt-btn-primary text-xs"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Resume Chat</span>
                      </button>
                    </div>
                  </div>

                  {activeConv.messages.length === 0 ? (
                    <div
                      className="p-5 rounded-2xl space-y-3"
                      style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
                    >
                      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                        {activeConv.lastMessage}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectConversation(activeConv.id)}
                        className="pt-btn pt-btn-quiet text-xs"
                      >
                        Load Full Conversation
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3.5 max-h-[540px] overflow-y-auto pr-1">
                      {activeConv.messages.map((m) => (
                        <div
                          key={m.id}
                          className="p-4 rounded-2xl space-y-1.5"
                          style={{
                            background: m.role === 'user' ? 'var(--panel)' : 'var(--page)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <div
                            className="text-[11px] font-semibold uppercase tracking-wide"
                            style={{
                              color: m.role === 'user' ? 'var(--accent)' : 'var(--success)',
                            }}
                          >
                            {m.role === 'user' ? 'Your Question' : 'VidyaMitra Solution'}
                          </div>
                          <MarkdownView content={m.content} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="pt-card p-12 text-center space-y-3">
          <span
            className="w-12 h-12 rounded-full inline-flex items-center justify-center mx-auto"
            style={{ background: 'var(--selected)', color: 'var(--accent)' }}
          >
            <Bookmark className="w-6 h-6" />
          </span>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            No saved items yet
          </h2>
          <p className="text-[13.5px] max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
            Click the bookmark icon on any AI explanation or whiteboard animation in Chat to save it
            for offline study, or switch to Doubt History to search past chats.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            {conversations.length > 0 && (
              <button
                type="button"
                onClick={() => setFilter('doubts')}
                className="pt-btn pt-btn-quiet"
              >
                <History className="w-4 h-4" />
                <span>Search Past Doubts ({conversations.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenInTutor('How do I find the radius of a circle if diameter is 10 cm?')
              }
              className="pt-btn pt-btn-primary"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask VidyaMitra</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Item List */}
          <div className="lg:col-span-4 space-y-2.5 max-h-[680px] overflow-y-auto pr-1 print:hidden">
            {filtered.map((item) => {
              const active = activeNote?.id === item.id;
              const isWb = item.kind === 'whiteboard' || Boolean(whiteboardMap[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className="w-full text-left p-4 rounded-2xl cursor-pointer transition-colors block"
                  style={{
                    background: active ? 'var(--selected)' : 'var(--card)',
                    border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="pt-badge capitalize">
                      {isWb ? 'Whiteboard' : item.kind}
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {item.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <h3
                    className="text-sm font-semibold truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {item.title}
                  </h3>
                  <p
                    className="text-xs line-clamp-2 mt-1"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {item.content.replace(/[#*`]/g, '').slice(0, 120)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Reading / Whiteboard Replay Pane */}
          <div className="lg:col-span-8">
            {activeNote && (
              <div className="pt-card p-6 space-y-5 vm-print-sheet">
                <div
                  className="flex flex-wrap items-start justify-between gap-3 pb-4"
                  style={{ borderBottom: '1px solid var(--border)' }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="pt-badge" style={{ color: 'var(--accent)' }}>
                        {activeNote.subject}
                      </span>
                      <span className="pt-badge">{activeNote.language.toUpperCase()}</span>
                      {activeNote.offlineSaved && (
                        <span className="pt-badge" style={{ color: 'var(--success)' }}>
                          Offline Ready
                        </span>
                      )}
                    </div>
                    <h2
                      className="text-xl font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {activeNote.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => openEditNote(activeNote)}
                      className="pt-btn pt-btn-quiet text-xs"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInTutor(`Explain more about: ${activeNote.title}`)}
                      className="pt-btn pt-btn-quiet text-xs"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Continue in Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteNote(activeNote.id)}
                      className="gemini-icon-btn gemini-icon-btn-sm"
                      style={{ color: 'var(--danger)' }}
                      aria-label="Delete saved item"
                      title="Delete saved item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {activeWhiteboard && (
                  <WhiteboardPlayer
                    scene={activeWhiteboard}
                    language={language}
                    autoPlay={false}
                    compact
                  />
                )}

                <div
                  className="p-5 rounded-2xl"
                  style={{ background: 'var(--page)', border: '1px solid var(--border)' }}
                >
                  <MarkdownView content={activeNote.content} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
