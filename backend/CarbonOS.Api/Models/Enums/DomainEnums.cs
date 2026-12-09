namespace CarbonOS.Api.Models.Enums;

public enum DifficultyLevel
{
    Beginner = 1,
    Intermediate = 2,
    Advanced = 3,
    Expert = 4
}

public enum PriorityLevel
{
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4
}

public enum TopicStatus
{
    NotStarted = 0,
    Learning = 1,
    NeedsPractice = 2,
    RevisionDue = 3,
    Mastered = 4,
    HaveProblems = 5
}

public enum TopicRelationshipType
{
    Prerequisite = 0,
    DependsOn = 1,
    RelatedTo = 2,
    Implements = 3,
    Uses = 4,
    PartOf = 5,
    AppliedIn = 6,
    AlternativeTo = 7
}

public enum TimerMode
{
    Stopwatch = 0,
    Countdown = 1,
    Pomodoro = 2
}

public enum TimerRunStatus
{
    Idle = 0,
    Running = 1,
    Paused = 2,
    BreakRunning = 3,
    BreakPaused = 4
}

public enum StudySessionType
{
    Learning = 0,
    Revision = 1,
    CodingImplementation = 2,
    ProblemSolving = 3,
    ProjectDevelopment = 4,
    PracticeAssessment = 5
}

public enum PracticeType
{
    ExplainFromMemory = 0,
    QuestionAnswer = 1,
    CodingExercise = 2,
    ConceptComparison = 3,
    ScenarioProblem = 4,
    Quiz = 5,
    Flashcard = 6,
    PracticalRecall = 7
}

public enum PracticeOutcome
{
    Passed = 0,
    Partial = 1,
    Failed = 2,
    SelfEvaluatedOnly = 3
}

public enum ProjectCategory
{
    CodingExercise = 0,
    PracticeAssignment = 1,
    MiniProject = 2,
    PortfolioProject = 3
}

public enum ProjectStatus
{
    Planned = 0,
    InProgress = 1,
    OnHold = 2,
    Completed = 3
}

public enum KanbanTaskStatus
{
    ToDo = 0,
    Doing = 1,
    Done = 2
}

public enum TopicApplicationLevel
{
    Studied = 0,
    Practiced = 1,
    Applied = 2
}

public enum ResourceCategory
{
    OfficialDocs = 0,
    YouTubeVideo = 1,
    Article = 2,
    Website = 3,
    GitHubRepo = 4,
    Course = 5,
    PdfDocument = 6,
    Other = 7
}

public enum DoubtStatus
{
    Open = 0,
    Investigating = 1,
    Resolved = 2
}

public enum GoalCategory
{
    DailyStudyMinutes = 0,
    WeeklyStudyMinutes = 1,
    MonthlyStudyMinutes = 2,
    TopicCompletion = 3,
    ProjectDeadline = 4,
    Custom = 5
}
