export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type TopicStatus =
  | 'NotStarted'
  | 'Learning'
  | 'NeedsPractice'
  | 'RevisionDue'
  | 'Mastered'
  | 'HaveProblems';
export type TopicRelationshipType =
  | 'Prerequisite'
  | 'DependsOn'
  | 'RelatedTo'
  | 'Implements'
  | 'Uses'
  | 'PartOf'
  | 'AppliedIn'
  | 'AlternativeTo';

export type TimerMode = 'Stopwatch' | 'Countdown' | 'Pomodoro';
export type TimerRunStatus = 'Idle' | 'Running' | 'Paused' | 'BreakRunning' | 'BreakPaused';
export type StudySessionType =
  | 'Learning'
  | 'Revision'
  | 'CodingImplementation'
  | 'ProblemSolving'
  | 'ProjectDevelopment'
  | 'PracticeAssessment';

export type PracticeType =
  | 'ExplainFromMemory'
  | 'QuestionAnswer'
  | 'CodingExercise'
  | 'ConceptComparison'
  | 'ScenarioProblem'
  | 'Quiz'
  | 'Flashcard'
  | 'PracticalRecall';

export type PracticeOutcome = 'Passed' | 'Partial' | 'Failed' | 'SelfEvaluatedOnly';
export type ProjectCategory = 'CodingExercise' | 'PracticeAssignment' | 'MiniProject' | 'PortfolioProject';
export type ProjectStatus = 'Planned' | 'InProgress' | 'OnHold' | 'Completed';
export type KanbanTaskStatus = 'ToDo' | 'Doing' | 'Done';
export type TopicApplicationLevel = 'Studied' | 'Practiced' | 'Applied';
export type ResourceCategory =
  | 'OfficialDocs'
  | 'YouTubeVideo'
  | 'Article'
  | 'Website'
  | 'GitHubRepo'
  | 'Course'
  | 'PdfDocument'
  | 'Other';
export type DoubtStatus = 'Open' | 'Investigating' | 'Resolved';
export type GoalCategory =
  | 'DailyStudyMinutes'
  | 'WeeklyStudyMinutes'
  | 'MonthlyStudyMinutes'
  | 'TopicCompletion'
  | 'ProjectDeadline'
  | 'Custom';

export interface SectorDto {
  id: number;
  name: string;
  slug: string;
  description: string;
  colorHex: string;
  iconName: string;
  displayOrder: number;
  technologyCount: number;
  topicCount: number;
  masteredTopicCount: number;
  totalStudyMinutes: number;
}

export interface SubjectModuleDto {
  id: number;
  technologyId: number;
  name: string;
  description: string;
  displayOrder: number;
}

export interface TechnologyDto {
  id: number;
  sectorId: number;
  sectorName: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  colorHex: string;
  displayOrder: number;
  topicCount: number;
  masteredCount: number;
  totalStudyMinutes: number;
  subjectModules: SubjectModuleDto[];
}

export interface TopicEvidenceDto {
  hasStudyEvidence: boolean;
  hasUnderstandingEvidence: boolean;
  hasPracticeEvidence: boolean;
  hasRecallEvidence: boolean;
  hasAppliedEvidence: boolean;
  evidenceScorePercent: number;
  meetsMasteryCriteria: boolean;
  recommendedStatus: TopicStatus;
  missingForMastery: string[];
  gapWarnings: string[];
}

export interface TopicSummaryDto {
  id: number;
  name: string;
  slug: string;
  description: string;
  sectorId: number;
  sectorName: string;
  sectorColor: string;
  technologyId: number;
  technologyName: string;
  subjectModuleId?: number | null;
  subjectModuleName?: string | null;
  parentTopicId?: number | null;
  parentTopicName?: string | null;
  difficulty: DifficultyLevel;
  priority: PriorityLevel;
  status: TopicStatus;
  isManualStatusOverride: boolean;
  manualOverrideReason?: string | null;
  estimatedMinutes: number;
  actualStudyMinutes: number;
  isArchived: boolean;
  createdAtUtc: string;
  startedAtUtc?: string | null;
  completedAtUtc?: string | null;
  journalCount: number;
  practiceCount: number;
  appliedProjectCount: number;
  nextRevisionDueUtc?: string | null;
  isRevisionOverdue: boolean;
  connectionCount: number;
  evidence: TopicEvidenceDto;
}

export interface TopicRelationshipDto {
  id: number;
  sourceTopicId: number;
  sourceTopicName: string;
  sourceSectorName: string;
  targetTopicId: number;
  targetTopicName: string;
  targetSectorName: string;
  relationshipType: TopicRelationshipType;
  label?: string | null;
  strength: number;
  notes?: string | null;
  isCrossSector: boolean;
}

