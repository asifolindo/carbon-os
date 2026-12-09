import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Code2,
  Edit3,
  ExternalLink,
  HelpCircle,
  History,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  CodeSnippetDto,
  DoubtRecordDto,
  DoubtStatus,
  LearningChangelogDto,
  ResourceCategory,
  ResourceDto,
} from '../types/api';
import { formatDateTimeShort } from '../utils/formatters';
import { CodeBlockCard, EmptyState, Modal } from '../components/ui/Primitives';

const LANGUAGES = ['csharp', 'sql', 'typescript', 'javascript', 'tsx', 'html', 'css', 'json', 'bash'];
const RESOURCE_TYPES: ResourceCategory[] = [
  'OfficialDocs',
  'YouTubeVideo',
  'Article',
  'Website',
  'GitHubRepo',
  'Course',
  'PdfDocument',
  'Other',
];

export const LibraryPage: React.FC = () => {
  const { topics, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as 'resources' | 'snippets' | 'doubts' | 'changelog') || 'resources';
  const [tab, setTab] = useState<'resources' | 'snippets' | 'doubts' | 'changelog'>(initialTab);

  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [snippets, setSnippets] = useState<CodeSnippetDto[]>([]);
  const [doubts, setDoubts] = useState<DoubtRecordDto[]>([]);
  const [changelog, setChangelog] = useState<LearningChangelogDto[]>([]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');

  // Resource Modal
  const [resModalOpen, setResModalOpen] = useState(false);
  const [editingRes, setEditingRes] = useState<ResourceDto | null>(null);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resType, setResType] = useState<ResourceCategory>('OfficialDocs');
  const [resTags, setResTags] = useState('');
  const [resBookmarked, setResBookmarked] = useState(true);
  const [resTopicIds, setResTopicIds] = useState<number[]>([]);

  // Snippet Modal
  const [snipModalOpen, setSnipModalOpen] = useState(false);
  const [editingSnip, setEditingSnip] = useState<CodeSnippetDto | null>(null);
  const [snipTitle, setSnipTitle] = useState('');
  const [snipDesc, setSnipDesc] = useState('');
  const [snipLang, setSnipLang] = useState('csharp');
  const [snipCode, setSnipCode] = useState('');
  const [snipTags, setSnipTags] = useState('');
  const [snipTopicIds, setSnipTopicIds] = useState<number[]>([]);

  // Doubt Modal
  const [doubtModalOpen, setDoubtModalOpen] = useState(false);
  const [editingDoubt, setEditingDoubt] = useState<DoubtRecordDto | null>(null);
  const [doubtQuestion, setDoubtQuestion] = useState('');
  const [doubtTopicId, setDoubtTopicId] = useState<number | ''>('');
  const [doubtDesc, setDoubtDesc] = useState('');
  const [doubtAttempts, setDoubtAttempts] = useState('');
  const [doubtSolutions, setDoubtSolutions] = useState('');
  const [doubtFinal, setDoubtFinal] = useState('');
  const [doubtStatus, setDoubtStatus] = useState<DoubtStatus>('Open');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'resources' || t === 'snippets' || t === 'doubts' || t === 'changelog') {
      setTab(t);
    }
  }, [searchParams]);

  const loadAll = async () => {
    try {
      const [r, s, d, c] = await Promise.all([
        api.getResources({
          resourceType: tab === 'resources' && typeFilter ? typeFilter : undefined,
          topicId: topicFilter ? Number(topicFilter) : undefined,
          search: search || undefined,
        }),
        api.getSnippets({
          language: tab === 'snippets' && typeFilter ? typeFilter : undefined,
          topicId: topicFilter ? Number(topicFilter) : undefined,
          search: search || undefined,
        }),
        api.getDoubts({
          status: tab === 'doubts' && typeFilter ? typeFilter : undefined,
          topicId: topicFilter ? Number(topicFilter) : undefined,
        }),
        api.getChangelog(tab === 'changelog' && typeFilter ? typeFilter : undefined),
      ]);
      setResources(r);
      setSnippets(s);
      setDoubts(d);
      setChangelog(c);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, [dataVersion, tab, search, typeFilter, topicFilter]);

  const switchTab = (next: 'resources' | 'snippets' | 'doubts' | 'changelog') => {
    setTab(next);
    setTypeFilter('');
    setSearchParams({ tab: next });
  };

  // Resource handlers
  const openResModal = (r?: ResourceDto) => {
    if (r) {
      setEditingRes(r);
      setResTitle(r.title);
      setResUrl(r.urlOrReference);
      setResDesc(r.description);
      setResType(r.resourceType);
      setResTags(r.tags.join(', '));
      setResBookmarked(r.isBookmarked);
      setResTopicIds(r.topics.map((t) => t.topicId));
    } else {
      setEditingRes(null);
      setResTitle('');
      setResUrl('https://');
      setResDesc('');
      setResType('OfficialDocs');
      setResTags('');
      setResBookmarked(true);
      setResTopicIds([]);
    }
    setResModalOpen(true);
  };

  const saveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: resTitle,
      urlOrReference: resUrl,
      description: resDesc,
      resourceType: resType,
      tags: resTags.split(',').map((t) => t.trim()).filter(Boolean),
      isBookmarked: resBookmarked,
      topicIds: resTopicIds,
    };
    try {
      if (editingRes) await api.updateResource(editingRes.id, payload);
      else await api.createResource(payload);
      setResModalOpen(false);
      notify('Saved resource.');
      await loadAll();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  // Snippet handlers
  const openSnipModal = (s?: CodeSnippetDto) => {
    if (s) {
      setEditingSnip(s);
      setSnipTitle(s.title);
      setSnipDesc(s.description);
      setSnipLang(s.language);
      setSnipCode(s.code);
      setSnipTags(s.tags.join(', '));
      setSnipTopicIds(s.topics.map((t) => t.topicId));
    } else {
      setEditingSnip(null);
      setSnipTitle('');
      setSnipDesc('');
      setSnipLang('csharp');
      setSnipCode('');
      setSnipTags('');
      setSnipTopicIds([]);
    }
    setSnipModalOpen(true);
  };

  const saveSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: snipTitle,
      description: snipDesc,
      language: snipLang,
      code: snipCode,
      tags: snipTags.split(',').map((t) => t.trim()).filter(Boolean),
      topicIds: snipTopicIds,
    };
    try {
      if (editingSnip) await api.updateSnippet(editingSnip.id, payload);
      else await api.createSnippet(payload);
      setSnipModalOpen(false);
      notify('Saved code snippet.');
      await loadAll();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  // Doubt handlers
  const openDoubtModal = (d?: DoubtRecordDto) => {
    if (d) {
      setEditingDoubt(d);
      setDoubtQuestion(d.question);
      setDoubtTopicId(d.topicId ?? '');
      setDoubtDesc(d.description);
      setDoubtAttempts(d.attempts);
      setDoubtSolutions(d.possibleSolutions);
      setDoubtFinal(d.finalExplanation);
      setDoubtStatus(d.status);
    } else {
      setEditingDoubt(null);
      setDoubtQuestion('');
      setDoubtTopicId(topics[0]?.id ?? '');
      setDoubtDesc('');
      setDoubtAttempts('');
      setDoubtSolutions('');
      setDoubtFinal('');
      setDoubtStatus('Open');
    }
    setDoubtModalOpen(true);
  };

  const saveDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      topicId: doubtTopicId === '' ? null : Number(doubtTopicId),
      question: doubtQuestion,
      description: doubtDesc,
      attempts: doubtAttempts,
      possibleSolutions: doubtSolutions,
      finalExplanation: doubtFinal,
      relatedResourceIds: [],
      status: doubtStatus,
    };
    try {
      if (editingDoubt) await api.updateDoubt(editingDoubt.id, payload);
      else await api.createDoubt(payload);
      setDoubtModalOpen(false);
      notify('Saved doubt tracker entry.');
      await Promise.all([refreshCoreData(), loadAll()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Resource & Knowledge Library</h1>
          <p className="page-subtitle">
            Centralized engineering references, reusable syntax-highlighted code snippets, unresolved doubt tracker, and
            chronological learning changelog.
          </p>
        </div>

        <div className="flex-row flex-wrap">
          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${tab === 'resources' ? 'active' : ''}`}
              onClick={() => switchTab('resources')}
            >
              <Link2 size={14} /> Resources ({resources.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'snippets' ? 'active' : ''}`}
              onClick={() => switchTab('snippets')}
            >
              <Code2 size={14} /> Snippets ({snippets.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'doubts' ? 'active' : ''}`}
              onClick={() => switchTab('doubts')}
            >
              <HelpCircle size={14} /> Doubts ({doubts.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'changelog' ? 'active' : ''}`}
              onClick={() => switchTab('changelog')}
            >
              <History size={14} /> Changelog ({changelog.length})
            </button>
          </div>

          {tab === 'resources' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openResModal()}>
              <Plus size={15} /> Save Resource
            </button>
          )}
          {tab === 'snippets' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openSnipModal()}>
              <Plus size={15} /> Add Code Snippet
            </button>
          )}
          {tab === 'doubts' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openDoubtModal()}>
              <Plus size={15} /> Log Doubt / Question
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card" style={{ padding: 14 }}>
        <div className="filter-toolbar" style={{ marginBottom: 0 }}>
          {tab !== 'changelog' && (
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="Search titles, tags, code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}

          {tab === 'resources' && (
            <select className="select" style={{ maxWidth: 200 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Resource Types</option>
              {RESOURCE_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          )}

          {tab === 'snippets' && (
            <select className="select" style={{ maxWidth: 180 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Languages</option>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l.toUpperCase()}
                </option>
              ))}
            </select>
          )}

          {tab === 'doubts' && (
            <select className="select" style={{ maxWidth: 180 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All States</option>
              <option value="Open">Open</option>
              <option value="Investigating">Investigating</option>
              <option value="Resolved">Resolved</option>
            </select>
          )}

          {tab !== 'changelog' && (
            <select className="select" style={{ maxWidth: 230 }} value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)}>
              <option value="">All Topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: RESOURCES */}
      {tab === 'resources' &&
        (resources.length === 0 ? (
          <EmptyState title="No saved resources" description="Save official docs, courses, GitHub repos, or articles." />
        ) : (
          <div className="grid-2">
            {resources.map((r) => (
              <div key={r.id} className="glass-card stack-sm">
                <div className="flex-between">
                  <span className="badge">{r.resourceType}</span>
                  <div className="flex-row">
                    {r.isBookmarked && <Bookmark size={14} style={{ color: 'var(--accent)' }} />}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openResModal(r)}>
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteResource(r.id);
                        await loadAll();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <a
                  href={r.urlOrReference}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontWeight: 700, fontSize: 16, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {r.title} <ExternalLink size={14} />
                </a>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{r.description}</p>
                <div className="flex-row flex-wrap" style={{ marginTop: 4 }}>
                  {r.topics.map((t) => (
                    <button
                      key={t.topicId}
                      type="button"
                      className="badge"
                      style={{ cursor: 'pointer', color: 'var(--accent)' }}
                      onClick={() => setInspectedTopicId(t.topicId)}
                    >
                      {t.topicName}
                    </button>
                  ))}
                  {r.tags.map((tg) => (
                    <span key={tg} className="badge">
                      #{tg}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* TAB 2: CODE SNIPPETS */}
      {tab === 'snippets' &&
        (snippets.length === 0 ? (
          <EmptyState title="No code snippets saved" description="Store reusable C#, SQL, TypeScript, or React patterns." />
        ) : (
          <div className="grid-2">
            {snippets.map((s) => (
              <div key={s.id} className="glass-card stack-sm">
                <div className="flex-between">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{s.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{s.description}</div>
                  </div>
                  <div className="flex-row">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openSnipModal(s)}>
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteSnippet(s.id);
                        await loadAll();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <CodeBlockCard code={s.code} language={s.language} />
                <div className="flex-row flex-wrap">
                  {s.topics.map((t) => (
                    <button
                      key={t.topicId}
                      type="button"
                      className="badge"
                      style={{ cursor: 'pointer', color: 'var(--accent)' }}
                      onClick={() => setInspectedTopicId(t.topicId)}
                    >
                      {t.topicName}
                    </button>
                  ))}
                  {s.tags.map((tg) => (
                    <span key={tg} className="badge">
                      #{tg}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* TAB 3: DOUBT TRACKER */}
      {tab === 'doubts' &&
        (doubts.length === 0 ? (
          <EmptyState
            title="No unresolved doubts"
            description="Record open technical questions, hypotheses, and verified final explanations."
          />
        ) : (
          <div className="stack-md">
            {doubts.map((d) => (
              <div key={d.id} className="glass-card stack-sm">
                <div className="flex-between flex-wrap">
                  <div className="flex-row flex-wrap">
                    <span
                      className="badge"
                      style={{
                        color:
                          d.status === 'Resolved'
                            ? 'var(--accent)'
                            : d.status === 'Investigating'
                            ? '#38bdf8'
                            : 'var(--warning)',
                      }}
                    >
                      {d.status}
                    </span>
                    {d.topicId && (
                      <button
                        type="button"
                        className="badge"
                        style={{ cursor: 'pointer' }}
                        onClick={() => setInspectedTopicId(d.topicId!)}
                      >
                        {d.topicName}
                      </button>
                    )}
                    <strong style={{ fontSize: 16 }}>{d.question}</strong>
                  </div>
                  <div className="flex-row">
                    <button type="button" className="btn btn-sm" onClick={() => openDoubtModal(d)}>
                      <Edit3 size={14} /> Update / Resolve
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await api.deleteDoubt(d.id);
                        await loadAll();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {d.description && <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>{d.description}</div>}
                {d.attempts && (
                  <div style={{ fontSize: 12.8 }}>
                    <strong>Attempts:</strong> {d.attempts}
                  </div>
                )}
                {d.possibleSolutions && (
                  <div style={{ fontSize: 12.8 }}>
                    <strong>Hypotheses:</strong> {d.possibleSolutions}
                  </div>
                )}
                {d.finalExplanation && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 11,
                      background: 'rgba(93, 240, 168, 0.1)',
                      border: '1px solid var(--accent-border)',
                      fontSize: 13.2,
                    }}
                  >
                    <strong style={{ color: 'var(--accent)' }}>Verified Final Explanation:</strong> {d.finalExplanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}

      {/* TAB 4: CHRONOLOGICAL LEARNING CHANGELOG */}
      {tab === 'changelog' && (
        <div className="glass-card stack-sm">
          {changelog.length === 0 ? (
            <div style={{ color: 'var(--text-subtle)' }}>No learning events logged yet.</div>
          ) : (
            changelog.map((ev) => (
              <div
                key={ev.id}
                className="flex-between flex-wrap"
                style={{
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--border-glass)',
                }}
              >
                <div>
                  <div className="flex-row flex-wrap">
                    <span className="badge">{ev.eventType}</span>
                    <strong>{ev.title}</strong>
                    {ev.topicId && (
                      <button
                        type="button"
                        className="badge"
                        style={{ cursor: 'pointer', color: 'var(--accent)' }}
                        onClick={() => setInspectedTopicId(ev.topicId!)}
                      >
                        {ev.topicName}
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: 12.8, color: 'var(--text-muted)', marginTop: 4 }}>{ev.summary}</div>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' }}>
                  {formatDateTimeShort(ev.occurredAtUtc)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* RESOURCE MODAL */}
      <Modal open={resModalOpen} title={editingRes ? 'Edit Resource' : 'Save Learning Resource'} onClose={() => setResModalOpen(false)}>
        <form className="stack-md" onSubmit={saveResource}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Title</label>
              <input className="input" required value={resTitle} onChange={(e) => setResTitle(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Resource Type</label>
              <select
                className="select"
                value={resType}
                onChange={(e) => setResType(e.target.value as ResourceCategory)}
              >
                {RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">URL or File Reference</label>
            <input className="input" required value={resUrl} onChange={(e) => setResUrl(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={resDesc} onChange={(e) => setResDesc(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Tags (comma-separated)</label>
            <input className="input" value={resTags} onChange={(e) => setResTags(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Related Topics ({resTopicIds.length})</label>
            <div
              style={{
                maxHeight: 120,
                overflowY: 'auto',
                border: '1px solid var(--border-glass)',
                borderRadius: 10,
                padding: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {topics.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn btn-sm ${resTopicIds.includes(t.id) ? 'btn-primary' : ''}`}
                  onClick={() =>
                    setResTopicIds((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))
                  }
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setResModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Resource
            </button>
          </div>
        </form>
      </Modal>

      {/* SNIPPET MODAL */}
      <Modal open={snipModalOpen} wide title={editingSnip ? 'Edit Code Snippet' : 'Add Reusable Code Snippet'} onClose={() => setSnipModalOpen(false)}>
        <form className="stack-md" onSubmit={saveSnippet}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Snippet Title</label>
              <input className="input" required value={snipTitle} onChange={(e) => setSnipTitle(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Language</label>
              <select className="select" value={snipLang} onChange={(e) => setSnipLang(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <input className="input" value={snipDesc} onChange={(e) => setSnipDesc(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Code</label>
            <textarea
              className="textarea mono"
              rows={8}
              required
              value={snipCode}
              onChange={(e) => setSnipCode(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Tags (comma-separated)</label>
            <input className="input" value={snipTags} onChange={(e) => setSnipTags(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Related Topics ({snipTopicIds.length})</label>
            <div
              style={{
                maxHeight: 120,
                overflowY: 'auto',
                border: '1px solid var(--border-glass)',
                borderRadius: 10,
                padding: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {topics.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn btn-sm ${snipTopicIds.includes(t.id) ? 'btn-primary' : ''}`}
                  onClick={() =>
                    setSnipTopicIds((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))
                  }
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setSnipModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Snippet
            </button>
          </div>
        </form>
      </Modal>

      {/* DOUBT MODAL */}
      <Modal open={doubtModalOpen} title={editingDoubt ? 'Update / Resolve Doubt' : 'Log Open Technical Doubt'} onClose={() => setDoubtModalOpen(false)}>
        <form className="stack-md" onSubmit={saveDoubt}>
          <div className="form-group">
            <label className="form-label">Question</label>
            <input
              className="input"
              required
              value={doubtQuestion}
              onChange={(e) => setDoubtQuestion(e.target.value)}
            />
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Related Central Topic</label>
              <select
                className="select"
                value={doubtTopicId}
                onChange={(e) => setDoubtTopicId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">General</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Resolution State</label>
              <select
                className="select"
                value={doubtStatus}
                onChange={(e) => setDoubtStatus(e.target.value as DoubtStatus)}
              >
                <option value="Open">Open</option>
                <option value="Investigating">Investigating</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Context & Description</label>
            <textarea className="textarea" value={doubtDesc} onChange={(e) => setDoubtDesc(e.target.value)} />
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Attempts Made</label>
              <textarea className="textarea" value={doubtAttempts} onChange={(e) => setDoubtAttempts(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Possible Solutions</label>
              <textarea
                className="textarea"
                value={doubtSolutions}
                onChange={(e) => setDoubtSolutions(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Final Verified Explanation (Fill when Resolved)</label>
            <textarea className="textarea" value={doubtFinal} onChange={(e) => setDoubtFinal(e.target.value)} />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setDoubtModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Doubt
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
