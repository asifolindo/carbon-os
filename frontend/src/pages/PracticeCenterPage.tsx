import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { PracticeOutcome, PracticePromptDto, PracticeRecordDto, PracticeType } from '../types/api';
import { formatDateTimeShort } from '../utils/formatters';
import { EmptyState, Modal } from '../components/ui/Primitives';

const PRACTICE_METHODS: Array<{ value: PracticeType; label: string; objectiveDefault: boolean }> = [
  { value: 'ExplainFromMemory', label: '1. Explain Concept from Memory', objectiveDefault: false },
  { value: 'QuestionAnswer', label: '2. Answer Technical Question', objectiveDefault: true },
  { value: 'CodingExercise', label: '3. Solve Coding Exercise', objectiveDefault: true },
  { value: 'ConceptComparison', label: '4. Compare Related Concepts', objectiveDefault: false },
  { value: 'ScenarioProblem', label: '5. Solve Scenario-Based Problem', objectiveDefault: true },
  { value: 'Quiz', label: '6. Complete Multiple-Choice Quiz', objectiveDefault: true },
  { value: 'Flashcard', label: '7. Interactive Flashcard Recall', objectiveDefault: false },
  { value: 'PracticalRecall', label: '8. Practical Recall Drill', objectiveDefault: false },
];

