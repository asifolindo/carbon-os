import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Edit3,
  Eye,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { DifficultyLevel, PriorityLevel, TopicStatus, TopicSummaryDto } from '../types/api';
import { formatMinutes, formatStatusLabel } from '../utils/formatters';
import { EmptyState, Modal, StatusBadge } from '../components/ui/Primitives';

export const TopicManagerPage: React.FC = () => {
  const { sectors, technologies, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams] = useSearchParams();

  const [allTopics, setAllTopics] = useState<TopicSummaryDto[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'study' | 'evidence' | 'priority'>('name');
  const [groupBy, setGroupBy] = useState<'sector' | 'technology' | 'status' | 'none'>('sector');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TopicSummaryDto | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [technologyId, setTechnologyId] = useState<number | ''>('');
  const [subjectModuleId, setSubjectModuleId] = useState<number | ''>('');
  const [parentTopicId, setParentTopicId] = useState<number | ''>('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [status, setStatus] = useState<TopicStatus>('NotStarted');
  const [forceOverride, setForceOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(90);
  const [prereqIds, setPrereqIds] = useState<number[]>([]);
  const [savingTopic, setSavingTopic] = useState(false);

  // Inline Quick Technology / Sector Creator (essential for Blank & Custom curricula)
  const [showNewTechForm, setShowNewTechForm] = useState(false);
  const [newTechName, setNewTechName] = useState('');
  const [newTechSectorId, setNewTechSectorId] = useState<number | 'new'>('new');
  const [newSectorName, setNewSectorName] = useState('');
  const [creatingTech, setCreatingTech] = useState(false);

  const loadTopics = async () => {
    try {
      const list = await api.getTopics({ includeArchived });
      setAllTopics(list);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadTopics();
  }, [dataVersion, includeArchived]);

  useEffect(() => {
    const deepId = Number(searchParams.get('topicId'));
    if (deepId && !Number.isNaN(deepId)) {
      setInspectedTopicId(deepId);
    }
    const paramStatus = searchParams.get('status');
    if (paramStatus) {
      setStatusFilter(paramStatus);
    }
  }, [searchParams, setInspectedTopicId]);

  const handleQuickInlineStatus = async (topic: TopicSummaryDto, nextStatus: TopicStatus) => {
    if (topic.status === nextStatus) return;
    try {
      const needsManualFlag = nextStatus === 'Mastered' && !topic.evidence.meetsMasteryCriteria;
      await api.updateTopicStatus(
        topic.id,
        nextStatus,
        needsManualFlag,
        needsManualFlag ? 'Marked Mastered via Topic Status selector' : undefined
      );
      notify(`Updated "${topic.name}" → ${formatStatusLabel(nextStatus)}`);
      await Promise.all([refreshCoreData(), loadTopics()]);
    } catch (err: any) {
      notify(err.message || 'Failed to update status', 'error');
    }
  };

  const filteredTopics = useMemo(() => {
    const priorityRank: Record<PriorityLevel, number> = { Low: 1, Medium: 2, High: 3, Critical: 4 };
    return allTopics
      .filter((t) => {
        if (sectorFilter && t.sectorId !== Number(sectorFilter)) return false;
        if (techFilter && t.technologyId !== Number(techFilter)) return false;
        if (statusFilter && t.status !== statusFilter) return false;
        if (difficultyFilter && t.difficulty !== difficultyFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            t.name.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.technologyName.toLowerCase().includes(q) ||
            t.sectorName.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'study') return b.actualStudyMinutes - a.actualStudyMinutes;
        if (sortBy === 'evidence') return b.evidence.evidenceScorePercent - a.evidence.evidenceScorePercent;
        if (sortBy === 'priority') return priorityRank[b.priority] - priorityRank[a.priority];
        return a.name.localeCompare(b.name);
      });
  }, [allTopics, sectorFilter, techFilter, statusFilter, difficultyFilter, search, sortBy]);

  const grouped = useMemo(() => {
    if (groupBy === 'none') {
      return [{ key: 'All Topics', items: filteredTopics }];
    }
    const map = new Map<string, TopicSummaryDto[]>();
    filteredTopics.forEach((t) => {
      const k =
        groupBy === 'sector'
          ? t.sectorName
          : groupBy === 'technology'
          ? `${t.technologyName} (${t.sectorName})`
          : formatStatusLabel(t.status);
      const arr = map.get(k) || [];
      arr.push(t);
      map.set(k, arr);
    });
    return Array.from(map.entries()).map(([key, items]) => ({ key, items }));
  }, [filteredTopics, groupBy]);

  const openModal = async (topic?: TopicSummaryDto) => {
    if (topic) {
      setEditing(topic);
      setName(topic.name);
      setDescription(topic.description);
      setTechnologyId(topic.technologyId);
      setSubjectModuleId(topic.subjectModuleId ?? '');
      setParentTopicId(topic.parentTopicId ?? '');
      setDifficulty(topic.difficulty);
      setPriority(topic.priority);
      setStatus(topic.status);
      setForceOverride(topic.isManualStatusOverride);
      setOverrideReason(topic.manualOverrideReason || '');
      setEstimatedMinutes(topic.estimatedMinutes);
      try {
        const rels = await api.getRelationships(topic.id);
        setPrereqIds(
          rels
            .filter((r) => r.targetTopicId === topic.id && r.relationshipType === 'Prerequisite')
            .map((r) => r.sourceTopicId)
        );
      } catch {
        setPrereqIds([]);
      }
    } else {
      setEditing(null);
      setName('');
      setDescription('');
      setTechnologyId(technologies[0]?.id ?? '');
      setSubjectModuleId('');
      setParentTopicId('');
      setDifficulty('Intermediate');
      setPriority('High');
      setStatus('NotStarted');
      setForceOverride(false);
      setOverrideReason('');
      setEstimatedMinutes(90);
      setPrereqIds([]);
    }
    setModalOpen(true);
  };

  const selectedTechObj = technologies.find((t) => t.id === Number(technologyId));

  const handleCreateQuickTech = async () => {
    if (!newTechName.trim() || creatingTech) return;
    setCreatingTech(true);
    try {
      let targetSectorId: number;
      if (newTechSectorId === 'new' || sectors.length === 0) {
        const secTitle = newSectorName.trim() || 'Core Skills';
        const createdSec = await api.createSector({
          name: secTitle,
          description: `${secTitle} domain`,
          colorHex: '#5df0a8',
          iconName: 'Layers',
          displayOrder: sectors.length + 1,
        });
        targetSectorId = createdSec.id;
      } else {
        targetSectorId = Number(newTechSectorId);
      }

      const createdTech = await api.createTechnology({
        sectorId: targetSectorId,
        name: newTechName.trim(),
        description: `${newTechName.trim()} subject area`,
        category: 'Core',
        colorHex: '#5df0a8',
        displayOrder: technologies.length + 1,
      });

      await refreshCoreData();
      setTechnologyId(createdTech.id);
      setNewTechName('');
      setNewSectorName('');
      setShowNewTechForm(false);
      notify(`Added subject/technology "${createdTech.name}".`);
    } catch (err: any) {
      notify(err.message || 'Could not create technology', 'error');
    } finally {
      setCreatingTech(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingTopic) return;
    if (technologyId === '') {
      notify('Select or add a Technology / Subject first.', 'error');
      return;
    }
    const tech = technologies.find((t) => t.id === Number(technologyId));
    if (!tech) return;

    const payload = {
      name,
      description,
      sectorId: tech.sectorId,
      technologyId: tech.id,
      subjectModuleId: subjectModuleId === '' ? null : Number(subjectModuleId),
      parentTopicId: parentTopicId === '' ? null : Number(parentTopicId),
      difficulty,
      priority,
      status,
      forceManualStatusOverride: forceOverride,
      manualOverrideReason: overrideReason || null,
      estimatedMinutes: Number(estimatedMinutes),
      prerequisiteTopicIds: prereqIds,
    };

    setSavingTopic(true);
    try {
      if (editing) {
        await api.updateTopic(editing.id, payload);
        notify(`Updated central topic "${name}".`);
      } else {
        await api.createTopic(payload);
        notify(`Created central topic "${name}".`);
      }
      setModalOpen(false);
      await Promise.all([refreshCoreData(), loadTopics()]);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingTopic(false);
    }
  };

  const handleArchiveToggle = async (t: TopicSummaryDto) => {
    try {
      await api.archiveTopic(t.id, !t.isArchived);
      notify(t.isArchived ? `Restored "${t.name}".` : `Archived "${t.name}".`);
      await Promise.all([refreshCoreData(), loadTopics()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (t: TopicSummaryDto) => {
    if (!window.confirm(`Delete "${t.name}"? (Tip: Archiving is safer if this topic has learning history.)`)) {
      return;
    }
    try {
      await api.deleteTopic(t.id, false);
      notify(`Deleted "${t.name}".`);
      await Promise.all([refreshCoreData(), loadTopics()]);
    } catch (err: any) {
      if (window.confirm(`${err.message}\n\nConfirm permanent cascade delete anyway?`)) {
        await api.deleteTopic(t.id, true);
        notify(`Permanently deleted "${t.name}".`);
        await Promise.all([refreshCoreData(), loadTopics()]);
      }
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Topic Manager — Source of Truth</h1>
          <p className="page-subtitle">
            Every study session, journal explanation, practice assessment, revision schedule, project, and Hive Mind
            node references these central topic records.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal()}>
          <Plus size={15} /> Create Central Topic
        </button>
      </div>

      {/* Quick Status Filter Pills (1-Click Filter by Mastered, Have Problems, Needs Practice, etc.) */}
      <div className="flex-row flex-wrap" style={{ gap: 8 }}>
        {(
          [
            ['', 'All Statuses', allTopics.length],
            ['HaveProblems', 'Have Problems', allTopics.filter((t) => t.status === 'HaveProblems').length],
            ['NeedsPractice', 'Needs Practice', allTopics.filter((t) => t.status === 'NeedsPractice').length],
            ['Learning', 'Learning', allTopics.filter((t) => t.status === 'Learning').length],
            ['RevisionDue', 'Revision Due', allTopics.filter((t) => t.status === 'RevisionDue').length],
            ['Mastered', 'Mastered', allTopics.filter((t) => t.status === 'Mastered').length],
            ['NotStarted', 'Not Started', allTopics.filter((t) => t.status === 'NotStarted').length],
          ] as [string, string, number][]
        ).map(([stVal, lbl, cnt]) => {
          const active = statusFilter === stVal;
          return (
            <button
              key={stVal || 'all'}
              type="button"
              onClick={() => setStatusFilter(stVal)}
              className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
              style={{
                borderRadius: 999,
                padding: '6px 14px',
              }}
            >
              <span>{lbl}</span>
              <span
                style={{
                  opacity: 0.78,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                }}
              >
                ({cnt})
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter & Grouping Toolbar */}
      <div className="glass-card" style={{ padding: 16 }}>
        <div className="filter-toolbar" style={{ marginBottom: 0 }}>
          <input
            className="input"
            style={{ maxWidth: 260 }}
            placeholder="Search topic name, technology, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            style={{ maxWidth: 190 }}
            value={sectorFilter}
            onChange={(e) => {
              setSectorFilter(e.target.value);
              setTechFilter('');
            }}
          >
            <option value="">All Sectors</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select className="select" style={{ maxWidth: 185 }} value={techFilter} onChange={(e) => setTechFilter(e.target.value)}>
            <option value="">All Technologies</option>
            {technologies
              .filter((t) => !sectorFilter || t.sectorId === Number(sectorFilter))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
          <select className="select" style={{ maxWidth: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="NotStarted">Not Started</option>
            <option value="Learning">Learning</option>
            <option value="HaveProblems">Have Problems</option>
            <option value="NeedsPractice">Needs Practice</option>
            <option value="RevisionDue">Revision Due</option>
            <option value="Mastered">Mastered</option>
          </select>
          <select
            className="select"
            style={{ maxWidth: 150 }}
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
          >
            <option value="">All Difficulties</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
            <option value="Expert">Expert</option>
          </select>
          <select className="select" style={{ maxWidth: 155 }} value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
            <option value="name">Sort: Name</option>
            <option value="study">Sort: Study Time</option>
            <option value="evidence">Sort: Evidence %</option>
            <option value="priority">Sort: Priority</option>
          </select>
          <select className="select" style={{ maxWidth: 165 }} value={groupBy} onChange={(e) => setGroupBy(e.target.value as any)}>
            <option value="sector">Group: Sector</option>
            <option value="technology">Group: Technology</option>
            <option value="status">Group: Status</option>
            <option value="none">Group: Flat Table</option>
          </select>
          <label className="flex-row" style={{ fontSize: 12.5, color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Show Archived
          </label>
        </div>
      </div>

      {filteredTopics.length === 0 ? (
        <EmptyState
          title="No matching topics"
          description="Adjust your filters or create a new central topic record."
        />
      ) : (
        <div className="stack-lg">
          {grouped.map((g) => (
            <div key={g.key} className="glass-card stack-md">
              <div className="flex-between">
                <h2 style={{ margin: 0, fontSize: 17 }}>{g.key}</h2>
                <span className="badge">{g.items.length} topics</span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Topic</th>
                      <th>Technology</th>
                      <th>Status</th>
                      <th>Difficulty / Priority</th>
                      <th>Study Time</th>
                      <th>Evidence & Activity</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((t) => (
                      <tr key={t.id} style={{ opacity: t.isArchived ? 0.55 : 1 }}>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{
                              padding: 0,
                              fontWeight: 700,
                              fontSize: 14.5,
                              color: 'var(--text-primary)',
                              textAlign: 'left',
                            }}
                            onClick={() => setInspectedTopicId(t.id)}
                          >
                            {t.name}
                          </button>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 340 }}>
                            {t.description}
                          </div>
                        </td>
                        <td>
                          <span className="badge">{t.technologyName}</span>
                        </td>
                        <td>
                          <div className="stack-sm" style={{ gap: 5 }}>
                            <div className="flex-row" style={{ gap: 6 }}>
                              <StatusBadge status={t.status} manual={t.isManualStatusOverride} />
                            </div>
                            <select
                              className="select"
                              aria-label={`Change status for ${t.name}`}
                              value={t.status}
                              onChange={(e) => handleQuickInlineStatus(t, e.target.value as TopicStatus)}
                              style={{
                                padding: '4px 9px',
                                fontSize: 11.8,
                                borderRadius: 8,
                                maxWidth: 155,
                              }}
                            >
                              <option value="NotStarted">Not Started</option>
                              <option value="Learning">Learning</option>
                              <option value="HaveProblems">Have Problems</option>
                              <option value="NeedsPractice">Needs Practice</option>
                              <option value="RevisionDue">Revision Due</option>
                              <option value="Mastered">Mastered</option>
                            </select>
                            {t.evidence.gapWarnings.length > 0 && (
                              <div
                                className="flex-row"
                                style={{ fontSize: 11.2, color: 'var(--warning)' }}
                                title={t.evidence.gapWarnings.join(' | ')}
                              >
                                <AlertTriangle size={11} /> {t.evidence.gapWarnings.length} gap insight(s)
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="badge">{t.difficulty}</span>{' '}
                          <span className="badge">{t.priority}</span>
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                          <div>{formatMinutes(t.actualStudyMinutes)}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                            Est. {formatMinutes(t.estimatedMinutes)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: 12.5 }}>
                            <strong>{t.evidence.evidenceScorePercent}%</strong> Evidence
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                            {t.journalCount} Jrnl • {t.practiceCount} Prac • {t.appliedProjectCount} Proj •{' '}
                            {t.connectionCount} Links
                          </div>
                        </td>
                        <td>
                          <div className="flex-row">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setInspectedTopicId(t.id)}
                              title="Open 360 Dossier"
                            >
                              <Eye size={14} /> 360°
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openModal(t)}
                              aria-label="Edit topic"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleArchiveToggle(t)}
                              aria-label="Archive topic"
                            >
                              <Archive size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDelete(t)}
                              aria-label="Delete topic"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT CENTRAL TOPIC MODAL */}
      <Modal
        open={modalOpen}
        wide
        title={editing ? `Edit Topic: ${editing.name}` : 'Create Central Topic'}
        onClose={() => setModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleSave}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Topic Name</label>
              <input
                className="input"
                required
                placeholder="e.g., EF Core Change Tracker Internals"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <div className="flex-between">
                <label className="form-label">Technology / Subject</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 8px', fontSize: 11.5, color: 'var(--accent)' }}
                  onClick={() => {
                    setNewTechSectorId(sectors[0]?.id ?? 'new');
                    setShowNewTechForm((v) => !v);
                  }}
                >
                  {showNewTechForm ? 'Cancel' : '+ New Subject'}
                </button>
              </div>
              <select
                className="select"
                required
                value={technologyId}
                onChange={(e) => {
                  setTechnologyId(e.target.value ? Number(e.target.value) : '');
                  setSubjectModuleId('');
                }}
              >
                {technologies.length === 0 && <option value="">— Add a Subject below —</option>}
                {technologies.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name} — {tech.sectorName}
                  </option>
                ))}
              </select>

              {showNewTechForm && (
                <div className="glass-card stack-sm" style={{ padding: 12, marginTop: 6 }}>
                  <input
                    className="input"
                    placeholder="New Technology / Subject (e.g., Rust, System Design)"
                    value={newTechName}
                    onChange={(e) => setNewTechName(e.target.value)}
                  />
                  <select
                    className="select"
                    value={newTechSectorId}
                    onChange={(e) =>
                      setNewTechSectorId(e.target.value === 'new' ? 'new' : Number(e.target.value))
                    }
                  >
                    {sectors.map((s) => (
                      <option key={s.id} value={s.id}>
                        Sector: {s.name}
                      </option>
                    ))}
                    <option value="new">+ Create New Sector...</option>
                  </select>
                  {(newTechSectorId === 'new' || sectors.length === 0) && (
                    <input
                      className="input"
                      placeholder="New Sector Name (e.g., Distributed Systems)"
                      value={newSectorName}
                      onChange={(e) => setNewSectorName(e.target.value)}
                    />
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={creatingTech || !newTechName.trim()}
                    onClick={handleCreateQuickTech}
                  >
                    {creatingTech ? 'Adding...' : 'Save Subject'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Subject Module (Optional)</label>
              <select
                className="select"
                value={subjectModuleId}
                onChange={(e) => setSubjectModuleId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">None</option>
                {selectedTechObj?.subjectModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Parent Topic (Optional)</label>
              <select
                className="select"
                value={parentTopicId}
                onChange={(e) => setParentTopicId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">None (Top-Level)</option>
                {allTopics
                  .filter((t) => t.id !== editing?.id)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.technologyName})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid-4">
            <div className="form-group">
              <label className="form-label">Difficulty</label>
              <select
                className="select"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)}>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value as TopicStatus)}>
                <option value="NotStarted">Not Started</option>
                <option value="Learning">Learning</option>
                <option value="HaveProblems">Have Problems</option>
                <option value="NeedsPractice">Needs Practice</option>
                <option value="RevisionDue">Revision Due</option>
                <option value="Mastered">Mastered</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Estimated Minutes</label>
              <input
                type="number"
                className="input"
                min={5}
                max={5000}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          {status === 'Mastered' && (
            <div className="glass-card" style={{ padding: 12 }}>
              <label className="flex-row" style={{ cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={forceOverride}
                  onChange={(e) => setForceOverride(e.target.checked)}
                />
                <span>Explicit Manual Status Override (required if 4+ evidence pillars are not yet complete)</span>
              </label>
              {forceOverride && (
                <input
                  className="input"
                  style={{ marginTop: 8 }}
                  placeholder="Reason for manual override..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                />
              )}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="textarea"
              placeholder="Core engineering purpose and scope of this topic..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Prerequisites ({prereqIds.length} selected)</label>
            <div
              style={{
                maxHeight: 135,
                overflowY: 'auto',
                border: '1px solid var(--border-glass)',
                borderRadius: 11,
                padding: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {allTopics
                .filter((t) => t.id !== editing?.id)
                .map((t) => {
                  const active = prereqIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                      onClick={() =>
                        setPrereqIds((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                      }
                    >
                      {t.name}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingTopic}>
              {savingTopic ? 'Saving...' : editing ? 'Save Topic Changes' : 'Create Topic'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
