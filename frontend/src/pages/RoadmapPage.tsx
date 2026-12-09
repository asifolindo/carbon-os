import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  DifficultyLevel,
  LearningPathDto,
  LearningPathStepDto,
  PriorityLevel,
  TopicStatus,
  TopicSummaryDto,
} from '../types/api';
import { formatMinutes, formatStatusLabel } from '../utils/formatters';
import { EmptyState, Modal, StatusBadge } from '../components/ui/Primitives';

export const RoadmapPage: React.FC = () => {
  const { sectors, technologies, topics, dataVersion, setInspectedTopicId, openTimerDrawer, refreshCoreData, notify } =
    useApp();

  const [tab, setTab] = useState<'paths' | 'future' | 'hierarchy'>('paths');
  const [paths, setPaths] = useState<LearningPathDto[]>([]);
  const [selectedPathId, setSelectedPathId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Create Path Modal
  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [pathName, setPathName] = useState('');
  const [pathDesc, setPathDesc] = useState('');
  const [pathRole, setPathRole] = useState('.NET Full-Stack Developer');
  const [pathHours, setPathHours] = useState(24);

  // Add Central Topic to Path Modal
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [stepTopicId, setStepTopicId] = useState<number | ''>('');
  const [stepStageTitle, setStepStageTitle] = useState('Core Stage');

  // Add Sector / Technology Modal
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [newTechSectorId, setNewTechSectorId] = useState<number | ''>('');
  const [newTechName, setNewTechName] = useState('');
  const [newTechCategory, setNewTechCategory] = useState('Core');
  const [newTechDesc, setNewTechDesc] = useState('');

  // Plan Future Topic Modal ("Things I want to learn in the future")
  const [futureModalOpen, setFutureModalOpen] = useState(false);
  const [futureName, setFutureName] = useState('');
  const [futureDesc, setFutureDesc] = useState('');
  const [futureTechId, setFutureTechId] = useState<number | ''>('');
  const [futureDifficulty, setFutureDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [futurePriority, setFuturePriority] = useState<PriorityLevel>('High');
  const [futureEstMins, setFutureEstMins] = useState(90);
  const [futureAddToActivePath, setFutureAddToActivePath] = useState(true);

  const loadPaths = async () => {
    try {
      const list = await api.getRoadmapPaths();
      setPaths(list);
      if (list.length > 0 && (!selectedPathId || !list.some((p) => p.id === selectedPathId))) {
        const active = list.find((p) => p.isActive) || list[0];
        setSelectedPathId(active.id);
      }
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadPaths();
  }, [dataVersion]);

  const currentPath = paths.find((p) => p.id === selectedPathId) || null;

  const groupedStages = useMemo(() => {
    if (!currentPath) return [];
    const filtered = currentPath.steps.filter((s) => {
      if (statusFilter && s.topic.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.topic.name.toLowerCase().includes(q) ||
          s.topic.technologyName.toLowerCase().includes(q) ||
          s.stageTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const groups: Array<{ stage: string; items: LearningPathStepDto[] }> = [];
    filtered.forEach((step) => {
      let g = groups.find((x) => x.stage === step.stageTitle);
      if (!g) {
        g = { stage: step.stageTitle, items: [] };
        groups.push(g);
      }
      g.items.push(step);
    });
    return groups;
  }, [currentPath, search, statusFilter]);

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createRoadmapPath({
        name: pathName,
        description: pathDesc,
        targetRole: pathRole,
        estimatedHours: pathHours,
        isActive: paths.length === 0,
      });
      setPathModalOpen(false);
      setPathName('');
      setPathDesc('');
      notify(`Created learning path "${created.name}".`);
      await loadPaths();
      setSelectedPathId(created.id);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleActivatePath = async (id: number) => {
    await api.activateRoadmapPath(id);
    notify('Updated primary active learning path.');
    await Promise.all([loadPaths(), refreshCoreData()]);
  };

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPath || stepTopicId === '') return;
    try {
      await api.addTopicToPath(currentPath.id, {
        topicId: Number(stepTopicId),
        stageTitle: stepStageTitle,
        isRequired: true,
      });
      setStepModalOpen(false);
      notify('Linked central topic into learning path (zero duplicate topic records created).');
      await loadPaths();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleMoveStep = async (stepId: number, direction: -1 | 1) => {
    if (!currentPath) return;
    const ids = currentPath.steps.map((s) => s.id);
    const idx = ids.indexOf(stepId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
    const updated = await api.reorderPathSteps(currentPath.id, ids);
    setPaths((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleRemoveStep = async (stepId: number) => {
    if (!currentPath) return;
    const updated = await api.removePathStep(currentPath.id, stepId);
    setPaths((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    notify('Removed topic from path (central topic record preserved).');
  };

  const handleCreateTech = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTechSectorId === '') return;
    try {
      await api.createTechnology({
        sectorId: Number(newTechSectorId),
        name: newTechName,
        category: newTechCategory,
        description: newTechDesc,
      });
      setTechModalOpen(false);
      setNewTechName('');
      setNewTechDesc('');
      notify('Added technology to knowledge hierarchy.');
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const topicNameById = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);

  const futureTopics = useMemo(() => {
    const rank: Record<PriorityLevel, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    return topics
      .filter((t) => t.status === 'NotStarted')
      .filter((t) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.technologyName.toLowerCase().includes(q) ||
          t.sectorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => rank[b.priority] - rank[a.priority]);
  }, [topics, search]);

  const handleQuickTopicStatus = async (topic: TopicSummaryDto, nextStatus: TopicStatus) => {
    if (topic.status === nextStatus) return;
    try {
      const manual = nextStatus === 'Mastered' && !topic.evidence.meetsMasteryCriteria;
      await api.updateTopicStatus(
        topic.id,
        nextStatus,
        manual,
        manual ? 'Updated via Roadmap status selector' : undefined
      );
      notify(`Updated "${topic.name}" → ${formatStatusLabel(nextStatus)}`);
      await Promise.all([refreshCoreData(), loadPaths()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePlanFutureTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (futureTechId === '') return;
    const chosenTech = technologies.find((t) => t.id === Number(futureTechId));
    if (!chosenTech) return;

    try {
      const created = await api.createTopic({
        name: futureName.trim(),
        description: futureDesc.trim(),
        sectorId: chosenTech.sectorId,
        technologyId: chosenTech.id,
        difficulty: futureDifficulty,
        priority: futurePriority,
        status: 'NotStarted',
        estimatedMinutes: Number(futureEstMins),
      });

      const activePath = paths.find((p) => p.isActive) || currentPath;
      if (futureAddToActivePath && activePath) {
        await api.addTopicToPath(activePath.id, {
          topicId: created.id,
          stageTitle: 'Future Planned Backlog',
          isRequired: true,
        });
      }

      setFutureModalOpen(false);
      setFutureName('');
      setFutureDesc('');
      notify(`Added "${created.name}" to your Future Learning Roadmap!`);
      await Promise.all([refreshCoreData(), loadPaths()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Learning Roadmap & Future Queue</h1>
          <p className="page-subtitle">
            Plan what to learn next and keep a clear backlog of future technologies & topics you want to master.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${tab === 'paths' ? 'active' : ''}`}
              onClick={() => setTab('paths')}
            >
              <Compass size={14} /> Learning Paths
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'future' ? 'active' : ''}`}
              onClick={() => setTab('future')}
            >
              <CheckCircle2 size={14} /> Future Backlog ({topics.filter((t) => t.status === 'NotStarted').length})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'hierarchy' ? 'active' : ''}`}
              onClick={() => setTab('hierarchy')}
            >
              <Layers size={14} /> Sector Hierarchy
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setFutureTechId(technologies[0]?.id ?? '');
              setFutureModalOpen(true);
            }}
          >
            <Plus size={15} /> Plan Future Topic
          </button>
          {tab === 'paths' && (
            <button type="button" className="btn btn-sm" onClick={() => setPathModalOpen(true)}>
              <Plus size={15} /> New Path
            </button>
          )}
          {tab === 'hierarchy' && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setNewTechSectorId(sectors[0]?.id ?? '');
                setTechModalOpen(true);
              }}
            >
              <Plus size={15} /> Add Tech
            </button>
          )}
        </div>
      </div>

      {tab === 'paths' ? (
        <div className="stack-lg">
          {/* Path Selector Cards */}
          <div className="grid-3">
            {paths.map((p) => (
              <div
                key={p.id}
                className={`glass-card interactive ${p.id === selectedPathId ? 'accent-glow' : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedPathId(p.id)}
              >
                <div className="flex-between" style={{ marginBottom: 6 }}>
                  <span className="badge">{p.isPredefined ? 'Curated Track' : 'Custom Path'}</span>
                  {p.isActive ? (
                    <span className="badge status-Mastered">Active Primary</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleActivatePath(p.id);
                      }}
                    >
                      Set Active
                    </button>
                  )}
                </div>
                <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>{p.name}</div>
                <p style={{ margin: '0 0 12px', fontSize: 12.8, color: 'var(--text-muted)' }}>{p.description}</p>
                <div className="progress-track" style={{ marginBottom: 6 }}>
                  <div className="progress-fill" style={{ width: `${p.completionPercent}%` }} />
                </div>
                <div className="flex-between" style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                  <span>
                    {p.masteredTopics}/{p.totalTopics} Mastered ({p.completionPercent}%)
                  </span>
                  <span>
                    {formatMinutes(p.totalActualMinutes)} / {formatMinutes(p.totalEstimatedMinutes)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {currentPath ? (
            <div className="glass-card stack-md">
              <div className="flex-between flex-wrap">
                <div>
                  <h2 style={{ margin: 0, fontSize: 19 }}>{currentPath.name}</h2>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Target Role: <strong>{currentPath.targetRole}</strong> • {currentPath.inProgressTopics} topics in
                    progress
                  </div>
                </div>
                <div className="flex-row flex-wrap">
                  <input
                    className="input"
                    style={{ width: 220 }}
                    placeholder="Search steps..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <select
                    className="select"
                    style={{ width: 175 }}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="">All Statuses</option>
                    <option value="NotStarted">Not Started</option>
                    <option value="Learning">Learning</option>
                    <option value="HaveProblems">Have Problems</option>
                    <option value="NeedsPractice">Needs Practice</option>
                    <option value="RevisionDue">Revision Due</option>
                    <option value="Mastered">Mastered</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      const existingIds = new Set(currentPath.steps.map((s) => s.topicId));
                      const candidate = topics.find((t) => !existingIds.has(t.id));
                      setStepTopicId(candidate?.id ?? '');
                      setStepModalOpen(true);
                    }}
                  >
                    <Plus size={14} /> Add Topic to Path
                  </button>
                </div>
              </div>

              {groupedStages.length === 0 ? (
                <EmptyState
                  title="No matching steps in this learning path"
                  description="Add central topics to design your ordered mastery sequence."
                />
              ) : (
                <div className="stack-lg">
                  {groupedStages.map((group) => (
                    <div key={group.stage} className="stack-sm">
                      <div
                        className="flex-between"
                        style={{
                          padding: '6px 12px',
                          borderRadius: 10,
                          background: 'rgba(93, 240, 168, 0.08)',
                          borderLeft: '3px solid var(--accent)',
                        }}
                      >
                        <strong>{group.stage}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {group.items.filter((i) => i.topic.status === 'Mastered').length}/{group.items.length} Mastered
                        </span>
                      </div>

                      {group.items.map((step) => (
                        <div
                          key={step.id}
                          className="glass-card flex-between flex-wrap"
                          style={{ padding: '13px 16px' }}
                        >
                          <div style={{ flex: 1, minWidth: 260 }}>
                            <div className="flex-row flex-wrap" style={{ marginBottom: 4 }}>
                              <span
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: 12,
                                  color: 'var(--text-subtle)',
                                }}
                              >
                                #{step.orderIndex}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '0 4px', fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}
                                onClick={() => setInspectedTopicId(step.topicId)}
                              >
                                {step.topic.name}
                              </button>
                              <span className="badge">{step.topic.technologyName}</span>
                              <span className="badge">{step.topic.difficulty}</span>
                              <StatusBadge status={step.topic.status} manual={step.topic.isManualStatusOverride} />
                            </div>
                            <div style={{ fontSize: 12.8, color: 'var(--text-muted)' }}>{step.topic.description}</div>

                            {step.unmetPrerequisiteTopicIds.length > 0 && step.topic.status !== 'Mastered' && (
                              <div
                                className="flex-row flex-wrap"
                                style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6 }}
                              >
                                <AlertCircle size={13} />
                                <span>
                                  Prerequisites not yet mastered:{' '}
                                  {step.unmetPrerequisiteTopicIds
                                    .map((id) => topicNameById.get(id) || `#${id}`)
                                    .join(', ')}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex-row flex-wrap">
                            <select
                              className="select"
                              aria-label={`Status for ${step.topic.name}`}
                              value={step.topic.status}
                              onChange={(e) => handleQuickTopicStatus(step.topic, e.target.value as TopicStatus)}
                              style={{ width: 145, padding: '5px 9px', fontSize: 12 }}
                            >
                              <option value="NotStarted">Not Started</option>
                              <option value="Learning">Learning</option>
                              <option value="HaveProblems">Have Problems</option>
                              <option value="NeedsPractice">Needs Practice</option>
                              <option value="RevisionDue">Revision Due</option>
                              <option value="Mastered">Mastered</option>
                            </select>
                            <div style={{ textAlign: 'right', marginRight: 8 }}>
                              <div style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)' }}>
                                {formatMinutes(step.topic.actualStudyMinutes)} / {formatMinutes(step.topic.estimatedMinutes)}
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                                Evidence: {step.topic.evidence.evidenceScorePercent}%
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleMoveStep(step.id, -1)}
                              aria-label="Move step up"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleMoveStep(step.id, 1)}
                              aria-label="Move step down"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleRemoveStep(step.id)}
                              aria-label="Remove step from path"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <EmptyState title="No learning paths created" description="Create a learning path to sequence your topics." />
          )}
        </div>
      ) : tab === 'future' ? (
        /* FUTURE LEARNING QUEUE ("THINGS I WILL LEARN IN THE FUTURE") */
        <div className="stack-lg">
          <div className="glass-card flex-between flex-wrap">
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Future Learning Backlog</h2>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                {futureTopics.length} upcoming topic(s) queued •{' '}
                {formatMinutes(futureTopics.reduce((acc, t) => acc + t.estimatedMinutes, 0))} estimated study volume
              </div>
            </div>
            <div className="flex-row">
              <input
                className="input"
                style={{ width: 240 }}
                placeholder="Search future topics..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setFutureTechId(technologies[0]?.id ?? '');
                  setFutureModalOpen(true);
                }}
              >
                <Plus size={14} /> Add Future Topic
              </button>
            </div>
          </div>

          {futureTopics.length === 0 ? (
            <EmptyState
              title="Your future backlog is clear"
              description="Add technologies or concepts you want to explore next."
            />
          ) : (
            <div className="grid-2">
              {futureTopics.map((ft) => (
                <div key={ft.id} className="glass-card stack-sm" style={{ padding: 18 }}>
                  <div className="flex-between">
                    <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                      <span className="badge" style={{ borderColor: ft.sectorColor, color: ft.sectorColor }}>
                        {ft.sectorName}
                      </span>
                      <span className="badge">{ft.technologyName}</span>
                      <span className="badge">{ft.priority} Priority</span>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--muted)' }}>
                      Est. {formatMinutes(ft.estimatedMinutes)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectedTopicId(ft.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      fontWeight: 800,
                      fontSize: 16.5,
                      color: 'var(--ink)',
                      cursor: 'pointer',
                    }}
                  >
                    {ft.name} →
                  </button>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>{ft.description}</p>

                  <div className="flex-between flex-wrap" style={{ paddingTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openTimerDrawer(ft.id)}
                    >
                      Start Learning Now
                    </button>
                    <select
                      className="select"
                      aria-label={`Set status for ${ft.name}`}
                      value={ft.status}
                      onChange={(e) => handleQuickTopicStatus(ft, e.target.value as TopicStatus)}
                      style={{ width: 150, padding: '5px 9px', fontSize: 12 }}
                    >
                      <option value="NotStarted">Queued (Future)</option>
                      <option value="Learning">Move to Learning</option>
                      <option value="HaveProblems">Have Problems</option>
                      <option value="NeedsPractice">Needs Practice</option>
                      <option value="Mastered">Mastered</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* FULL HIERARCHY VIEW: SECTOR -> TECHNOLOGY -> SUBJECT MODULE -> TOPIC */
        <div className="stack-lg">
          {sectors.map((sec) => {
            const secTechs = technologies.filter((t) => t.sectorId === sec.id);
            return (
              <div key={sec.id} className="glass-card stack-md">
                <div className="flex-between flex-wrap">
                  <div className="flex-row">
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: '50%',
                        background: sec.colorHex,
                        display: 'inline-block',
                      }}
                    />
                    <h2 style={{ margin: 0, fontSize: 18 }}>{sec.name}</h2>
                  </div>
                  <span className="badge">
                    {sec.masteredTopicCount}/{sec.topicCount} Mastered • {formatMinutes(sec.totalStudyMinutes)}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{sec.description}</p>

                <div className="grid-2">
                  {secTechs.map((tech) => {
                    const techTopics = topics.filter((top) => top.technologyId === tech.id);
                    return (
                      <div
                        key={tech.id}
                        style={{
                          padding: 15,
                          borderRadius: 14,
                          border: '1px solid var(--border-glass)',
                          background: 'rgba(154,166,196,0.04)',
                        }}
                      >
                        <div className="flex-between" style={{ marginBottom: 8 }}>
                          <strong>{tech.name}</strong>
                          <span className="badge">
                            {tech.masteredCount}/{tech.topicCount}
                          </span>
                        </div>
                        {tech.subjectModules.length > 0 && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', marginBottom: 8 }}>
                            Modules: {tech.subjectModules.map((m) => m.name).join(' • ')}
                          </div>
                        )}
                        <div className="stack-sm">
                          {techTopics.map((top) => (
                            <div
                              key={top.id}
                              className="flex-between"
                              style={{
                                padding: '6px 9px',
                                borderRadius: 8,
                                background: 'rgba(4, 6, 15, 0.45)',
                                cursor: 'pointer',
                              }}
                              onClick={() => setInspectedTopicId(top.id)}
                            >
                              <span className="flex-row" style={{ fontSize: 13 }}>
                                {top.status === 'Mastered' && (
                                  <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} />
                                )}
                                {top.name}
                              </span>
                              <StatusBadge status={top.status} />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE PATH MODAL */}
      <Modal open={pathModalOpen} title="Create Custom Learning Path" onClose={() => setPathModalOpen(false)}>
        <form className="stack-md" onSubmit={handleCreatePath}>
          <div className="form-group">
            <label className="form-label">Path Name</label>
            <input
              className="input"
              required
              placeholder="e.g., ASP.NET Core Microservices & Docker Sprint"
              value={pathName}
              onChange={(e) => setPathName(e.target.value)}
            />
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Target Role</label>
              <input className="input" value={pathRole} onChange={(e) => setPathRole(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Estimated Hours</label>
              <input
                type="number"
                className="input"
                min={1}
                value={pathHours}
                onChange={(e) => setPathHours(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={pathDesc} onChange={(e) => setPathDesc(e.target.value)} />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setPathModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Learning Path
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD CENTRAL TOPIC TO PATH MODAL */}
      <Modal open={stepModalOpen} title="Add Central Topic to Learning Path" onClose={() => setStepModalOpen(false)}>
        <form className="stack-md" onSubmit={handleAddStep}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Topics share one central identity across Carbon OS. Adding an existing topic links it to this path without
            creating duplicate records.
          </div>
          <div className="form-group">
            <label className="form-label">Select Central Topic</label>
            <select
              className="select"
              required
              value={stepTopicId}
              onChange={(e) => setStepTopicId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Select topic...</option>
              {topics
                .filter((t) => !currentPath?.steps.some((s) => s.topicId === t.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.technologyName} • {t.sectorName})
                  </option>
                ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Stage / Milestone Group Title</label>
            <input
              className="input"
              required
              placeholder="e.g., Stage 4: ASP.NET Core Web APIs"
              value={stepStageTitle}
              onChange={(e) => setStepStageTitle(e.target.value)}
            />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setStepModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add to Path
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD TECHNOLOGY MODAL */}
      <Modal open={techModalOpen} title="Add Technology to Sector" onClose={() => setTechModalOpen(false)}>
        <form className="stack-md" onSubmit={handleCreateTech}>
          <div className="form-group">
            <label className="form-label">Knowledge Sector</label>
            <select
              className="select"
              required
              value={newTechSectorId}
              onChange={(e) => setNewTechSectorId(Number(e.target.value))}
            >
              {sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Technology Name</label>
              <input
                className="input"
                required
                placeholder="e.g., SignalR, Redis, Playwright"
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <input className="input" value={newTechCategory} onChange={(e) => setNewTechCategory(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={newTechDesc} onChange={(e) => setNewTechDesc(e.target.value)} />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setTechModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Technology
            </button>
          </div>
        </form>
      </Modal>

      {/* PLAN FUTURE TOPIC MODAL */}
      <Modal
        open={futureModalOpen}
        title="Plan Future Topic to Learn"
        onClose={() => setFutureModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handlePlanFutureTopic}>
          <div className="form-group">
            <label className="form-label">Topic / Skill You Want to Learn</label>
            <input
              className="input"
              required
              placeholder="e.g., SignalR Real-Time WebSockets, Redis Distributed Caching, CQRS & MediatR..."
              value={futureName}
              onChange={(e) => setFutureName(e.target.value)}
            />
          </div>

          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Technology</label>
              <select
                className="select"
                required
                value={futureTechId}
                onChange={(e) => setFutureTechId(Number(e.target.value))}
              >
                {technologies.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.sectorName})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Priority</label>
              <select
                className="select"
                value={futurePriority}
                onChange={(e) => setFuturePriority(e.target.value as PriorityLevel)}
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Est. Minutes</label>
              <input
                type="number"
                className="input"
                min={15}
                max={3000}
                value={futureEstMins}
                onChange={(e) => setFutureEstMins(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Difficulty</label>
            <select
              className="select"
              value={futureDifficulty}
              onChange={(e) => setFutureDifficulty(e.target.value as DifficultyLevel)}
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="Expert">Expert</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Why You Want to Learn It / Notes</label>
            <textarea
              className="textarea"
              placeholder="What projects or career milestones will this unlock?"
              value={futureDesc}
              onChange={(e) => setFutureDesc(e.target.value)}
            />
          </div>

          <label className="flex-row" style={{ fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={futureAddToActivePath}
              onChange={(e) => setFutureAddToActivePath(e.target.checked)}
            />
            <span>Also append to my active Learning Path sequence</span>
          </label>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setFutureModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add to Future Roadmap
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