export interface TopicProjectLinkDto {
  projectId: number;
  projectName: string;
  projectStatus: ProjectStatus;
  applicationLevel: TopicApplicationLevel;
  skillsDemonstrated: string;
  implementationNotes: string;
}

export interface TopicDetailDto {
  topic: TopicSummaryDto;
  outgoingRelationships: TopicRelationshipDto[];
  incomingRelationships: TopicRelationshipDto[];
  studySessions: StudySessionDto[];
  journalEntries: JournalEntryDto[];
  practiceRecords: PracticeRecordDto[];
  practicePrompts: PracticePromptDto[];
  revisionSchedule?: RevisionScheduleDto | null;
  revisionHistory: RevisionRecordDto[];
  projects: TopicProjectLinkDto[];
  resources: ResourceDto[];
  codeSnippets: CodeSnippetDto[];
  doubts: DoubtRecordDto[];
}

export interface LearningPathStepDto {
  id: number;
  topicId: number;
  stageTitle: string;
  orderIndex: number;
  isRequired: boolean;
  notes?: string | null;
  topic: TopicSummaryDto;
  unmetPrerequisiteTopicIds: number[];
}

export interface LearningPathDto {
  id: number;
  name: string;
  description: string;
  targetRole: string;
  isPredefined: boolean;
  isActive: boolean;
  estimatedHours: number;
  totalTopics: number;
  masteredTopics: number;
  inProgressTopics: number;
  completionPercent: number;
  totalEstimatedMinutes: number;
  totalActualMinutes: number;
  steps: LearningPathStepDto[];
}

export interface ActiveTimerStateDto {
  mode: TimerMode;
  status: TimerRunStatus;
  startedAtUtc?: string | null;
  lastResumedAtUtc?: string | null;
  elapsedStudySeconds: number;
  elapsedBreakSeconds: number;
  targetDurationSeconds: number;
  remainingSeconds: number;
  pomodoroWorkMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  currentCycle: number;
  isOnBreak: boolean;
  sessionType: StudySessionType;
  technologyId?: number | null;
  projectId?: number | null;
  selectedTopicIds: number[];
  draftNotes: string;
  draftOutcome: string;
  focusRating: number;
  serverNowUtc: string;
}

export interface SessionTopicItemDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  allocatedMinutes: number;
}

export interface StudySessionDto {
  id: number;
  sessionDateUtc: string;
  startTimeUtc: string;
  endTimeUtc: string;
  durationMinutes: number;
  breakMinutes: number;
  timerModeUsed: TimerMode;
  sessionType: StudySessionType;
  technologyId?: number | null;
  technologyName?: string | null;
  projectId?: number | null;
  projectName?: string | null;
  focusRating: number;
  notes: string;
  outcome: string;
  isManualEntry: boolean;
  isDemo: boolean;
  topics: SessionTopicItemDto[];
}

export interface JournalVersionDto {
  id: number;
  journalEntryId: number;
  versionNumber: number;
  title: string;
  snapshotMarkdown: string;
  snapshotJson: string;
  selfEvaluationRating: number;
  changeSummary: string;
  createdAtUtc: string;
}

export interface JournalEntryDto {
  id: number;
  topicId: number;
  topicName: string;
  technologyName: string;
  sectorName: string;
  title: string;
  entryMode: string;
  personalExplanation: string;
  howItWorks: string;
  whyItIsUsed: string;
  practicalExamples: string;
  codeExamples: string;
  commonMistakes: string;
  confusingAreas: string;
  questions: string;
  keyTakeaways: string;
  freeformContent: string;
  selfEvaluationRating: number;
  relatedTopicIds: number[];
  currentVersionNumber: number;
  isDemo: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  versions: JournalVersionDto[];
}

export interface PracticePromptDto {
  id: number;
  topicId: number;
  topicName: string;
  technologyName: string;
  practiceType: PracticeType;
  promptText: string;
  referenceAnswer: string;
  options?: string[] | null;
  correctOptionIndex?: number | null;
  difficulty: DifficultyLevel;
  isDemo: boolean;
}

export interface PracticeRecordDto {
  id: number;
  topicId: number;
  topicName: string;
  technologyName: string;
  practicePromptId?: number | null;
  practiceType: PracticeType;
  practicedAtUtc: string;
  questionOrTask: string;
  userAnswer: string;
  outcome: PracticeOutcome;
  objectiveScorePercent?: number | null;
  selfRating: number;
  mistakes: string;
  weakPoints: string;
  notes: string;
  recommendedNextAction: string;
  isDemo: boolean;
}

