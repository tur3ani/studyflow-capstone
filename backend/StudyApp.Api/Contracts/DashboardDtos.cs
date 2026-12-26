namespace StudyApp.Api.Contracts;

public sealed record HeatmapDayDto(
    string Date,
    int Count,
    int Level,
    bool GoalMet);

public sealed record GeneralInsightDto(
    string Category,
    string Headline,
    string Observation,
    string Severity,
    int AffectedCount);

public sealed record InsightPointDto(
    string Title,
    string CourseName,
    string Reason,
    int ScorePercent,
    Guid ProjectId,
    Guid? DocumentId,
    Guid? ChunkId,
    int? PageNumber);

public sealed record ContinueStudyingDto(
    Guid ProjectId,
    string CourseName,
    Guid DocumentId,
    string DocumentTitle,
    Guid? ChunkId,
    int PageNumber,
    Guid? SessionId,
    string? SessionMode,
    string? ReadingQuestion,
    DateTimeOffset UpdatedAt);

public sealed record ConfidenceCalibrationDto(
    int SureAndRight,
    int SureAndMissed,
    int UncertainAndRight,
    int UncertainAndMissed);

public sealed record HelpLevelBreakdownDto(
    int None,
    int Nudge,
    int Clue,
    int Full);

public sealed record TurningPointSummaryDto(
    Guid SessionId,
    Guid ProjectId,
    string CourseName,
    Guid DocumentId,
    string DocumentTitle,
    Guid? ChunkId,
    int? PageNumber,
    string BeforeText,
    string AfterText,
    DateTimeOffset CreatedAt);

public sealed record OpenQuestionDto(
    Guid SessionId,
    Guid ProjectId,
    string CourseName,
    Guid DocumentId,
    string DocumentTitle,
    Guid? ChunkId,
    int PageNumber,
    string Question,
    DateTimeOffset CreatedAt);

public sealed record HowILearnDto(
    ConfidenceCalibrationDto Calibration,
    HelpLevelBreakdownDto HelpLevels,
    int TurningPointsCount,
    IReadOnlyList<TurningPointSummaryDto> RecentTurningPoints,
    IReadOnlyList<OpenQuestionDto> OpenQuestions);

public sealed record DashboardResponse(
    string DisplayName,
    string Email,
    string PreferredLanguage,
    DateTimeOffset MemberSince,
    int DailyGoalPoints,
    int TodayPoints,
    int GoalMetDays,
    int TotalCourses,
    int TotalLectures,
    int TotalNotes,
    int TotalRecallSessions,
    int TotalQuizAttempts,
    int CurrentStreakDays,
    int IndependenceScorePercent,
    IReadOnlyList<HeatmapDayDto> Heatmap,
    IReadOnlyList<GeneralInsightDto> GeneralWeakPoints,
    IReadOnlyList<InsightPointDto> StrongPoints,
    IReadOnlyList<InsightPointDto> DetailedWeakPoints,
    ContinueStudyingDto? ContinueStudying,
    IReadOnlyList<CalendarEntryDto> UpcomingPlans,
    int DueFlashcardsCount,
    Guid? MostOverdueProjectId,
    HowILearnDto HowILearn);
