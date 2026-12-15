import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  GitBranch,
  GitCommit,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  GitHubRepoSyncDto,
  KanbanTaskStatus,
  PriorityLevel,
  ProjectCategory,
  ProjectDto,
  ProjectStatus,
  TopicApplicationLevel,
} from '../types/api';
import { formatDateShort, formatDateTimeShort, formatMinutes } from '../utils/formatters';
import { EmptyState, Modal, StatusBadge } from '../components/ui/Primitives';

interface TopicLinkFormItem {
  topicId: number;
  applicationLevel: TopicApplicationLevel;
  skillsDemonstrated: string;
}

export const ProjectsPage: React.FC = () => {
  const { topics, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams] = useSearchParams();

  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Project Upsert Modal
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [editingProj, setEditingProj] = useState<ProjectDto | null>(null);
  const [name, setName] = useState('');
  const [projectType, setProjectType] = useState<ProjectCategory>('MiniProject');
  const [status, setStatus] = useState<ProjectStatus>('InProgress');
  const [techStack, setTechStack] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [features, setFeatures] = useState('');
  const [requirements, setRequirements] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [gitHubUrl, setGitHubUrl] = useState('');
  const [deploymentUrl, setDeploymentUrl] = useState('');
  const [bugsAndSolutions, setBugsAndSolutions] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [topicLinks, setTopicLinks] = useState<TopicLinkFormItem[]>([]);
  const [linkCandidateId, setLinkCandidateId] = useState<number | ''>('');

  // Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskStatus, setTaskStatus] = useState<KanbanTaskStatus>('ToDo');
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('High');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [taskParentId, setTaskParentId] = useState<number | ''>('');

  // Live GitHub Repo Sync State
  const [quickRepoInput, setQuickRepoInput] = useState('');
  const [ghSync, setGhSync] = useState<GitHubRepoSyncDto | null>(null);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghImporting, setGhImporting] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);

  const loadProjects = async () => {
    try {
      const list = await api.getProjects({
        status: filterStatus || undefined,
        category: filterCategory || undefined,
      });
      setProjects(list);
      const paramId = Number(searchParams.get('projectId'));
      if (paramId && list.some((p) => p.id === paramId)) {
        setSelectedProjectId(paramId);
      } else if (list.length > 0 && (!selectedProjectId || !list.some((p) => p.id === selectedProjectId))) {
        setSelectedProjectId(list[0].id);
      }
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadProjects();
  }, [dataVersion, filterCategory, filterStatus]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || null;

  useEffect(() => {
    setQuickRepoInput(activeProject?.gitHubUrl || '');
    setGhSync(null);
    setGhError(null);
  }, [activeProject?.id, activeProject?.gitHubUrl]);

  const handleConnectAndSyncGitHub = async () => {
    if (!activeProject) return;
    const trimmedUrl = quickRepoInput.trim();
    if (!trimmedUrl) {
      notify('Enter a GitHub repository URL or owner/repo first.', 'error');
      return;
    }

    setGhLoading(true);
    setGhError(null);
    try {
      // Persist updated GitHub URL on the project if changed
      if (trimmedUrl !== (activeProject.gitHubUrl || '')) {
        const updatedProj = await api.updateProject(activeProject.id, {
          name: activeProject.name,
          projectType: activeProject.projectType,
          status: activeProject.status,
          technologyStack: activeProject.technologyStack,
          description: activeProject.description,
          objectives: activeProject.objectives,
          features: activeProject.features,
          requirements: activeProject.requirements,
          startDateUtc: activeProject.startDateUtc,
          targetCompletionDateUtc: activeProject.targetCompletionDateUtc,
          actualCompletionDateUtc: activeProject.actualCompletionDateUtc,
          gitHubUrl: trimmedUrl,
          deploymentUrl: activeProject.deploymentUrl,
          bugsAndSolutions: activeProject.bugsAndSolutions,
          lessonsLearned: activeProject.lessonsLearned,
          manualProgressPercent: activeProject.progressPercent,
          screenshots: activeProject.screenshots || [],
          topicLinks: activeProject.topics.map((t) => ({
            topicId: t.topicId,
            applicationLevel: t.applicationLevel,
            skillsDemonstrated: t.skillsDemonstrated,
            implementationNotes: t.implementationNotes,
          })),
        });
        setProjects((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)));
      }

      const syncRes = await api.syncProjectGitHub(activeProject.id, trimmedUrl);
      setGhSync(syncRes);
      notify(`Synced ${syncRes.fullName} from GitHub!`);
    } catch (err: any) {
      setGhError(
        err.message ||
          'Could not reach GitHub API. Check repository URL or add a Personal Access Token in Settings for private repos.'
      );
    } finally {
      setGhLoading(false);
    }
  };

  const handleImportIssuesToKanban = async () => {
    if (!activeProject) return;
    setGhImporting(true);
    try {
      const res = await api.importProjectGitHubIssues(activeProject.id);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      notify(
        res.importedCount > 0
          ? `Imported ${res.importedCount} open GitHub issue(s) into Kanban To Do!`
          : `All open issues are already on your Kanban board (${res.skippedDuplicateCount} skipped).`
      );
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message || 'Failed to import GitHub issues', 'error');
    } finally {
      setGhImporting(false);
    }
  };

  const openProjectModal = (proj?: ProjectDto) => {
    if (proj) {
      setEditingProj(proj);
      setName(proj.name);
      setProjectType(proj.projectType);
      setStatus(proj.status);
      setTechStack(proj.technologyStack);
      setDescription(proj.description);
      setObjectives(proj.objectives);
      setFeatures(proj.features);
      setRequirements(proj.requirements);
      setTargetDate(proj.targetCompletionDateUtc ? proj.targetCompletionDateUtc.slice(0, 10) : '');
      setGitHubUrl(proj.gitHubUrl || '');
      setDeploymentUrl(proj.deploymentUrl || '');
      setBugsAndSolutions(proj.bugsAndSolutions);
      setLessonsLearned(proj.lessonsLearned);
      setTopicLinks(
        proj.topics.map((t) => ({
          topicId: t.topicId,
          applicationLevel: t.applicationLevel,
          skillsDemonstrated: t.skillsDemonstrated,
        }))
      );
    } else {
      setEditingProj(null);
      setName('');
      setProjectType('MiniProject');
      setStatus('InProgress');
      setTechStack('C#, ASP.NET Core, EF Core, SQL Server, React, TypeScript');
      setDescription('');
      setObjectives('');
      setFeatures('');
      setRequirements('');
      setTargetDate('');
      setGitHubUrl('');
      setDeploymentUrl('');
      setBugsAndSolutions('');
      setLessonsLearned('');
      setTopicLinks([]);
    }
    setLinkCandidateId(topics[0]?.id ?? '');
    setProjModalOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name,
      projectType,
      status,
      technologyStack: techStack,
      description,
      objectives,
      features,
      requirements,
      targetCompletionDateUtc: targetDate ? new Date(targetDate).toISOString() : null,
      gitHubUrl: gitHubUrl || null,
      deploymentUrl: deploymentUrl || null,
      bugsAndSolutions,
      lessonsLearned,
      manualProgressPercent: status === 'Completed' ? 100 : 0,
      screenshots: [],
      topicLinks: topicLinks.map((l) => ({
        topicId: l.topicId,
        applicationLevel: l.applicationLevel,
        skillsDemonstrated: l.skillsDemonstrated,
        implementationNotes: '',
      })),
    };

    try {
      let saved: ProjectDto;
      if (editingProj) {
        saved = await api.updateProject(editingProj.id, payload);
        notify(`Updated project "${saved.name}".`);
      } else {
        saved = await api.createProject(payload);
        notify(`Created project "${saved.name}".`);
      }
      setProjModalOpen(false);
      setSelectedProjectId(saved.id);
      await Promise.all([refreshCoreData(), loadProjects()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    try {
      const updated = await api.createProjectTask(activeProject.id, {
        parentTaskId: taskParentId === '' ? null : Number(taskParentId),
        title: taskTitle,
        description: taskDesc,
        kanbanStatus: taskStatus,
        priority: taskPriority,
        deadlineUtc: taskDeadline ? new Date(taskDeadline).toISOString() : null,
      });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setTaskModalOpen(false);
      setTaskTitle('');
      setTaskDesc('');
      notify('Added Kanban task.');
      await refreshCoreData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const moveTask = async (taskId: number, nextStatus: KanbanTaskStatus) => {
    if (!activeProject) return;
    const prevProjects = projects;

    // 0ms optimistic Kanban move so cloud latency never stalls drag/click workflow
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== activeProject.id) return p;
        const nextTasks = p.tasks.map((t) =>
          t.id === taskId ? { ...t, kanbanStatus: nextStatus } : t
        );
        const doneCount = nextTasks.filter((t) => t.kanbanStatus === 'Done').length;
        const pct = nextTasks.length > 0 ? Math.round((doneCount * 100) / nextTasks.length) : p.progressPercent;
        return { ...p, tasks: nextTasks, progressPercent: pct };
      })
    );

    try {
      const updated = await api.updateProjectTaskStatus(activeProject.id, taskId, nextStatus);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      void refreshCoreData();
    } catch (err: any) {
      setProjects(prevProjects);
      notify(err.message, 'error');
    }
  };

  const deleteTask = async (taskId: number) => {
    if (!activeProject) return;
    const updated = await api.deleteProjectTask(activeProject.id, taskId);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await refreshCoreData();
  };

  const addTopicLinkRow = () => {
    if (linkCandidateId === '') return;
    const id = Number(linkCandidateId);
    if (topicLinks.some((x) => x.topicId === id)) return;
    setTopicLinks((prev) => [
      ...prev,
      { topicId: id, applicationLevel: 'Applied', skillsDemonstrated: '' },
    ]);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects & Coding Practice</h1>
          <p className="page-subtitle">
            Bridge theory into working software. Distinguish concepts you have merely studied from topics genuinely
            implemented in production-grade code.
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <select className="select" style={{ width: 185 }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
            <option value="">All Project Types</option>
            <option value="CodingExercise">Coding Exercises</option>
            <option value="PracticeAssignment">Practice Assignments</option>
            <option value="MiniProject">Mini-Projects</option>
            <option value="PortfolioProject">Portfolio Projects</option>
          </select>
          <select className="select" style={{ width: 160 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="Planned">Planned</option>
            <option value="InProgress">In Progress</option>
            <option value="OnHold">On Hold</option>
            <option value="Completed">Completed</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openProjectModal()}>
            <Plus size={15} /> New Project / Exercise
          </button>
        </div>
      </div>

      {/* Project Selector Cards */}
      {projects.length === 0 ? (
        <EmptyState
          title="No projects or coding exercises yet"
          description="Create an exercise, mini-project, or portfolio application and link the central topics it demonstrates."
          action={
            <button type="button" className="btn btn-primary" onClick={() => openProjectModal()}>
              Create First Project
            </button>
          }
        />
      ) : (
        <>
          <div className="grid-3">
            {projects.map((p) => (
              <div
                key={p.id}
                className={`glass-card interactive ${p.id === selectedProjectId ? 'accent-glow' : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedProjectId(p.id)}
              >
                <div className="flex-between" style={{ marginBottom: 6 }}>
                  <span className="badge">{p.projectType}</span>
                  <span className="badge">{p.status}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: 16.5, marginBottom: 4 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 8 }}>{p.technologyStack}</div>
                <div className="progress-track" style={{ marginBottom: 6 }}>
                  <div className="progress-fill" style={{ width: `${p.progressPercent}%` }} />
                </div>
                <div className="flex-between" style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                  <span>{p.progressPercent}% Complete</span>
                  <span>
                    {p.topics.filter((t) => t.applicationLevel === 'Applied').length} Applied Topics •{' '}
                    {formatMinutes(p.totalStudyMinutes)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {activeProject && (
            <div className="stack-lg">
              {/* Active Project Header & Details */}
              <div className="glass-card stack-md">
                <div className="flex-between flex-wrap">
                  <div>
                    <div className="flex-row flex-wrap" style={{ marginBottom: 6 }}>
                      <span className="badge">{activeProject.projectType}</span>
                      <span className="badge">{activeProject.status}</span>
                      {activeProject.targetCompletionDateUtc && (
                        <span className="badge">Target: {formatDateShort(activeProject.targetCompletionDateUtc)}</span>
                      )}
                      {activeProject.isDemo && <span className="badge">Demo</span>}
                    </div>
                    <h2 style={{ margin: 0, fontSize: 22 }}>{activeProject.name}</h2>
                    <p style={{ margin: '6px 0 0', color: 'var(--text-muted)' }}>{activeProject.description}</p>
                  </div>

                  <div className="flex-row flex-wrap">
                    {activeProject.gitHubUrl && (
                      <a href={activeProject.gitHubUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
                        <ExternalLink size={14} /> GitHub
                      </a>
                    )}
                    {activeProject.deploymentUrl && (
                      <a href={activeProject.deploymentUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
                        <ExternalLink size={14} /> Live Demo
                      </a>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => openProjectModal(activeProject)}>
                      <Edit3 size={14} /> Edit Project & Topics
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        if (!window.confirm(`Delete project "${activeProject.name}"?`)) return;
                        await api.deleteProject(activeProject.id);
                        notify('Deleted project.');
                        await Promise.all([refreshCoreData(), loadProjects()]);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* LIVE GITHUB REPOSITORY INTEGRATION PANEL */}
                <div
                  style={{
                    padding: '16px 18px',
                    borderRadius: 16,
                    background: 'rgba(5, 9, 22, 0.55)',
                    border: '1px solid var(--line-strong)',
                  }}
                  className="stack-md"
                >
                  <div className="flex-between flex-wrap" style={{ gap: 10 }}>
                    <div className="flex-row" style={{ gap: 8 }}>
                      <GitBranch size={17} style={{ color: 'var(--accent)' }} />
                      <strong style={{ fontSize: 14.5 }}>GitHub Repository Sync</strong>
                      {ghSync && (
                        <span className="badge status-Mastered">
                          {ghSync.isPrivate ? 'Private Repo' : 'Public Repo'} · {ghSync.defaultBranch}
                        </span>
                      )}
                    </div>

                    <div className="flex-row flex-wrap" style={{ gap: 8, flex: 1, justifyContent: 'flex-end' }}>
                      <input
                        className="input"
                        style={{ maxWidth: 330, padding: '7px 12px', fontSize: 12.8 }}
                        placeholder="https://github.com/owner/repo or owner/repo"
                        value={quickRepoInput}
                        onChange={(e) => setQuickRepoInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={ghLoading}
                        onClick={handleConnectAndSyncGitHub}
                      >
                        <RefreshCw size={13} /> {ghLoading ? 'Syncing...' : 'Connect & Sync'}
                      </button>
                      {ghSync && ghSync.openIssues.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={ghImporting}
                          onClick={handleImportIssuesToKanban}
                        >
                          <Download size={13} />{' '}
                          {ghImporting ? 'Importing...' : `Import ${ghSync.openIssues.length} Issue(s) → Kanban`}
                        </button>
                      )}
                    </div>
                  </div>

                  {ghError && (
                    <div
                      style={{
                        fontSize: 12.5,
                        color: 'var(--warning)',
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: 'rgba(245, 158, 11, 0.09)',
                        border: '1px solid rgba(245, 158, 11, 0.25)',
                      }}
                    >
                      {ghError}
                    </div>
                  )}

                  {ghSync ? (
                    <div className="stack-md">
                      <div className="flex-between flex-wrap" style={{ gap: 12, fontSize: 12.5 }}>
                        <div className="flex-row flex-wrap" style={{ gap: 10 }}>
                          <a
                            href={ghSync.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ fontWeight: 800, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}
                          >
                            {ghSync.fullName} ↗
                          </a>
                          <span className="badge">{ghSync.primaryLanguage}</span>
                          <span className="badge">
                            <Star size={11} /> {ghSync.stargazersCount}
                          </span>
                          <span className="badge">Forks: {ghSync.forksCount}</span>
                          <span className="badge">Open Issues: {ghSync.openIssuesCount}</span>
                        </div>
                        {ghSync.pushedAtUtc && (
                          <span style={{ color: 'var(--muted)' }}>
                            Last pushed: {formatDateTimeShort(ghSync.pushedAtUtc)}
                          </span>
                        )}
                      </div>

                      {ghSync.recentCommits.length > 0 && (
                        <div className="stack-sm">
                          <div className="stat-label">Latest Repository Commits</div>
                          {ghSync.recentCommits.map((c) => (
                            <div
                              key={c.sha}
                              className="flex-between flex-wrap"
                              style={{
                                padding: '8px 12px',
                                borderRadius: 10,
                                background: 'rgba(255,255,255,0.025)',
                                border: '1px solid var(--line)',
                                fontSize: 12.5,
                                gap: 8,
                              }}
                            >
                              <div className="flex-row" style={{ gap: 8, minWidth: 0, flex: 1 }}>
                                <GitCommit size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                <a
                                  href={c.htmlUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{
                                    fontFamily: 'var(--font-mono)',
                                    color: 'var(--accent)',
                                    fontSize: 11.5,
                                    flexShrink: 0,
                                  }}
                                >
                                  {c.shortSha}
                                </a>
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {c.message}
                                </span>
                              </div>
                              <span style={{ fontSize: 11.5, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                                {c.authorName} · {formatDateShort(c.committedAtUtc)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12.3, color: 'var(--muted)' }}>
                      Paste your GitHub repository (`owner/repo` or full URL) and click <strong>Connect & Sync</strong>{' '}
                      to pull live commits, repository stats, and import open issues into your Kanban board.
                    </div>
                  )}
                </div>

                {/* KANBAN WORKFLOW */}
                <div className="flex-between" style={{ marginTop: 8 }}>
                  <h3 className="section-title" style={{ margin: 0 }}>
                    Kanban Execution Board ({activeProject.tasks.length} tasks)
                  </h3>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setTaskParentId('');
                      setTaskStatus('ToDo');
                      setTaskModalOpen(true);
                    }}
                  >
                    <Plus size={14} /> Add Task / Subtask
                  </button>
                </div>

                <div className="kanban-grid">
                  {(
                    [
                      ['ToDo', 'To Do'],
                      ['Doing', 'Doing'],
                      ['Done', 'Done'],
                    ] as [KanbanTaskStatus, string][]
                  ).map(([colKey, colLabel]) => {
                    const colTasks = activeProject.tasks.filter((t) => t.kanbanStatus === colKey);
                    return (
                      <div key={colKey} className="kanban-column stack-sm">
                        <div className="flex-between" style={{ marginBottom: 6 }}>
                          <strong>{colLabel}</strong>
                          <span className="badge">{colTasks.length}</span>
                        </div>
                        {colTasks.map((t) => (
                          <div key={t.id} className="glass-card" style={{ padding: 12 }}>
                            <div className="flex-between" style={{ alignItems: 'flex-start', gap: 6 }}>
                              <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                                {t.parentTaskId ? '↳ ' : ''}
                                {t.title}
                              </div>
                              <span className="badge">{t.priority}</span>
                            </div>
                            {t.description && (
                              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                                {t.description}
                              </div>
                            )}
                            {t.deadlineUtc && (
                              <div style={{ fontSize: 11.5, color: 'var(--warning)', marginTop: 4 }}>
                                Due {formatDateShort(t.deadlineUtc)}
                              </div>
                            )}
                            <div className="flex-between" style={{ marginTop: 10 }}>
                              <div className="flex-row" style={{ gap: 4 }}>
                                {colKey !== 'ToDo' && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => moveTask(t.id, colKey === 'Done' ? 'Doing' : 'ToDo')}
                                    title="Move left"
                                  >
                                    <ArrowLeft size={13} />
                                  </button>
                                )}
                                {colKey !== 'Done' && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => moveTask(t.id, colKey === 'ToDo' ? 'Doing' : 'Done')}
                                    title="Advance task"
                                  >
                                    <ArrowRight size={13} />
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => deleteTask(t.id)}
                                aria-label="Delete task"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TOPIC CONNECTIONS (APPLIED vs PRACTICED vs STUDIED) + ENGINEERING LOGS */}
              <div className="grid-2">
                <div className="glass-card stack-md">
                  <div className="flex-between">
                    <h3 className="section-title" style={{ margin: 0 }}>
                      Connected Central Topics ({activeProject.topics.length})
                    </h3>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Applied vs. Practiced vs. Studied
                    </span>
                  </div>
                  {activeProject.topics.length === 0 ? (
                    <div style={{ color: 'var(--text-subtle)', fontSize: 13 }}>
                      Edit this project to link the central topics applied in its implementation.
                    </div>
                  ) : (
                    <div className="stack-sm">
                      {activeProject.topics.map((pt) => (
                        <div
                          key={pt.topicId}
                          className="glass-card"
                          style={{ padding: 12, cursor: 'pointer' }}
                          onClick={() => setInspectedTopicId(pt.topicId)}
                        >
                          <div className="flex-between">
                            <span className="flex-row">
                              {pt.applicationLevel === 'Applied' && (
                                <CheckCircle2 size={14} style={{ color: 'var(--accent)' }} />
                              )}
                              <strong>{pt.topicName}</strong>
                              <span className="badge">{pt.technologyName}</span>
                            </span>
                            <div className="flex-row">
                              <span
                                className="badge"
                                style={
                                  pt.applicationLevel === 'Applied'
                                    ? { borderColor: 'var(--accent-border)', color: 'var(--accent)' }
                                    : undefined
                                }
                              >
                                {pt.applicationLevel === 'Applied'
                                  ? 'Genuinely Applied'
                                  : pt.applicationLevel === 'Practiced'
                                  ? 'Practiced'
                                  : 'Studied Only'}
                              </span>
                              <StatusBadge status={pt.topicStatus} />
                            </div>
                          </div>
                          {pt.skillsDemonstrated && (
                            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 5 }}>
                              Skills demonstrated: {pt.skillsDemonstrated}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="glass-card stack-md">
                  <h3 className="section-title" style={{ margin: 0 }}>
                    Engineering Log — Bugs, Solutions & Lessons Learned
                  </h3>
                  <div>
                    <div className="stat-label" style={{ marginBottom: 4 }}>
                      Objectives & Features
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'pre-line' }}>
                      {activeProject.objectives || '—'}
                      {activeProject.features ? `\n${activeProject.features}` : ''}
                    </div>
                  </div>
                  <div>
                    <div className="stat-label" style={{ marginBottom: 4, color: 'var(--warning)' }}>
                      Bugs Encountered & Root-Cause Solutions
                    </div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-line' }}>
                      {activeProject.bugsAndSolutions || 'No bugs logged yet.'}
                    </div>
                  </div>
                  <div>
                    <div className="stat-label" style={{ marginBottom: 4, color: 'var(--accent)' }}>
                      Lessons Learned
                    </div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-line' }}>
                      {activeProject.lessonsLearned || 'No lessons documented yet.'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* CREATE / EDIT PROJECT MODAL */}
      <Modal
        open={projModalOpen}
        wide
        title={editingProj ? `Edit Project: ${editingProj.name}` : 'Create Project or Coding Exercise'}
        onClose={() => setProjModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleSaveProject}>
          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Project Name</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="select"
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectCategory)}
              >
                <option value="CodingExercise">Small Coding Exercise</option>
                <option value="PracticeAssignment">Practice Assignment</option>
                <option value="MiniProject">Mini-Project</option>
                <option value="PortfolioProject">Major Portfolio Project</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                <option value="Planned">Planned</option>
                <option value="InProgress">In Progress</option>
                <option value="OnHold">On Hold</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Technology Stack</label>
              <input className="input" value={techStack} onChange={(e) => setTechStack(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Target Completion Date</label>
              <input
                type="date"
                className="input"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Objectives & Requirements</label>
              <textarea className="textarea" value={objectives} onChange={(e) => setObjectives(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Key Features</label>
              <textarea className="textarea" value={features} onChange={(e) => setFeatures(e.target.value)} />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">GitHub Repository URL</label>
              <input className="input" value={gitHubUrl} onChange={(e) => setGitHubUrl(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Deployment URL</label>
              <input className="input" value={deploymentUrl} onChange={(e) => setDeploymentUrl(e.target.value)} />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Bugs & Root-Cause Solutions</label>
              <textarea
                className="textarea"
                value={bugsAndSolutions}
                onChange={(e) => setBugsAndSolutions(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Lessons Learned</label>
              <textarea
                className="textarea"
                value={lessonsLearned}
                onChange={(e) => setLessonsLearned(e.target.value)}
              />
            </div>
          </div>

          {/* Topic Connections Builder */}
          <div className="glass-card stack-sm" style={{ padding: 14 }}>
            <div className="form-label">Connect Central Topics (Distinguish Studied vs. Practiced vs. Applied)</div>
            <div className="flex-row">
              <select
                className="select"
                value={linkCandidateId}
                onChange={(e) => setLinkCandidateId(Number(e.target.value))}
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.technologyName})
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-sm" onClick={addTopicLinkRow}>
                <Plus size={14} /> Link Topic
              </button>
            </div>

            {topicLinks.map((lnk, idx) => {
              const tObj = topics.find((t) => t.id === lnk.topicId);
              return (
                <div key={lnk.topicId} className="grid-3" style={{ alignItems: 'center', marginTop: 6 }}>
                  <strong style={{ fontSize: 13 }}>{tObj?.name || `#${lnk.topicId}`}</strong>
                  <select
                    className="select"
                    value={lnk.applicationLevel}
                    onChange={(e) => {
                      const copy = [...topicLinks];
                      copy[idx].applicationLevel = e.target.value as TopicApplicationLevel;
                      setTopicLinks(copy);
                    }}
                  >
                    <option value="Applied">Genuinely Applied in Code</option>
                    <option value="Practiced">Practiced</option>
                    <option value="Studied">Merely Studied</option>
                  </select>
                  <div className="flex-row">
                    <input
                      className="input"
                      placeholder="Skills demonstrated..."
                      value={lnk.skillsDemonstrated}
                      onChange={(e) => {
                        const copy = [...topicLinks];
                        copy[idx].skillsDemonstrated = e.target.value;
                        setTopicLinks(copy);
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setTopicLinks((prev) => prev.filter((x) => x.topicId !== lnk.topicId))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setProjModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingProj ? 'Save Project' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD KANBAN TASK MODAL */}
      <Modal open={taskModalOpen} title="Add Kanban Task or Subtask" onClose={() => setTaskModalOpen(false)}>
        <form className="stack-md" onSubmit={handleCreateTask}>
          <div className="form-group">
            <label className="form-label">Task Title</label>
            <input
              className="input"
              required
              placeholder="e.g., Add DTO validation tests for POST /api/issues"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
            />
          </div>
          <div className="grid-3">
            <div className="form-group">
              <label className="form-label">Column</label>
              <select
                className="select"
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value as KanbanTaskStatus)}
              >
                <option value="ToDo">To Do</option>
                <option value="Doing">Doing</option>
                <option value="Done">Done</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select
                className="select"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Deadline (Optional)</label>
              <input
                type="date"
                className="input"
                value={taskDeadline}
                onChange={(e) => setTaskDeadline(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Parent Task (Optional — makes this a Subtask)</label>
            <select
              className="select"
              value={taskParentId}
              onChange={(e) => setTaskParentId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">None (Top-Level Task)</option>
              {activeProject?.tasks
                .filter((t) => !t.parentTaskId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="textarea" value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} />
          </div>
          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setTaskModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
