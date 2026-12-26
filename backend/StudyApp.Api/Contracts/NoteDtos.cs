using System.ComponentModel.DataAnnotations;

namespace StudyApp.Api.Contracts;

public sealed record CreateNoteRequest(
    [Required] Guid ProjectId,
    Guid? DocumentId,
    Guid? ChunkId,
    Guid? SessionId,
    [Required, MaxLength(300)] string Title,
    [Required] string ContentMarkdown,
    int? SourcePageNumber,
    [MaxLength(16)] string Language = "ar",
    string SourceType = "AiExplanationEdited",
    IReadOnlyList<string>? Tags = null,
    [MaxLength(24)] string? HighlightColor = null,
    string? HighlightQuote = null,
    int? HighlightStart = null,
    int? HighlightEnd = null,
    bool? InReviewQueue = null,
    [MaxLength(600)] string? MemoryHook = null);

public sealed record UpdateNoteRequest(
    [Required, MaxLength(300)] string Title,
    [Required] string ContentMarkdown,
    int ExpectedVersion,
    IReadOnlyList<string>? Tags = null,
    bool? InReviewQueue = null,
    [MaxLength(600)] string? MemoryHook = null);

public sealed record ReviewNoteRequest(
    [Required, MaxLength(16)] string Confidence,
    bool WasCorrect,
    [MaxLength(600)] string? MemoryHook = null);

public sealed record StudyNoteDto(
    Guid Id,
    Guid ProjectId,
    Guid? DocumentId,
    string? DocumentTitle,
    Guid? ChunkId,
    int? ChunkIndex,
    Guid? SessionId,
    string Title,
    string ContentMarkdown,
    int? SourcePageNumber,
    string Language,
    string SourceType,
    IReadOnlyList<string> Tags,
    string? HighlightColor,
    string? HighlightQuote,
    int? HighlightStart,
    int? HighlightEnd,
    bool InReviewQueue,
    int ReviewCount,
    int ReviewIntervalDays,
    DateTimeOffset? NextReviewAt,
    string? LastConfidence,
    bool? LastRecallCorrect,
    string? MemoryHook,
    int Version,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record ReviewQueueResponse(
    IReadOnlyList<StudyNoteDto> DueCards,
    int TotalEligibleCount,
    int DueCount);
