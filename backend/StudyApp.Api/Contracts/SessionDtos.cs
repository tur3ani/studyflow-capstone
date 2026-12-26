using System.ComponentModel.DataAnnotations;

namespace StudyApp.Api.Contracts;

public sealed record ParkedThoughtDto(
    string Id,
    string Text,
    DateTimeOffset CreatedAt,
    bool Resolved);

public sealed record TurningPointDto(
    string Id,
    Guid? ChunkId,
    int? PageNumber,
    string BeforeText,
    string AfterText,
    DateTimeOffset CreatedAt);

public sealed record CreateStudySessionRequest(
    [Required] Guid ProjectId,
    [Required] Guid DocumentId,
    [MaxLength(64)] string Mode = "3_steps",
    [MaxLength(500)] string? Goal = null,
    IReadOnlyList<Guid>? SelectedChunkIds = null,
    int? PlannedMinutes = null,
    [MaxLength(500)] string? ReadingQuestion = null,
    Guid? WarmupChunkId = null,
    string? WarmupRecallText = null,
    Guid? LastChunkId = null,
    [MaxLength(24)] string? HelpLevelUsed = null);

public sealed record PatchStudySessionRequest(
    int? CurrentStep = null,
    [MaxLength(32)] string? Status = null,
    [MaxLength(500)] string? Goal = null,
    int? PlannedMinutes = null,
    [MaxLength(500)] string? ReadingQuestion = null,
    string? ReadingQuestionAnswer = null,
    string? WarmupRecallText = null,
    string? RecallText = null,
    IReadOnlyList<ParkedThoughtDto>? ParkedThoughts = null,
    IReadOnlyList<TurningPointDto>? TurningPoints = null,
    [MaxLength(24)] string? HelpLevelUsed = null,
    Guid? LastChunkId = null);

public sealed record UpdateRecallRequest(
    [Required] string RecallText);

public sealed record StudySessionDto(
    Guid Id,
    Guid ProjectId,
    Guid DocumentId,
    string Mode,
    string? Goal,
    int CurrentStep,
    IReadOnlyList<Guid> SelectedChunkIds,
    string? RecallText,
    string? RecallFeedbackText,
    int? PlannedMinutes,
    string? ReadingQuestion,
    string? ReadingQuestionAnswer,
    Guid? WarmupChunkId,
    string? WarmupRecallText,
    IReadOnlyList<ParkedThoughtDto> ParkedThoughts,
    IReadOnlyList<TurningPointDto> TurningPoints,
    string HelpLevelUsed,
    Guid? LastChunkId,
    string Status,
    DateTimeOffset StartedAt,
    DateTimeOffset? CompletedAt);
