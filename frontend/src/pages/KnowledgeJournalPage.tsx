import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Code,
  Eye,
  FileText,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { JournalEntryDto, JournalVersionDto } from '../types/api';
import { formatDateTimeShort } from '../utils/formatters';
import { EmptyState, MarkdownView, Modal } from '../components/ui/Primitives';

export const KnowledgeJournalPage: React.FC = () => {
  const { topics, settings, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams] = useSearchParams();

  const [entries, setEntries] = useState<JournalEntryDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [filterTopicId, setFilterTopicId] = useState('');

  // Editor state
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [topicId, setTopicId] = useState<number | ''>('');
  const [title, setTitle] = useState('');
  const [entryMode, setEntryMode] = useState<'Structured' | 'Freeform'>('Structured');
  const [editorView, setEditorView] = useState<'split' | 'write' | 'preview'>('split');

  const [personalExplanation, setPersonalExplanation] = useState('');
  const [howItWorks, setHowItWorks] = useState('');
  const [whyItIsUsed, setWhyItIsUsed] = useState('');
  const [practicalExamples, setPracticalExamples] = useState('');
  const [codeExamples, setCodeExamples] = useState('');
  const [commonMistakes, setCommonMistakes] = useState('');
  const [confusingAreas, setConfusingAreas] = useState('');
  const [questions, setQuestions] = useState('');
  const [keyTakeaways, setKeyTakeaways] = useState('');
  const [freeformContent, setFreeformContent] = useState('');
  const [selfRating, setSelfRating] = useState(4);
  const [relatedTopicIds, setRelatedTopicIds] = useState<number[]>([]);
  const [changeSummary, setChangeSummary] = useState('');

  const [dirty, setDirty] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('Saved');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [comparingVersion, setComparingVersion] = useState<JournalVersionDto | null>(null);

  const autosaveTimerRef = useRef<number | null>(null);
  const savingJournalRef = useRef(false);

  const loadEntries = async () => {
    try {
      const list = await api.getJournalEntries({
        topicId: filterTopicId ? Number(filterTopicId) : undefined,
        search: search || undefined,
      });
      setEntries(list);
      return list;
    } catch (err: any) {
      notify(err.message, 'error');
      return [];
    }
  };

  const populateEditor = (entry: JournalEntryDto) => {
    setIsCreatingNew(false);
    setSelectedId(entry.id);
    setTopicId(entry.topicId);
    setTitle(entry.title);
    setEntryMode(entry.entryMode === 'Freeform' ? 'Freeform' : 'Structured');
    setPersonalExplanation(entry.personalExplanation);
    setHowItWorks(entry.howItWorks);
    setWhyItIsUsed(entry.whyItIsUsed);
    setPracticalExamples(entry.practicalExamples);
    setCodeExamples(entry.codeExamples);
    setCommonMistakes(entry.commonMistakes);
    setConfusingAreas(entry.confusingAreas);
    setQuestions(entry.questions);
    setKeyTakeaways(entry.keyTakeaways);
    setFreeformContent(entry.freeformContent);
    setSelfRating(entry.selfEvaluationRating);
    setRelatedTopicIds(entry.relatedTopicIds || []);
    setChangeSummary('');
    setDirty(false);
    setAutosaveStatus(`v${entry.currentVersionNumber} • ${formatDateTimeShort(entry.updatedAtUtc)}`);
  };

  const startNewEntry = (preselectedTopicId?: number) => {
    const targetTopic = topics.find((t) => t.id === preselectedTopicId) || topics[0];
    setIsCreatingNew(true);
    setSelectedId(null);
    setTopicId(targetTopic?.id ?? '');
    setTitle(targetTopic ? `${targetTopic.name} — Personal Synthesis` : '');
    setEntryMode('Structured');
    setPersonalExplanation('');
    setHowItWorks('');
    setWhyItIsUsed('');
    setPracticalExamples('');
    setCodeExamples('```csharp\n// Write an illustrative example in your own code\n```');
    setCommonMistakes('');
    setConfusingAreas('');
    setQuestions('');
    setKeyTakeaways('');
    setFreeformContent('');
    setSelfRating(3);
    setRelatedTopicIds([]);
    setChangeSummary('Initial understanding');
    setDirty(false);
    setAutosaveStatus('Draft (unsaved)');
  };

  useEffect(() => {
    loadEntries().then((list) => {
      const wantNew = searchParams.get('new') === '1';
      const paramTopicId = Number(searchParams.get('topicId'));
      const paramEntryId = Number(searchParams.get('entryId'));

      if (wantNew) {
        startNewEntry(!Number.isNaN(paramTopicId) && paramTopicId ? paramTopicId : undefined);
      } else if (paramEntryId && list.some((e) => e.id === paramEntryId)) {
        populateEditor(list.find((e) => e.id === paramEntryId)!);
      } else if (!selectedId && !isCreatingNew && list.length > 0) {
        populateEditor(list[0]);
      }
    });
  }, [dataVersion, filterTopicId, search]);

  const currentEntry = entries.find((e) => e.id === selectedId) || null;

  const combinedPreviewMarkdown = useMemo(() => {
    if (entryMode === 'Freeform') return freeformContent;
    const sections: Array<[string, string]> = [
      ['Personal Explanation', personalExplanation],
      ['How It Works', howItWorks],
      ['Why It Is Used', whyItIsUsed],
      ['Practical Examples', practicalExamples],
      ['Code Examples', codeExamples],
      ['Common Mistakes', commonMistakes],
      ['Confusing Areas', confusingAreas],
      ['Open Questions', questions],
      ['Key Takeaways', keyTakeaways],
    ];
    return sections
      .filter(([, val]) => val.trim().length > 0)
      .map(([h, val]) => `## ${h}\n${val.trim()}`)
      .join('\n\n');
  }, [
    entryMode,
    freeformContent,
    personalExplanation,
    howItWorks,
    whyItIsUsed,
    practicalExamples,
    codeExamples,
    commonMistakes,
    confusingAreas,
    questions,
    keyTakeaways,
  ]);

  const saveEntry = async (isAutosave: boolean) => {
    if (savingJournalRef.current) return;
    if (!isAutosave && autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (topicId === '' || !title.trim()) {
      if (!isAutosave) notify('Topic and Title are required.', 'error');
      return;
    }

    const payload = {
      topicId: Number(topicId),
      title,
      entryMode,
      personalExplanation,
      howItWorks,
      whyItIsUsed,
      practicalExamples,
      codeExamples,
      commonMistakes,
      confusingAreas,
      questions,
      keyTakeaways,
      freeformContent,
      selfEvaluationRating: selfRating,
      relatedTopicIds,
      isAutosave,
      changeSummary: changeSummary || undefined,
    };

    savingJournalRef.current = true;
    try {
      setAutosaveStatus('Saving...');
      let saved: JournalEntryDto;
      if (isCreatingNew || !selectedId) {
        saved = await api.createJournalEntry(payload);
        setIsCreatingNew(false);
        setSelectedId(saved.id);
        if (!isAutosave) notify(`Created journal entry "${saved.title}" (v1).`);
      } else {
        saved = await api.updateJournalEntry(selectedId, payload);
        if (!isAutosave) notify(`Saved journal snapshot v${saved.currentVersionNumber}.`);
      }
      setDirty(false);
      setChangeSummary('');
      setAutosaveStatus(`${isAutosave ? 'Autosaved' : 'Saved'} v${saved.currentVersionNumber}`);
      const list = await loadEntries();
      const fresh = list.find((x) => x.id === saved.id) || saved;
      setEntries((prev) => (prev.some((x) => x.id === fresh.id) ? prev.map((x) => (x.id === fresh.id ? fresh : x)) : [fresh, ...prev]));
      if (!isAutosave) {
        await refreshCoreData();
      }
    } catch (err: any) {
      setAutosaveStatus('Save error');
      if (!isAutosave) notify(err.message, 'error');
    } finally {
      savingJournalRef.current = false;
    }
  };

  // Debounced autosave on edits of existing entries
  useEffect(() => {
    if (!dirty || isCreatingNew || !selectedId) return;
    if (settings && !settings.enableAutosave) return;

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      saveEntry(true);
    }, 2200);

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [
    dirty,
    title,
    entryMode,
    personalExplanation,
    howItWorks,
    whyItIsUsed,
    practicalExamples,
    codeExamples,
    commonMistakes,
    confusingAreas,
    questions,
    keyTakeaways,
    freeformContent,
    selfRating,
  ]);

  const markChanged = <T,>(setter: (val: T) => void, value: T) => {
    setter(value);
    setDirty(true);
    setAutosaveStatus('Unsaved edits...');
  };

  const handleRestoreVersion = async (ver: number) => {
    if (!selectedId) return;
    try {
      const restored = await api.restoreJournalVersion(selectedId, ver);
      populateEditor(restored);
      await loadEntries();
      setHistoryOpen(false);
      notify(`Restored v${ver} as new forward snapshot v${restored.currentVersionNumber}!`);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteEntry = async () => {
    if (!selectedId) return;
    if (!window.confirm('Delete this Knowledge Journal entry and its version history?')) return;
    try {
      await api.deleteJournalEntry(selectedId);
      notify('Deleted journal entry.');
      setSelectedId(null);
      const list = await loadEntries();
      if (list.length > 0) populateEditor(list[0]);
      else startNewEntry();
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Knowledge Journal</h1>
          <p className="page-subtitle">
            Synthesize technical concepts in your own words. Every revision preserves historical snapshots so you can
            track how your mental model matures over time.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => startNewEntry()}>
          <Plus size={15} /> New Journal Entry
        </button>
      </div>

      <div className="journal-layout">
        {/* Left Entry Navigator */}
        <div className="glass-card stack-md" style={{ alignSelf: 'start' }}>
          <input
            className="input"
            placeholder="Search explanations & code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="select" value={filterTopicId} onChange={(e) => setFilterTopicId(e.target.value)}>
            <option value="">All Topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <div className="stack-sm" style={{ maxHeight: '64vh', overflowY: 'auto' }}>
            {entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`glass-card interactive ${!isCreatingNew && selectedId === entry.id ? 'accent-glow' : ''}`}
                style={{ padding: 12, textAlign: 'left', cursor: 'pointer', width: '100%' }}
                onClick={() => populateEditor(entry)}
              >
                <div style={{ fontWeight: 700, fontSize: 13.8, marginBottom: 4 }}>{entry.title}</div>
                <div className="flex-between" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  <span>{entry.topicName}</span>
                  <span>
                    v{entry.currentVersionNumber} • {entry.selfEvaluationRating}/5
                  </span>
                </div>
              </button>
            ))}
            {entries.length === 0 && (
              <div style={{ color: 'var(--text-subtle)', fontSize: 13, padding: 8 }}>
                No entries match your search.
              </div>
            )}
          </div>
        </div>

        {/* Right Editor & Live Preview */}
        {!selectedId && !isCreatingNew ? (
          <EmptyState
            title="Select or write a Knowledge Journal entry"
            description="Explain a concept in your own words to build genuine understanding evidence."
            action={
              <button type="button" className="btn btn-primary" onClick={() => startNewEntry()}>
                Start Writing
              </button>
            }
          />
        ) : (
          <div className="glass-card stack-md">
            {/* Editor Header Controls */}
            <div className="flex-between flex-wrap">
              <div className="flex-row flex-wrap">
                <div className="tabs-bar">
                  <button
                    type="button"
                    className={`tab-btn ${entryMode === 'Structured' ? 'active' : ''}`}
                    onClick={() => markChanged(setEntryMode, 'Structured')}
                  >
                    <FileText size={13} /> Structured Template
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${entryMode === 'Freeform' ? 'active' : ''}`}
                    onClick={() => markChanged(setEntryMode, 'Freeform')}
                  >
                    <Code size={13} /> Freeform Markdown
                  </button>
                </div>

                <div className="tabs-bar">
                  <button
                    type="button"
                    className={`tab-btn ${editorView === 'split' ? 'active' : ''}`}
                    onClick={() => setEditorView('split')}
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${editorView === 'write' ? 'active' : ''}`}
                    onClick={() => setEditorView('write')}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${editorView === 'preview' ? 'active' : ''}`}
                    onClick={() => setEditorView('preview')}
                  >
                    <Eye size={13} /> Preview
                  </button>
                </div>
              </div>

              <div className="flex-row flex-wrap">
                <span style={{ fontSize: 12, color: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' }}>
                  {autosaveStatus}
                </span>
                {currentEntry && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setComparingVersion(currentEntry.versions[0] || null);
                      setHistoryOpen(true);
                    }}
                  >
                    <History size={14} /> Versions ({currentEntry.versions.length})
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => saveEntry(false)}>
                  <Save size={14} /> Save Snapshot
                </button>
                {selectedId && (
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteEntry}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Metadata Row */}
            <div className="grid-3">
              <div className="form-group">
                <label className="form-label">Associated Central Topic</label>
                <div className="flex-row">
                  <select
                    className="select"
                    value={topicId}
                    onChange={(e) => markChanged(setTopicId, e.target.value ? Number(e.target.value) : '')}
                  >
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.technologyName})
                      </option>
                    ))}
                  </select>
                  {topicId !== '' && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setInspectedTopicId(Number(topicId))}
                      title="Open Topic Dossier"
                    >
                      360°
                    </button>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Entry Title</label>
                <input
                  className="input"
                  value={title}
                  placeholder="e.g., How ASP.NET Core Middleware Unwinds Responses"
                  onChange={(e) => markChanged(setTitle, e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Understanding Self-Evaluation ({selfRating}/5)</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={selfRating}
                  onChange={(e) => markChanged(setSelfRating, Number(e.target.value))}
                />
              </div>
            </div>

            {/* Main Writing & Preview Pane */}
            <div className={editorView === 'split' ? 'grid-2' : 'stack-md'}>
              {editorView !== 'preview' && (
                <div className="stack-md">
                  {entryMode === 'Structured' ? (
                    <>
                      <div className="form-group">
                        <label className="form-label">1. Personal Explanation (In Your Own Words — Markdown)</label>
                        <textarea
                          className="textarea"
                          rows={4}
                          placeholder="Explain this concept as if teaching a teammate without copying documentation..."
                          value={personalExplanation}
                          onChange={(e) => markChanged(setPersonalExplanation, e.target.value)}
                        />
                      </div>
                      <div className="grid-2">
                        <div className="form-group">
                          <label className="form-label">2. How It Works Under the Hood</label>
                          <textarea
                            className="textarea"
                            value={howItWorks}
                            onChange={(e) => markChanged(setHowItWorks, e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">3. Why & When It Is Used</label>
                          <textarea
                            className="textarea"
                            value={whyItIsUsed}
                            onChange={(e) => markChanged(setWhyItIsUsed, e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="form-label">
                          4. Code Examples (Wrap in ```csharp, ```sql, ```ts fences)
                        </label>
                        <textarea
                          className="textarea mono"
                          rows={6}
                          value={codeExamples}
                          onChange={(e) => markChanged(setCodeExamples, e.target.value)}
                        />
                      </div>
                      <div className="grid-2">
                        <div className="form-group">
                          <label className="form-label">5. Practical Real-World Examples</label>
                          <textarea
                            className="textarea"
                            value={practicalExamples}
                            onChange={(e) => markChanged(setPracticalExamples, e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">6. Common Mistakes & Pitfalls</label>
                          <textarea
                            className="textarea"
                            value={commonMistakes}
                            onChange={(e) => markChanged(setCommonMistakes, e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid-2">
                        <div className="form-group">
                          <label className="form-label">7. Confusing Areas & Open Questions</label>
                          <textarea
                            className="textarea"
                            value={confusingAreas}
                            onChange={(e) => markChanged(setConfusingAreas, e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">8. Key Takeaways (Used as Revision Hints)</label>
                          <textarea
                            className="textarea"
                            value={keyTakeaways}
                            onChange={(e) => markChanged(setKeyTakeaways, e.target.value)}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="form-group">
                      <label className="form-label">
                        Unrestricted Markdown Canvas (Headings, Tables, Lists, Code Blocks, Links, Images)
                      </label>
                      <textarea
                        className="textarea mono"
                        style={{ minHeight: 440 }}
                        placeholder="# Concept Deep Dive..."
                        value={freeformContent}
                        onChange={(e) => markChanged(setFreeformContent, e.target.value)}
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label">Optional Version Change Note</label>
                    <input
                      className="input"
                      placeholder="What improved in your understanding in this snapshot?"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {editorView !== 'write' && (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 15,
                    border: '1px solid var(--border-glass)',
                    background: 'rgba(4, 6, 15, 0.5)',
                    maxHeight: 740,
                    overflowY: 'auto',
                  }}
                >
                  <div className="stat-label" style={{ marginBottom: 10 }}>
                    Rendered Knowledge Preview
                  </div>
                  <MarkdownView content={combinedPreviewMarkdown} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* VERSION HISTORY & COMPARISON MODAL */}
      <Modal
        open={historyOpen}
        wide
        title={`Understanding Version History — ${currentEntry?.title || ''}`}
        onClose={() => setHistoryOpen(false)}
      >
        {currentEntry && (
          <div className="grid-sidebar-right">
            <div className="glass-card" style={{ padding: 16 }}>
              {comparingVersion ? (
                <div className="stack-md">
                  <div className="flex-between">
                    <div>
                      <strong>
                        Snapshot v{comparingVersion.versionNumber} — {comparingVersion.changeSummary}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Saved {formatDateTimeShort(comparingVersion.createdAtUtc)} • Self-Eval{' '}
                        {comparingVersion.selfEvaluationRating}/5
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleRestoreVersion(comparingVersion.versionNumber)}
                    >
                      <RotateCcw size={14} /> Restore v{comparingVersion.versionNumber}
                    </button>
                  </div>
                  <MarkdownView content={comparingVersion.snapshotMarkdown} />
                </div>
              ) : (
                <div>Select a historical version on the right to inspect.</div>
              )}
            </div>

            <div className="stack-sm">
              {currentEntry.versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`glass-card interactive ${comparingVersion?.id === v.id ? 'accent-glow' : ''}`}
                  style={{ padding: 12, textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => setComparingVersion(v)}
                >
                  <div className="flex-between">
                    <strong>Version {v.versionNumber}</strong>
                    <span className="badge">Eval {v.selfEvaluationRating}/5</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3 }}>{v.changeSummary}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', marginTop: 2 }}>
                    {formatDateTimeShort(v.createdAtUtc)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