export interface RevisionScheduleDto {
  id: number;
  topicId: number;
  topicName: string;
  technologyName: string;
  sectorName: string;
  topicStatus: TopicStatus;
  currentStepIndex: number;
  currentIntervalDays: number;
  easeFactor: number;
  nextRevisionDueUtc: string;
  lastRevisedAtUtc?: string | null;
  lastRecallQuality?: number | null;
  consecutiveStruggles: number;
  totalRevisionsCompleted: number;
  isOverdue: boolean;
  isDueToday: boolean;
  keyTakeawaysHint?: string | null;
}

export interface RevisionRecordDto {
  id: number;
  topicId: number;
  topicName: string;
  technologyName: string;
  revisedAtUtc: string;
  promptTypeUsed: string;
  recallNotes: string;
  forgottenDetails: string;
  recallQuality: number;
  previousIntervalDays: number;
  newIntervalDays: number;
  nextScheduledAtUtc: string;
  durationMinutes: number;
  isDemo: boolean;
}

export interface RevisionQueuePayload {
  configuredIntervalsDays: number[];
  overdue: RevisionScheduleDto[];
  dueToday: RevisionScheduleDto[];
  upcoming: RevisionScheduleDto[];
  history: RevisionRecordDto[];
}

export interface ProjectTaskDto {
  id: number;
  projectId: number;
  parentTaskId?: number | null;
  title: string;
  description: string;
  kanbanStatus: KanbanTaskStatus;
  priority: PriorityLevel;
  deadlineUtc?: string | null;
  orderIndex: number;
  completedAtUtc?: string | null;
}

export interface ProjectTopicDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  sectorName: string;
  topicStatus: TopicStatus;
  applicationLevel: TopicApplicationLevel;
  skillsDemonstrated: string;
  implementationNotes: string;
}

export interface ProjectDto {
  id: number;
  name: string;
  projectType: ProjectCategory;
  description: string;
  objectives: string;
  technologyStack: string;
  features: string;
  requirements: string;
  startDateUtc?: string | null;
  targetCompletionDateUtc?: string | null;
  actualCompletionDateUtc?: string | null;
  status: ProjectStatus;
  progressPercent: number;
  gitHubUrl?: string | null;
  deploymentUrl?: string | null;
  screenshots: string[];
  bugsAndSolutions: string;
  lessonsLearned: string;
  isDemo: boolean;
  totalStudyMinutes: number;
  createdAtUtc: string;
  updatedAtUtc: string;
  tasks: ProjectTaskDto[];
  topics: ProjectTopicDto[];
}

export interface HiveMindNodeDto {
  id: number;
  name: string;
  slug: string;
  sectorId: number;
  sectorName: string;
  sectorColor: string;
  technologyId: number;
  technologyName: string;
  difficulty: DifficultyLevel;
  priority: PriorityLevel;
  status: TopicStatus;
  isManualOverride: boolean;
  actualStudyMinutes: number;
  estimatedMinutes: number;
  connectionCount: number;
  appliedProjectCount: number;
  journalCount: number;
  practiceCount: number;
  isRevisionDue: boolean;
  isRevisionOverdue: boolean;
  hasKnowledgeGap: boolean;
  gapReasons: string[];
  evidenceScorePercent: number;
}

export interface HiveMindEdgeDto {
  id: number;
  source: number;
  target: number;
  sourceName: string;
  targetName: string;
  relationshipType: TopicRelationshipType;
  label?: string | null;
  strength: number;
  isCrossSector: boolean;
}

export interface SectorCoverageDto {
  sectorId: number;
  sectorName: string;
  colorHex: string;
  totalTopics: number;
  startedOrMasteredTopics: number;
  masteredTopics: number;
  appliedTopics: number;
  coveragePercent: number;
  masteryPercent: number;
}

export interface KnowledgeGapInsightDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  sectorName: string;
  gapCategory: string;
  severity: string;
  explanation: string;
  recommendedAction: string;
}

export interface HiveMindPayloadDto {
  nodes: HiveMindNodeDto[];
  edges: HiveMindEdgeDto[];
  sectorCoverage: SectorCoverageDto[];
  knowledgeGaps: KnowledgeGapInsightDto[];
  crossSectorBridgeCount: number;
  isolatedTopicCount: number;
  appliedTopicCount: number;
}

export interface TopicRefDto {
  topicId: number;
  topicName: string;
  technologyName: string;
}