export const PracticeCenterPage: React.FC = () => {
  const { topics, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams] = useSearchParams();

  const [prompts, setPrompts] = useState<PracticePromptDto[]>([]);
  const [records, setRecords] = useState<PracticeRecordDto[]>([]);
  const [filterTopicId, setFilterTopicId] = useState('');
  const [filterMethod, setFilterMethod] = useState('');

  // Interactive Practice Runner state
  const [activePrompt, setActivePrompt] = useState<PracticePromptDto | null>(null);
  const [runnerTopicId, setRunnerTopicId] = useState<number | ''>('');
  const [runnerMethod, setRunnerMethod] = useState<PracticeType>('ExplainFromMemory');
  const [runnerQuestion, setRunnerQuestion] = useState('');
  const [runnerAnswer, setRunnerAnswer] = useState('');
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [revealedReference, setRevealedReference] = useState(false);

  const [hasObjectiveScore, setHasObjectiveScore] = useState(false);
  const [objectiveScore, setObjectiveScore] = useState(85);
  const [outcome, setOutcome] = useState<PracticeOutcome>('Passed');
  const [selfRating, setSelfRating] = useState(4);
  const [mistakes, setMistakes] = useState('');
  const [weakPoints, setWeakPoints] = useState('');
  const [notes, setNotes] = useState('');

  // Add Prompt to Bank Modal
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [newPromptTopicId, setNewPromptTopicId] = useState<number | ''>('');
  const [newPromptType, setNewPromptType] = useState<PracticeType>('Flashcard');
  const [newPromptText, setNewPromptText] = useState('');
  const [newPromptRefAnswer, setNewPromptRefAnswer] = useState('');
  const [newQuizOptions, setNewQuizOptions] = useState(['', '', '', '']);
  const [newQuizCorrectIdx, setNewQuizCorrectIdx] = useState(0);

  const loadData = async () => {
    try {
      const [pr, rec] = await Promise.all([
        api.getPracticePrompts({
          topicId: filterTopicId ? Number(filterTopicId) : undefined,
          practiceType: filterMethod || undefined,
        }),
        api.getPracticeRecords({
          topicId: filterTopicId ? Number(filterTopicId) : undefined,
          practiceType: filterMethod || undefined,
        }),
      ]);
      setPrompts(pr);
      setRecords(rec);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [dataVersion, filterTopicId, filterMethod]);

  useEffect(() => {
    const paramTopic = Number(searchParams.get('topicId'));
    if (paramTopic && !Number.isNaN(paramTopic)) {
      setRunnerTopicId(paramTopic);
      setFilterTopicId(String(paramTopic));
    } else if (runnerTopicId === '' && topics.length > 0) {
      setRunnerTopicId(topics[0].id);
    }
  }, [searchParams, topics]);

  const launchPrompt = (p: PracticePromptDto) => {
    setActivePrompt(p);
    setRunnerTopicId(p.topicId);
    setRunnerMethod(p.practiceType);
    setRunnerQuestion(p.promptText);
    setRunnerAnswer('');
    setSelectedQuizOption(null);
    setRevealedReference(false);
    setHasObjectiveScore(p.practiceType === 'Quiz' || p.practiceType === 'CodingExercise');
    setObjectiveScore(100);
    setOutcome(p.practiceType === 'Flashcard' || p.practiceType === 'ExplainFromMemory' ? 'SelfEvaluatedOnly' : 'Passed');
    setSelfRating(4);
    setMistakes('');
    setWeakPoints('');
    setNotes('');
  };

  const handleSelectQuizOption = (idx: number) => {
    setSelectedQuizOption(idx);
    if (activePrompt && activePrompt.correctOptionIndex != null) {
      const isRight = idx === activePrompt.correctOptionIndex;
      setHasObjectiveScore(true);
      setObjectiveScore(isRight ? 100 : 0);
      setOutcome(isRight ? 'Passed' : 'Failed');
      setRunnerAnswer(`Selected option ${idx + 1}: ${activePrompt.options?.[idx] || ''}`);
      setRevealedReference(true);
    }
  };

  const handleSubmitPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (runnerTopicId === '' || !runnerQuestion.trim()) {
      notify('Select a topic and enter a question or task.', 'error');
      return;
    }
    try {
      await api.createPracticeRecord({
        topicId: Number(runnerTopicId),
        practicePromptId: activePrompt?.id ?? null,
        practiceType: runnerMethod,
        questionOrTask: runnerQuestion,
        userAnswer: runnerAnswer,
        outcome,
        objectiveScorePercent: hasObjectiveScore ? Number(objectiveScore) : null,
        selfRating: Number(selfRating),
        mistakes,
        weakPoints,
        notes,
      });
      notify('Recorded practice assessment and updated topic knowledge intelligence!');
      setActivePrompt(null);
      setRunnerAnswer('');
      setMistakes('');
      setWeakPoints('');
      setRevealedReference(false);
      await Promise.all([refreshCoreData(), loadData()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreatePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPromptTopicId === '') return;
    try {
      await api.createPracticePrompt({
        topicId: Number(newPromptTopicId),
        practiceType: newPromptType,
        promptText: newPromptText,
        referenceAnswer: newPromptRefAnswer,
        options: newPromptType === 'Quiz' ? newQuizOptions.filter((o) => o.trim()) : null,
        correctOptionIndex: newPromptType === 'Quiz' ? Number(newQuizCorrectIdx) : null,
        difficulty: 'Intermediate',
      });
      setPromptModalOpen(false);
      setNewPromptText('');
      setNewPromptRefAnswer('');
      notify('Added reusable prompt to Practice Bank.');
      await loadData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  // Detect repeated-mistake topics directly from practice history
  const repeatedMistakeTopics = useMemo(() => {
    const counts = new Map<number, { name: string; count: number }>();
    records.forEach((r) => {
      if (r.outcome === 'Failed' || r.outcome === 'Partial' || r.selfRating <= 2) {
        const cur = counts.get(r.topicId) || { name: r.topicName, count: 0 };
        cur.count += 1;
        counts.set(r.topicId, cur);
      }
    });
    return Array.from(counts.entries())
      .filter(([, v]) => v.count >= 1)
      .sort((a, b) => b[1].count - a[1].count);
  }, [records]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Practice & Self-Assessment Center</h1>
          <p className="page-subtitle">
            Test active recall across 8 assessment modes. Separates objective measured outcomes from subjective
            self-confidence ratings—with zero external AI dependencies.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setNewPromptTopicId(topics[0]?.id ?? '');
            setPromptModalOpen(true);
          }}
        >
          <Plus size={15} /> Add Flashcard / Quiz / Task
        </button>
      </div>

      {/* Repeated-Mistake Knowledge Gap Alert */}
      {repeatedMistakeTopics.length > 0 && (
        <div
          className="glass-card"
          style={{
            borderColor: 'rgba(245, 158, 11, 0.35)',
            background: 'rgba(245, 158, 11, 0.07)',
            padding: '13px 18px',
          }}
        >
          <div className="flex-row flex-wrap">
            <AlertTriangle size={17} style={{ color: 'var(--warning)' }} />
            <strong style={{ fontSize: 13.5 }}>Topics Flagged for Extra Practice:</strong>
            {repeatedMistakeTopics.map(([tid, info]) => (
              <button
                key={tid}
                type="button"
                className="badge"
                style={{ cursor: 'pointer', borderColor: 'rgba(245,158,11,0.4)', color: 'var(--warning)' }}
                onClick={() => setInspectedTopicId(tid)}
              >
                {info.name} ({info.count} struggle{info.count > 1 ? 's' : ''})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid-sidebar-right">
        {/* LEFT: ACTIVE PRACTICE WORKBENCH */}
        <div className="glass-card stack-md">
          <div className="flex-between">
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {activePrompt ? `Active Prompt: ${activePrompt.topicName}` : 'Practice & Recall Workbench'}
            </h2>
            {activePrompt && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActivePrompt(null)}>
                Switch to Custom Prompt
              </button>
            )}
          </div>

          <form className="stack-md" onSubmit={handleSubmitPractice}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Central Topic</label>
                <select
                  className="select"
                  required
                  value={runnerTopicId}
                  onChange={(e) => setRunnerTopicId(Number(e.target.value))}
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.technologyName})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Practice Method (8 Modes)</label>
                <select
                  className="select"
                  value={runnerMethod}
                  onChange={(e) => {
                    const m = e.target.value as PracticeType;
                    setRunnerMethod(m);
                    const def = PRACTICE_METHODS.find((x) => x.value === m);
                    setHasObjectiveScore(Boolean(def?.objectiveDefault));
                  }}
                >
                  {PRACTICE_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Question, Scenario, Flashcard Front, or Coding Task</label>
              <textarea
                className="textarea"
                required
                placeholder="e.g., Compare .Include() eager loading vs .Select() DTO projections in EF Core..."
                value={runnerQuestion}
                onChange={(e) => setRunnerQuestion(e.target.value)}
              />
            </div>

            {/* Interactive Multiple-Choice Quiz Options if Quiz prompt */}
            {activePrompt?.practiceType === 'Quiz' && activePrompt.options && (
              <div className="stack-sm">
                <div className="form-label">Select Answer Choice (Objectively Scored)</div>
                {activePrompt.options.map((opt, idx) => {
                  const isSelected = selectedQuizOption === idx;
                  const isCorrect = revealedReference && activePrompt.correctOptionIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="glass-card"
                      style={{
                        padding: '11px 14px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderColor: isCorrect
                          ? 'var(--accent)'
                          : isSelected
                          ? 'var(--danger)'
                          : 'var(--border-glass)',
                      }}
                      onClick={() => handleSelectQuizOption(idx)}
                    >
                      <strong>{String.fromCharCode(65 + idx)}.</strong> {opt}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Your Recall / Code Solution (Write before revealing reference!)</label>
              <textarea
                className={`textarea ${runnerMethod === 'CodingExercise' ? 'mono' : ''}`}
                rows={4}
                placeholder="Write your explanation, comparison, or code from memory..."
                value={runnerAnswer}
                onChange={(e) => setRunnerAnswer(e.target.value)}
              />
            </div>

            {activePrompt?.referenceAnswer && (
              <div>
                {!revealedReference ? (
                  <button type="button" className="btn btn-sm" onClick={() => setRevealedReference(true)}>
                    <Eye size={14} /> Flip / Reveal Reference Answer
                  </button>
                ) : (
                  <div
                    style={{
                      padding: 13,
                      borderRadius: 12,
                      background: 'rgba(93, 240, 168, 0.09)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    <div className="stat-label" style={{ color: 'var(--accent)', marginBottom: 4 }}>
                      Reference Answer / Rubric
                    </div>
                    <div style={{ fontSize: 13.5 }}>{activePrompt.referenceAnswer}</div>
                  </div>
                )}
              </div>
            )}

            {/* Objective Result vs Subjective Self-Rating */}
            <div
              className="glass-card"
              style={{ padding: 14, background: 'rgba(4, 6, 15, 0.45)' }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10 }}>
                Evaluation — Objective Measurement vs. Subjective Self-Rating
              </div>
              <div className="grid-3">
                <div className="form-group">
                  <label className="form-label">Measured Outcome</label>
                  <select
                    className="select"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as PracticeOutcome)}
                  >
                    <option value="Passed">Passed (Objective)</option>
                    <option value="Partial">Partial / Minor Bugs</option>
                    <option value="Failed">Failed / Blocked</option>
                    <option value="SelfEvaluatedOnly">Self-Evaluated Only (No Rubric)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={hasObjectiveScore}
                      onChange={(e) => setHasObjectiveScore(e.target.checked)}
                    />
                    Objective Score (%)
                  </label>
                  <input
                    type="number"
                    className="input"
                    min={0}
                    max={100}
                    disabled={!hasObjectiveScore}
                    value={objectiveScore}
                    onChange={(e) => setObjectiveScore(Number(e.target.value))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Subjective Confidence ({selfRating}/5)</label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={selfRating}
                    onChange={(e) => setSelfRating(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Mistakes Made (Optional)</label>
                <input
                  className="input"
                  placeholder="What tripped you up?"
                  value={mistakes}
                  onChange={(e) => setMistakes(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Weak Points Identified</label>
                <input
                  className="input"
                  placeholder="Specific sub-concept needing review..."
                  value={weakPoints}
                  onChange={(e) => setWeakPoints(e.target.value)}
                />
              </div>
            </div>

            <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                <CheckCircle2 size={16} /> Record Practice Assessment
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT: BUILT-IN PROMPT / FLASHCARD / QUIZ DECK */}
        <div className="glass-card stack-md">
          <div className="flex-between">
            <h3 className="section-title" style={{ margin: 0 }}>
              <Sparkles size={16} /> Prompt & Flashcard Deck ({prompts.length})
            </h3>
          </div>

          <div className="grid-2">
            <select className="select" value={filterTopicId} onChange={(e) => setFilterTopicId(e.target.value)}>
              <option value="">All Topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select className="select" value={filterMethod} onChange={(e) => setFilterMethod(e.target.value)}>
              <option value="">All 8 Modes</option>
              {PRACTICE_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.value}
                </option>
              ))}
            </select>
          </div>

          <div className="stack-sm" style={{ maxHeight: 540, overflowY: 'auto' }}>
            {prompts.length === 0 ? (
              <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>
                No saved flashcards or prompts for this filter.
              </div>
            ) : (
              prompts.map((p) => (
                <div
                  key={p.id}
                  className={`glass-card interactive ${activePrompt?.id === p.id ? 'accent-glow' : ''}`}
                  style={{ padding: 13, cursor: 'pointer' }}
                  onClick={() => launchPrompt(p)}
                >
                  <div className="flex-between" style={{ marginBottom: 6 }}>
                    <span className="badge">{p.practiceType}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.topicName}</span>
                  </div>
                  <div style={{ fontSize: 13.2, fontWeight: 600 }}>{p.promptText}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* HISTORICAL PRACTICE PERFORMANCE LOG */}
      <div className="glass-card stack-md">
        <h3 className="section-title" style={{ margin: 0 }}>
          Practice & Assessment History ({records.length})
        </h3>
        {records.length === 0 ? (
          <EmptyState
            title="No practice records yet"
            description="Complete a flashcard, quiz, coding exercise, or memory explanation above."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Topic</th>
                  <th>Method</th>
                  <th>Objective Result</th>
                  <th>Subjective Self-Rating</th>
                  <th>Mistakes & Recommended Action</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{formatDateTimeShort(r.practicedAtUtc)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 0, fontWeight: 700, color: 'var(--text-primary)' }}
                        onClick={() => setInspectedTopicId(r.topicId)}
                      >
                        {r.topicName}
                      </button>
                    </td>
                    <td>
                      <span className="badge">{r.practiceType}</span>
                    </td>
                    <td>
                      <span
                        className="badge"
                        style={{
                          color:
                            r.outcome === 'Passed'
                              ? 'var(--accent)'
                              : r.outcome === 'Failed'
                              ? 'var(--danger)'
                              : 'var(--warning)',
                        }}
                      >
                        {r.outcome}
                        {r.objectiveScorePercent != null ? ` (${r.objectiveScorePercent}%)` : ''}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{r.selfRating}/5</td>
                    <td style={{ maxWidth: 380, fontSize: 12.5 }}>
                      {r.mistakes && <div style={{ color: 'var(--danger)' }}>Mistake: {r.mistakes}</div>}
                      <div style={{ color: 'var(--text-muted)' }}>Next: {r.recommendedNextAction}</div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await api.deletePracticeRecord(r.id);
                          await Promise.all([refreshCoreData(), loadData()]);
                        }}
                        aria-label="Delete practice record"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD PROMPT / FLASHCARD / QUIZ MODAL */}
      <Modal open={promptModalOpen} title="Add Reusable Flashcard, Quiz, or Exercise" onClose={() => setPromptModalOpen(false)}>
        <form className="stack-md" onSubmit={handleCreatePrompt}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Topic</label>
              <select
                className="select"
                required
                value={newPromptTopicId}
                onChange={(e) => setNewPromptTopicId(Number(e.target.value))}
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Practice Type</label>
              <select
                className="select"
                value={newPromptType}
                onChange={(e) => setNewPromptType(e.target.value as PracticeType)}
              >
                {PRACTICE_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Question / Flashcard Front / Scenario</label>
            <textarea
              className="textarea"
              required
              value={newPromptText}
              onChange={(e) => setNewPromptText(e.target.value)}
            />
          </div>

          {newPromptType === 'Quiz' && (
            <div className="stack-sm">
              <label className="form-label">Quiz Options & Correct Index</label>
              {newQuizOptions.map((opt, idx) => (
                <div key={idx} className="flex-row">
                  <input
                    type="radio"
                    name="correctOpt"
                    checked={newQuizCorrectIdx === idx}
                    onChange={() => setNewQuizCorrectIdx(idx)}
                  />
                  <input
                    className="input"
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    value={opt}
                    onChange={(e) => {
                      const copy = [...newQuizOptions];
                      copy[idx] = e.target.value;
                      setNewQuizOptions(copy);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Reference Answer / Flashcard Back / Key Rubric Points</label>
            <textarea
              className="textarea"
              value={newPromptRefAnswer}
              onChange={(e) => setNewPromptRefAnswer(e.target.value)}
            />
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setPromptModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save to Deck
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
