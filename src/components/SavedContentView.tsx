import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  MessageSquare,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, NoteKind, SavedNote } from '../types/app';
import type { WhiteboardScene } from '../types/whiteboard';
import { sanitizeWhiteboardScene } from '../utils/whiteboardEngine';
import { MarkdownView } from './MarkdownView';
import { WhiteboardPlayer } from './WhiteboardPlayer';

interface SavedContentViewProps {
  notes: SavedNote[];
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
}

const FILTER_TABS: Array<{ id: 'all' | NoteKind; label: string }> = [
  { id: 'all', label: 'All Saved' },
  { id: 'note', label: 'Notes' },
  { id: 'explanation', label: 'Explanations' },
  { id: 'whiteboard', label: 'Whiteboards' },
  { id: 'bookmark', label: 'Bookmarks' },
];

export const SavedContentView: React.FC<SavedContentViewProps> = ({
  notes,
  language,
  whiteboardMap,
  onSaveNote,
  onDeleteNote,
  onOpenInTutor,
}) => {
  const [filter, setFilter] = useState<'all' | NoteKind>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [creating, setCreating] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState('General');
  const [draftTopic, setDraftTopic] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftKind, setDraftKind] = useState<NoteKind>('note');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filter !== 'all' && n.kind !== filter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q)
      );
    });
  }, [notes, filter, search]);

  const activeNote = filtered.find((n) => n.id === selectedId) || filtered[0] || null;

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

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftContent.trim()) return;
    setSaving(true);
    try {
      await onSaveNote({
        title: draftTitle.trim(),
        content: draftContent.trim(),
        subject: draftSubject.trim() || 'General',
        topic: draftTopic.trim() || 'Saved Study Item',
        kind: draftKind,
        offlineSaved: true,
      });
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
            Saved Content Vault
          </h1>
          <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Your saved notes, tutor explanations, and replayable whiteboard animations — available offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="pt-btn pt-btn-quiet print:hidden"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="pt-btn pt-btn-primary"
          >
            {creating ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{creating ? 'Cancel' : 'New Note'}</span>
          </button>
        </div>
      </div>

      {/* Create Note Drawer */}
      {creating && (
        <form onSubmit={handleCreateSubmit} className="pt-card p-6 space-y-4">
          <span className="pt-label">Create New Saved Item</span>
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
            placeholder="Write your notes, formulas, or key ideas in Markdown..."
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_TABS.map((t) => {
            const active = filter === t.id;
            const count =
              t.id === 'all' ? notes.length : notes.filter((n) => n.kind === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`gemini-chip ${active ? 'gemini-chip-active' : ''}`}
              >
                <span>{t.label}</span>
                <span className="tabular-nums opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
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
            placeholder="Search saved vault..."
            className="pt-input pt-input-search"
          />
        </div>
      </div>

      {/* Main Split View */}
      {filtered.length === 0 ? (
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
            for offline study.
          </p>
          <button
            type="button"
            onClick={() =>
              onOpenInTutor('How do I find the radius of a circle if diameter is 10 cm?')
            }
            className="pt-btn pt-btn-primary mt-2"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Ask VidyaMitra</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Item List */}
          <div className="lg:col-span-4 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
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
              <div className="pt-card p-6 space-y-5">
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

                  <div className="flex items-center gap-2">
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