export interface ResourceDto {
  id: number;
  title: string;
  urlOrReference: string;
  description: string;
  resourceType: ResourceCategory;
  tags: string[];
  isBookmarked: boolean;
  isDemo: boolean;
  createdAtUtc: string;
  topics: TopicRefDto[];
}

export interface CodeSnippetDto {
  id: number;
  title: string;
  description: string;
  language: string;
  code: string;
  tags: string[];
  isDemo: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  topics: TopicRefDto[];
}

export interface DoubtRecordDto {
  id: number;
  topicId?: number | null;
  topicName?: string | null;
  technologyName?: string | null;
  question: string;
  description: string;
  attempts: string;
  possibleSolutions: string;
  finalExplanation: string;
  relatedResourceIds: number[];
  status: DoubtStatus;
  isDemo: boolean;
  createdAtUtc: string;
  resolvedAtUtc?: string | null;
  updatedAtUtc: string;
}

export interface LearningChangelogDto {
  id: number;
  eventType: string;
  title: string;
  summary: string;
  topicId?: number | null;
  topicName?: string | null;
  projectId?: number | null;
  projectName?: string | null;
  isDemo: boolean;
  occurredAtUtc: string;
}

export interface LearningGoalDto {
  id: number;
  title: string;
  description: string;
  periodOrCategory: GoalCategory;
  targetValue: number;
  currentValue: number;
  unit: string;
  progressPercent: number;
  deadlineUtc?: string | null;
  isCompleted: boolean;
  isDemo: boolean;
}

export interface MilestoneDto {
  id: number;
  title: string;
  description: string;
  category: string;
  targetThreshold: number;
  currentProgress: number;
  isAchieved: boolean;
  achievedAtUtc?: string | null;
}

export interface GlobalSearchHitDto {
  category: string;
  id: number;
  title: string;
  subtitle: string;
  route: string;
  statusOrTag?: string | null;
}

export interface NotificationReminderDto {
  id: string;
  category: string;
  severity: string;
  title: string;
  detail: string;
  route: string;
  dueAtUtc?: string | null;
}

export interface DailyStudyPointDto {
  date: string;
  minutes: number;
  sessionCount: number;
  averageFocus: number;
}

export interface SectorProgressItemDto {
  sectorId: number;
  sectorName: string;
  colorHex: string;
  totalTopics: number;
  masteredTopics: number;
  learningTopics: number;
  studyMinutes: number;
  completionPercent: number;
}

export interface MasteryDistributionItemDto {
  status: TopicStatus;
  count: number;
  percent: number;
}

export interface WeakTopicInsightDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  sectorName: string;
  currentStatus: TopicStatus;
  actualStudyMinutes: number;
  averagePracticeScore?: number | null;
  averageSelfRating?: number | null;
  failedOrPartialAttempts: number;
  consecutiveRevisionStruggles: number;
  reasons: string[];
  recommendedAction: string;
}

export interface DashboardSummaryDto {
  todayStudyMinutes: number;
  weeklyStudyMinutes: number;
  totalStudyMinutes: number;
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  currentStreakDays: number;
  longestStreakDays: number;
  averageFocusRating: number;
  hasDemoData: boolean;
  activeLearningPathId?: number | null;
  activeLearningPathName?: string | null;
  activePathCompletionPercent: number;
  overallCompletionPercent: number;
  totalTopics: number;
  masteredTopics: number;
  learningTopics: number;
  needsPracticeTopics: number;
  revisionDueCount: number;
  overdueRevisionCount: number;
  appliedTopicsCount: number;
  recommendedNextTopic?: TopicSummaryDto | null;
  currentlyStudyingTopics: TopicSummaryDto[];
  recentlyCompletedTopics: TopicSummaryDto[];
  topicsRequiringPractice: TopicSummaryDto[];
  upcomingRevisions: RevisionScheduleDto[];
  weakTopics: WeakTopicInsightDto[];
  recentSessions: StudySessionDto[];
  recentJournalEntries: JournalEntryDto[];
  activeProjects: ProjectDto[];
  pendingProjectTasks: ProjectTaskDto[];
  sectorProgress: SectorProgressItemDto[];
  masteryDistribution: MasteryDistributionItemDto[];
  last14DaysTrend: DailyStudyPointDto[];
  activeTimer: ActiveTimerStateDto;
}

export interface HeatmapDayDto {
  date: string;
  minutes: number;
  level: number;
  sessions: number;
}

export interface TechStudyItemDto {
  technologyId: number;
  technologyName: string;
  sectorName: string;
  colorHex: string;
  minutes: number;
  topicCount: number;
  masteredCount: number;
}

