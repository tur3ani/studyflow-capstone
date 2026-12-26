using System.ComponentModel.DataAnnotations;

namespace StudyApp.Api.Contracts;

public sealed record CalendarEntryDto(
    Guid Id,
    Guid ProjectId,
    string CourseName,
    Guid? DocumentId,
    string? DocumentTitle,
    Guid? ChunkId,
    Guid? SessionId,
    string Title,
    string? CueText,
    string ScheduledDate,
    string Status,
    DateTimeOffset CreatedAt);

public sealed record CreateCalendarEntryRequest(
    [Required] Guid ProjectId,
    Guid? DocumentId,
    Guid? ChunkId,
    Guid? SessionId,
    [Required, MaxLength(300)] string Title,
    [Required] string ScheduledDate,
    [MaxLength(240)] string? CueText = null);

public sealed record PatchCalendarEntryRequest(
    [MaxLength(32)] string? Status = null,
    string? ScheduledDate = null,
    [MaxLength(300)] string? Title = null,
    [MaxLength(240)] string? CueText = null);
