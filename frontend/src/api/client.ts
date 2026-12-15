import type {
  ActiveTimerStateDto,
  AnalyticsOverviewDto,
  AuthResponseDto,
  AuthUserDto,
  CodeSnippetDto,
  DailyAnalyticsBreakdownDto,
  DashboardSummaryDto,
  DoubtRecordDto,
  GitHubIssueImportResultDto,
  GitHubRepoSyncDto,
  GlobalSearchHitDto,
  HiveMindPayloadDto,
  JournalEntryDto,
  LearningChangelogDto,
  LearningGoalDto,
  LearningPathDto,
  NotificationReminderDto,
  PracticePromptDto,
  PracticeRecordDto,
  ProjectDto,
  ResourceDto,
  RevisionQueuePayload,
  RevisionRecordDto,
  RevisionScheduleDto,
  SectorDto,
  StudySessionDto,
  SubjectModuleDto,
  TechnologyDto,
  TopicDetailDto,
  TopicRelationshipDto,
  TopicStatus,
  TopicSummaryDto,
  UserSettingsDto,
} from '../types/api';

function resolveApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').trim();
  if (!raw) return '/api';
  const trimmed = raw.replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

const API_BASE = resolveApiBase();
const AUTH_TOKEN_KEY = 'carbon_auth_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const tzOffsetMinutes = String(-new Date().getTimezoneOffset());
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Timezone-Offset-Minutes': tzOffsetMinutes,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401 && !path.startsWith('/auth/')) {
    setAuthToken(null);
    window.dispatchEvent(new CustomEvent('carbon-unauthorized'));
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        message = errBody.detail;
      } else if (errBody?.title) {
        message = errBody.title;
      } else if (errBody?.errors) {
        const firstKey = Object.keys(errBody.errors)[0];
        if (firstKey && Array.isArray(errBody.errors[firstKey])) {
          message = errBody.errors[firstKey][0];
        }
      }
    } catch {
      // ignore non-json error payloads
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Authentication & Onboarding
  register: (body: { email: string; password: string; displayName: string; template: string }) =>
    request<AuthResponseDto>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponseDto>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  loginDemo: () => request<AuthResponseDto>('/auth/demo', { method: 'POST' }),
  getMe: () => request<AuthUserDto>('/auth/me'),
  applyOnboardingTemplate: (template: string) =>
    request<AuthUserDto>('/auth/onboarding', { method: 'POST', body: JSON.stringify({ template }) }),

  // Dashboard & Analytics
  getDashboard: () => request<DashboardSummaryDto>('/dashboard'),
  getAnalytics: () => request<AnalyticsOverviewDto>('/analytics'),
  getDailyAnalytics: (date?: string) =>
    request<DailyAnalyticsBreakdownDto>(`/analytics/daily${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  // Hierarchy
  getSectors: () => request<SectorDto[]>('/sectors'),
  createSector: (body: Record<string, unknown>) =>
    request<SectorDto>('/sectors', { method: 'POST', body: JSON.stringify(body) }),
  updateSector: (id: number, body: Record<string, unknown>) =>
    request<SectorDto>(`/sectors/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSector: (id: number) => request<void>(`/sectors/${id}`, { method: 'DELETE' }),

  getTechnologies: (sectorId?: number) =>
    request<TechnologyDto[]>(`/technologies${sectorId ? `?sectorId=${sectorId}` : ''}`),
  createTechnology: (body: Record<string, unknown>) =>
    request<TechnologyDto>('/technologies', { method: 'POST', body: JSON.stringify(body) }),
  updateTechnology: (id: number, body: Record<string, unknown>) =>
    request<TechnologyDto>(`/technologies/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTechnology: (id: number) => request<void>(`/technologies/${id}`, { method: 'DELETE' }),
  createModule: (body: Record<string, unknown>) =>
    request<SubjectModuleDto>('/modules', { method: 'POST', body: JSON.stringify(body) }),

  // Central Topics & Relationships
  getTopics: (params?: {
    sectorId?: number;
    technologyId?: number;
    status?: string;
    difficulty?: string;
    search?: string;
    includeArchived?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.sectorId) qs.set('sectorId', String(params.sectorId));
    if (params?.technologyId) qs.set('technologyId', String(params.technologyId));
    if (params?.status) qs.set('status', params.status);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.search) qs.set('search', params.search);
    if (params?.includeArchived) qs.set('includeArchived', 'true');
    const q = qs.toString();
    return request<TopicSummaryDto[]>(`/topics${q ? `?${q}` : ''}`);
  },
  getTopicDetail: (id: number) => request<TopicDetailDto>(`/topics/${id}`),
  createTopic: (body: Record<string, unknown>) =>
    request<TopicSummaryDto>('/topics', { method: 'POST', body: JSON.stringify(body) }),
  updateTopic: (id: number, body: Record<string, unknown>) =>
    request<TopicSummaryDto>(`/topics/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  updateTopicStatus: (id: number, status: TopicStatus, forceManualOverride = false, overrideReason?: string) =>
    request<TopicSummaryDto>(`/topics/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, forceManualOverride, overrideReason }),
    }),
  archiveTopic: (id: number, archive = true) =>
    request<TopicSummaryDto>(`/topics/${id}/archive?archive=${archive}`, { method: 'POST' }),
  deleteTopic: (id: number, confirmCascade = false) =>
    request<void>(`/topics/${id}?confirmCascade=${confirmCascade}`, { method: 'DELETE' }),

  getRelationships: (topicId?: number) =>
    request<TopicRelationshipDto[]>(`/relationships${topicId ? `?topicId=${topicId}` : ''}`),
  createRelationship: (body: Record<string, unknown>) =>
    request<TopicRelationshipDto>('/relationships', { method: 'POST', body: JSON.stringify(body) }),
  deleteRelationship: (id: number) => request<void>(`/relationships/${id}`, { method: 'DELETE' }),

  // Roadmap
  getRoadmapPaths: () => request<LearningPathDto[]>('/roadmap/paths'),
  createRoadmapPath: (body: Record<string, unknown>) =>
    request<LearningPathDto>('/roadmap/paths', { method: 'POST', body: JSON.stringify(body) }),
  updateRoadmapPath: (id: number, body: Record<string, unknown>) =>
    request<LearningPathDto>(`/roadmap/paths/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  activateRoadmapPath: (id: number) =>
    request<LearningPathDto>(`/roadmap/paths/${id}/activate`, { method: 'POST' }),
  deleteRoadmapPath: (id: number) => request<void>(`/roadmap/paths/${id}`, { method: 'DELETE' }),
  addTopicToPath: (pathId: number, body: Record<string, unknown>) =>
    request<LearningPathDto>(`/roadmap/paths/${pathId}/steps`, { method: 'POST', body: JSON.stringify(body) }),
  reorderPathSteps: (pathId: number, orderedStepIds: number[]) =>
    request<LearningPathDto>(`/roadmap/paths/${pathId}/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedStepIds }),
    }),
  removePathStep: (pathId: number, stepId: number) =>
    request<LearningPathDto>(`/roadmap/paths/${pathId}/steps/${stepId}`, { method: 'DELETE' }),

  // Study Timer & Sessions
  getTimerState: () => request<ActiveTimerStateDto>('/timer/state'),
  startTimer: (body: Record<string, unknown>) =>
    request<ActiveTimerStateDto>('/timer/start', { method: 'POST', body: JSON.stringify(body) }),
  pauseTimer: () => request<ActiveTimerStateDto>('/timer/pause', { method: 'POST' }),
  resumeTimer: () => request<ActiveTimerStateDto>('/timer/resume', { method: 'POST' }),
  switchTimerPhase: () => request<ActiveTimerStateDto>('/timer/phase', { method: 'POST' }),
  updateTimerDraft: (body: Record<string, unknown>) =>
    request<ActiveTimerStateDto>('/timer/draft', { method: 'PUT', body: JSON.stringify(body) }),
  restartTimer: () => request<ActiveTimerStateDto>('/timer/restart', { method: 'POST' }),
  discardTimer: () => request<ActiveTimerStateDto>('/timer/discard', { method: 'POST' }),
  stopTimer: (body: Record<string, unknown>) =>
    request<StudySessionDto>('/timer/stop', { method: 'POST', body: JSON.stringify(body) }),

  getSessions: (params?: {
    topicId?: number;
    technologyId?: number;
    projectId?: number;
    sessionType?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.technologyId) qs.set('technologyId', String(params.technologyId));
    if (params?.projectId) qs.set('projectId', String(params.projectId));
    if (params?.sessionType) qs.set('sessionType', params.sessionType);
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<StudySessionDto[]>(`/sessions${q ? `?${q}` : ''}`);
  },
  createSession: (body: Record<string, unknown>) =>
    request<StudySessionDto>('/sessions', { method: 'POST', body: JSON.stringify(body) }),
  updateSession: (id: number, body: Record<string, unknown>) =>
    request<StudySessionDto>(`/sessions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSession: (id: number) => request<void>(`/sessions/${id}`, { method: 'DELETE' }),

  // Knowledge Journal
  getJournalEntries: (params?: { topicId?: number; sectorId?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.sectorId) qs.set('sectorId', String(params.sectorId));
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<JournalEntryDto[]>(`/journal${q ? `?${q}` : ''}`);
  },
  getJournalEntry: (id: number) => request<JournalEntryDto>(`/journal/${id}`),
  createJournalEntry: (body: Record<string, unknown>) =>
    request<JournalEntryDto>('/journal', { method: 'POST', body: JSON.stringify(body) }),
  updateJournalEntry: (id: number, body: Record<string, unknown>) =>
    request<JournalEntryDto>(`/journal/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  restoreJournalVersion: (id: number, versionNumber: number) =>
    request<JournalEntryDto>(`/journal/${id}/restore/${versionNumber}`, { method: 'POST' }),
  deleteJournalEntry: (id: number) => request<void>(`/journal/${id}`, { method: 'DELETE' }),

  // Practice & Revisions
  getPracticePrompts: (params?: { topicId?: number; practiceType?: string }) => {
    const qs = new URLSearchParams();
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.practiceType) qs.set('practiceType', params.practiceType);
    const q = qs.toString();
    return request<PracticePromptDto[]>(`/practice/prompts${q ? `?${q}` : ''}`);
  },
  createPracticePrompt: (body: Record<string, unknown>) =>
    request<PracticePromptDto>('/practice/prompts', { method: 'POST', body: JSON.stringify(body) }),
  deletePracticePrompt: (id: number) => request<void>(`/practice/prompts/${id}`, { method: 'DELETE' }),

  getPracticeRecords: (params?: { topicId?: number; practiceType?: string; outcome?: string }) => {
    const qs = new URLSearchParams();
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.practiceType) qs.set('practiceType', params.practiceType);
    if (params?.outcome) qs.set('outcome', params.outcome);
    const q = qs.toString();
    return request<PracticeRecordDto[]>(`/practice/records${q ? `?${q}` : ''}`);
  },
  createPracticeRecord: (body: Record<string, unknown>) =>
    request<PracticeRecordDto>('/practice/records', { method: 'POST', body: JSON.stringify(body) }),
  deletePracticeRecord: (id: number) => request<void>(`/practice/records/${id}`, { method: 'DELETE' }),

  getRevisionQueue: () => request<RevisionQueuePayload>('/revisions/queue'),
  scheduleRevision: (topicId: number, inDays?: number) =>
    request<RevisionScheduleDto>(`/revisions/schedule/${topicId}${inDays ? `?inDays=${inDays}` : ''}`, {
      method: 'POST',
    }),
  completeRevision: (body: Record<string, unknown>) =>
    request<RevisionRecordDto>('/revisions/complete', { method: 'POST', body: JSON.stringify(body) }),

  // Projects
  getProjects: (params?: { status?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.category) qs.set('category', params.category);
    const q = qs.toString();
    return request<ProjectDto[]>(`/projects${q ? `?${q}` : ''}`);
  },
  getProject: (id: number) => request<ProjectDto>(`/projects/${id}`),
  createProject: (body: Record<string, unknown>) =>
    request<ProjectDto>('/projects', { method: 'POST', body: JSON.stringify(body) }),
  updateProject: (id: number, body: Record<string, unknown>) =>
    request<ProjectDto>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteProject: (id: number) => request<void>(`/projects/${id}`, { method: 'DELETE' }),
  createProjectTask: (projectId: number, body: Record<string, unknown>) =>
    request<ProjectDto>(`/projects/${projectId}/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  updateProjectTask: (projectId: number, taskId: number, body: Record<string, unknown>) =>
    request<ProjectDto>(`/projects/${projectId}/tasks/${taskId}`, { method: 'PUT', body: JSON.stringify(body) }),
  updateProjectTaskStatus: (projectId: number, taskId: number, status: string) =>
    request<ProjectDto>(`/projects/${projectId}/tasks/${taskId}/status?status=${status}`, { method: 'PATCH' }),
  deleteProjectTask: (projectId: number, taskId: number) =>
    request<ProjectDto>(`/projects/${projectId}/tasks/${taskId}`, { method: 'DELETE' }),
  syncProjectGitHub: (projectId: number, repoUrl?: string) =>
    request<GitHubRepoSyncDto>(
      `/projects/${projectId}/github-sync${repoUrl ? `?repoUrl=${encodeURIComponent(repoUrl)}` : ''}`
    ),
  importProjectGitHubIssues: (projectId: number) =>
    request<GitHubIssueImportResultDto>(`/projects/${projectId}/github-import-issues`, {
      method: 'POST',
    }),

  // Hive Mind
  getHiveMind: () => request<HiveMindPayloadDto>('/hivemind'),

  // Library
  getResources: (params?: { resourceType?: string; topicId?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.resourceType) qs.set('resourceType', params.resourceType);
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<ResourceDto[]>(`/resources${q ? `?${q}` : ''}`);
  },
  createResource: (body: Record<string, unknown>) =>
    request<ResourceDto>('/resources', { method: 'POST', body: JSON.stringify(body) }),
  updateResource: (id: number, body: Record<string, unknown>) =>
    request<ResourceDto>(`/resources/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteResource: (id: number) => request<void>(`/resources/${id}`, { method: 'DELETE' }),

  getSnippets: (params?: { language?: string; topicId?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.language) qs.set('language', params.language);
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<CodeSnippetDto[]>(`/snippets${q ? `?${q}` : ''}`);
  },
  createSnippet: (body: Record<string, unknown>) =>
    request<CodeSnippetDto>('/snippets', { method: 'POST', body: JSON.stringify(body) }),
  updateSnippet: (id: number, body: Record<string, unknown>) =>
    request<CodeSnippetDto>(`/snippets/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSnippet: (id: number) => request<void>(`/snippets/${id}`, { method: 'DELETE' }),

  getDoubts: (params?: { status?: string; topicId?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.topicId) qs.set('topicId', String(params.topicId));
    const q = qs.toString();
    return request<DoubtRecordDto[]>(`/doubts${q ? `?${q}` : ''}`);
  },
  createDoubt: (body: Record<string, unknown>) =>
    request<DoubtRecordDto>('/doubts', { method: 'POST', body: JSON.stringify(body) }),
  updateDoubt: (id: number, body: Record<string, unknown>) =>
    request<DoubtRecordDto>(`/doubts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDoubt: (id: number) => request<void>(`/doubts/${id}`, { method: 'DELETE' }),

  getChangelog: (eventType?: string) =>
    request<LearningChangelogDto[]>(`/changelog${eventType ? `?eventType=${eventType}` : ''}`),

  // Goals
  getGoals: () => request<LearningGoalDto[]>('/goals'),
  createGoal: (body: Record<string, unknown>) =>
    request<LearningGoalDto>('/goals', { method: 'POST', body: JSON.stringify(body) }),
  updateGoal: (id: number, body: Record<string, unknown>) =>
    request<LearningGoalDto>(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteGoal: (id: number) => request<void>(`/goals/${id}`, { method: 'DELETE' }),

  // Global Search, Notifications, Settings & Data
  globalSearch: (q: string) => request<GlobalSearchHitDto[]>(`/search?q=${encodeURIComponent(q)}`),
  getNotifications: () => request<NotificationReminderDto[]>('/notifications'),
  getSettings: () => request<UserSettingsDto>('/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request<UserSettingsDto>('/settings', { method: 'PUT', body: JSON.stringify(body) }),
  exportBackup: () => request<Record<string, unknown>>('/data/export'),
  importBackup: (bundle: Record<string, unknown>) =>
    request<{ message: string }>('/data/import', { method: 'POST', body: JSON.stringify(bundle) }),
  clearDemoData: () => request<{ removedRecords: number; message: string }>('/data/clear-demo', { method: 'POST' }),
  resetData: () => request<{ message: string }>('/data/reset?confirm=RESET', { method: 'POST' }),
};