export interface TopicStudyBreakdownDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  status: string;
  minutes: number;
}

export interface SessionTypeBreakdownDto {
  sessionType: string;
  minutes: number;
  sessionCount: number;
}

export interface AnalyticsOverviewDto {
  totalStudyMinutes: number;
  last7DaysMinutes: number;
  last30DaysMinutes: number;
  totalSessions: number;
  averageSessionMinutes: number;
  averageFocusRating: number;
  currentStreakDays: number;
  longestStreakDays: number;
  studyDaysLast30: number;
  consistencyPercentLast30: number;
  totalTopics: number;
  masteredTopics: number;
  appliedTopics: number;
  knowledgeCoveragePercent: number;
  averagePracticeRating: number;
  averageRevisionRecall: number;
  completedProjectsCount: number;
  activeProjectsCount: number;
  pendingTasksCount: number;
  projectStudyMinutes: number;
  dailyTrends30d: DailyStudyPointDto[];
  weeklyTrends12w: DailyStudyPointDto[];
  monthlyTrends6m: DailyStudyPointDto[];
  timeByTechnology: TechStudyItemDto[];
  topStudiedTopics: TopicStudyBreakdownDto[];
  timeBySessionType: SessionTypeBreakdownDto[];
  masteryDistribution: MasteryDistributionItemDto[];
  sectorCoverage: SectorCoverageDto[];
  activityHeatmap: HeatmapDayDto[];
  weakTopics: WeakTopicInsightDto[];
  goals: LearningGoalDto[];
  milestones: MilestoneDto[];
}

export interface AuthUserDto {
  id: number;
  email: string;
  displayName: string;
  activeTemplate: string;
  topicCount: number;
}

export interface AuthResponseDto {
  token: string;
  user: AuthUserDto;
}

export interface UserSettingsDto {
  themeMode: 'dark' | 'light';
  accentColor: string;
  reducedMotion: boolean;
  compactMode: boolean;
  dailyStudyTargetMinutes: number;
  weeklyStudyTargetMinutes: number;
  defaultCountdownMinutes: number;
  pomodoroWorkMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  pomodoroCyclesBeforeLongBreak: number;
  revisionIntervalsDays: number[];
  weekStartDay: string;
  dateTimeFormat: string;
  enableReminders: boolean;
  enableAutosave: boolean;
  enableBrowserNotifications: boolean;
  dashboardWidgetsJson: string;
  hasDemoData: boolean;
  hasGitHubToken: boolean;
  updatedAtUtc: string;
}

export interface DailyTopicTimeItemDto {
  topicId?: number | null;
  title: string;
  categoryOrTech: string;
  colorHex: string;
  topicStatus?: TopicStatus | string | null;
  minutes: number;
  sharePercent: number;
  sessionCount: number;
  latestNotes: string;
}

export interface NeglectedPriorityTopicDto {
  topicId: number;
  topicName: string;
  technologyName: string;
  priority: string;
  status: string;
  daysSinceLastStudy: number;
}

export interface AnalyticsInsightsDto {
  peakFocusWindowLabel: string;
  peakFocusWindowMinutes: number;
  focusEfficiencyScore: number;
  activeDaysThisMonth: number;
  totalDaysElapsedThisMonth: number;
  neglectedPriorityTopics: NeglectedPriorityTopicDto[];
}

export interface DailyAnalyticsBreakdownDto {
  date: string;
  totalMinutes: number;
  dailyTargetMinutes: number;
  targetCompletionPercent: number;
  sessionCount: number;
  averageFocusRating: number;
  items: DailyTopicTimeItemDto[];
  sessions: StudySessionDto[];
  insights: AnalyticsInsightsDto;
}

export interface GitHubCommitItemDto {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  committedAtUtc: string;
  htmlUrl: string;
}

export interface GitHubIssueItemDto {
  number: number;
  title: string;
  htmlUrl: string;
  labels: string[];
  createdAtUtc: string;
}

export interface GitHubRepoSyncDto {
  owner: string;
  repoName: string;
  fullName: string;
  htmlUrl: string;
  description: string;
  primaryLanguage: string;
  stargazersCount: number;
  forksCount: number;
  openIssuesCount: number;
  defaultBranch: string;
  pushedAtUtc?: string | null;
  isPrivate: boolean;
  recentCommits: GitHubCommitItemDto[];
  openIssues: GitHubIssueItemDto[];
}

export interface GitHubIssueImportResultDto {
  importedCount: number;
  skippedDuplicateCount: number;
  project: ProjectDto;
}
