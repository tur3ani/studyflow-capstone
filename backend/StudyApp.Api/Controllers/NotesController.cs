using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyApp.Api.Contracts;
using StudyApp.Api.Data;
using StudyApp.Api.Domain.Entities;
using StudyApp.Api.Extensions;
using StudyApp.Api.Services;

namespace StudyApp.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/notes")]
public sealed class NotesController(AppDbContext db) : ControllerBase
{
    private static readonly HashSet<string> AllowedHighlightColors =
        new(StringComparer.OrdinalIgnoreCase) { "iris", "spark", "verdant", "rose" };

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<StudyNoteDto>>> List(
        [FromQuery] Guid? projectId,
        [FromQuery] Guid? documentId,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var query = db.StudyNotes
            .AsNoTracking()
            .Where(n => n.UserId == userId);

        if (projectId.HasValue)
        {
            query = query.Where(n => n.ProjectId == projectId.Value);
        }

        if (documentId.HasValue)
        {
            query = query.Where(n => n.DocumentId == documentId.Value);
        }

        var rows = await query
            .OrderByDescending(n => n.UpdatedAt)
            .Select(n => new NoteRow(
                n,
                n.Document != null ? n.Document.Title : null,
                n.Chunk != null ? n.Chunk.ChunkIndex : null))
            .ToListAsync(ct);

        return Ok(rows.Select(MapToDto).ToList());
    }

    [HttpGet("review-queue")]
    public async Task<ActionResult<ReviewQueueResponse>> GetReviewQueue(
        [FromQuery] Guid? projectId,
        [FromQuery] Guid? documentId,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var now = DateTimeOffset.UtcNow;

        var query = db.StudyNotes
            .AsNoTracking()
            .Where(n => n.UserId == userId
                && (n.SourceType == NoteSourceType.GlossaryTerm || n.InReviewQueue));

        if (projectId.HasValue)
        {
            query = query.Where(n => n.ProjectId == projectId.Value);
        }

        if (documentId.HasValue)
        {
            query = query.Where(n => n.DocumentId == documentId.Value);
        }

        var eligible = await query
            .Select(n => new NoteRow(
                n,
                n.Document != null ? n.Document.Title : null,
                n.Chunk != null ? n.Chunk.ChunkIndex : null))
            .ToListAsync(ct);

        var due = eligible
            .Where(r => r.Note.NextReviewAt == null || r.Note.NextReviewAt <= now)
            .OrderBy(r => r.Note.NextReviewAt ?? DateTimeOffset.MinValue)
            .ThenByDescending(r => r.Note.UpdatedAt)
            .Select(MapToDto)
            .ToList();

        return Ok(new ReviewQueueResponse(
            DueCards: due,
            TotalEligibleCount: eligible.Count,
            DueCount: due.Count));
    }

    [HttpPost]
    public async Task<ActionResult<StudyNoteDto>> Create(CreateNoteRequest request, CancellationToken ct)
    {
        var userId = User.GetUserId();

        var ownsProject = await db.Projects.AnyAsync(
            p => p.Id == request.ProjectId && p.Workspace.OwnerId == userId, ct);
        if (!ownsProject)
        {
            return NotFound(new { message = "Project not found." });
        }

        int? resolvedPage = request.SourcePageNumber;
        Guid? resolvedDocumentId = request.DocumentId;

        if (request.ChunkId.HasValue)
        {
            var chunk = await db.DocumentChunks
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    c => c.Id == request.ChunkId.Value && c.Document.ProjectId == request.ProjectId,
                    ct);

            if (chunk is null)
            {
                return BadRequest(new { message = "Referenced chunk does not belong to this project." });
            }

            resolvedDocumentId = chunk.DocumentId;
            resolvedPage ??= chunk.PageNumber;
        }

        var sourceType = Enum.TryParse<NoteSourceType>(request.SourceType, ignoreCase: true, out var parsed)
            ? parsed
            : NoteSourceType.AiExplanationEdited;

        var highlightColor = NormalizeHighlightColor(request.HighlightColor);
        var tags = SanitizeTags(request.Tags);

        var note = new StudyNote
        {
            ProjectId = request.ProjectId,
            DocumentId = resolvedDocumentId,
            ChunkId = request.ChunkId,
            SessionId = request.SessionId,
            UserId = userId,
            Title = request.Title.Trim(),
            ContentMarkdown = request.ContentMarkdown,
            SourcePageNumber = resolvedPage,
            Language = string.IsNullOrWhiteSpace(request.Language) ? "ar" : request.Language.Trim(),
            SourceType = sourceType,
            TagsJson = JsonSerializer.Serialize(tags),
            HighlightColor = highlightColor,
            HighlightQuote = string.IsNullOrWhiteSpace(request.HighlightQuote) ? null : request.HighlightQuote.Trim(),
            HighlightStart = request.HighlightStart is >= 0 ? request.HighlightStart : null,
            HighlightEnd = request.HighlightEnd is >= 0 ? request.HighlightEnd : null,
            InReviewQueue = request.InReviewQueue ?? (sourceType == NoteSourceType.GlossaryTerm),
            MemoryHook = string.IsNullOrWhiteSpace(request.MemoryHook) ? null : request.MemoryHook.Trim()
        };

        db.StudyNotes.Add(note);
        await db.SaveChangesAsync(ct);

        var dto = await LoadNoteDtoAsync(note.Id, ct);
        return CreatedAtAction(nameof(List), new { projectId = note.ProjectId }, dto);
    }

    [HttpPut("{noteId:guid}")]
    public async Task<ActionResult<StudyNoteDto>> Update(Guid noteId, UpdateNoteRequest request, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var note = await db.StudyNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.UserId == userId, ct);
        if (note is null)
        {
            return NotFound();
        }

        if (note.Version != request.ExpectedVersion)
        {
            return Conflict(new
            {
                message = "This note was modified elsewhere. Please reload before saving.",
                currentVersion = note.Version
            });
        }

        note.Title = request.Title.Trim();
        note.ContentMarkdown = request.ContentMarkdown;
        if (request.Tags is not null)
        {
            note.TagsJson = JsonSerializer.Serialize(SanitizeTags(request.Tags));
        }
        if (request.InReviewQueue.HasValue)
        {
            note.InReviewQueue = request.InReviewQueue.Value;
        }
        if (request.MemoryHook is not null)
        {
            note.MemoryHook = string.IsNullOrWhiteSpace(request.MemoryHook) ? null : request.MemoryHook.Trim();
        }
        note.Version += 1;
        note.UpdatedAt = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);
        var dto = await LoadNoteDtoAsync(note.Id, ct);
        return Ok(dto);
    }

    [HttpPost("{noteId:guid}/review")]
    public async Task<ActionResult<StudyNoteDto>> Review(
        Guid noteId,
        ReviewNoteRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var note = await db.StudyNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.UserId == userId, ct);
        if (note is null)
        {
            return NotFound();
        }

        var now = DateTimeOffset.UtcNow;
        var (nextDays, nextAt, normalizedConfidence) = ReviewScheduler.ComputeNextReview(
            note.ReviewIntervalDays,
            request.Confidence,
            request.WasCorrect,
            now);

        note.ReviewCount += 1;
        note.ReviewIntervalDays = nextDays;
        note.NextReviewAt = nextAt;
        note.LastConfidence = normalizedConfidence;
        note.LastRecallCorrect = request.WasCorrect;
        note.InReviewQueue = true;

        if (request.MemoryHook is not null)
        {
            note.MemoryHook = string.IsNullOrWhiteSpace(request.MemoryHook) ? null : request.MemoryHook.Trim();
        }

        note.Version += 1;
        note.UpdatedAt = now;
        await db.SaveChangesAsync(ct);

        var dto = await LoadNoteDtoAsync(note.Id, ct);
        return Ok(dto);
    }

    [HttpDelete("{noteId:guid}")]
    public async Task<IActionResult> Delete(Guid noteId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var note = await db.StudyNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.UserId == userId, ct);
        if (note is null)
        {
            return NotFound();
        }

        db.StudyNotes.Remove(note);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<StudyNoteDto?> LoadNoteDtoAsync(Guid noteId, CancellationToken ct)
    {
        var row = await db.StudyNotes
            .AsNoTracking()
            .Where(n => n.Id == noteId)
            .Select(n => new NoteRow(
                n,
                n.Document != null ? n.Document.Title : null,
                n.Chunk != null ? n.Chunk.ChunkIndex : null))
            .FirstOrDefaultAsync(ct);

        return row is null ? null : MapToDto(row);
    }

    private static List<string> SanitizeTags(IReadOnlyList<string>? raw)
    {
        if (raw is null || raw.Count == 0) return [];
        return raw
            .Select(t => (t ?? string.Empty).Trim().TrimStart('#').ToLowerInvariant())
            .Where(t => !string.IsNullOrWhiteSpace(t))
            .Select(t => t.Length > 32 ? t[..32] : t)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(12)
            .ToList();
    }

    private static string? NormalizeHighlightColor(string? color)
    {
        if (string.IsNullOrWhiteSpace(color)) return null;
        var clean = color.Trim().ToLowerInvariant();
        return AllowedHighlightColors.Contains(clean) ? clean : null;
    }

    private static List<string> ParseTags(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static StudyNoteDto MapToDto(NoteRow row)
    {
        var n = row.Note;
        return new StudyNoteDto(
            n.Id,
            n.ProjectId,
            n.DocumentId,
            row.DocumentTitle,
            n.ChunkId,
            row.ChunkIndex,
            n.SessionId,
            n.Title,
            n.ContentMarkdown,
            n.SourcePageNumber,
            n.Language,
            n.SourceType.ToString(),
            ParseTags(n.TagsJson),
            n.HighlightColor,
            n.HighlightQuote,
            n.HighlightStart,
            n.HighlightEnd,
            n.InReviewQueue,
            n.ReviewCount,
            n.ReviewIntervalDays,
            n.NextReviewAt,
            n.LastConfidence,
            n.LastRecallCorrect,
            n.MemoryHook,
            n.Version,
            n.CreatedAt,
            n.UpdatedAt);
    }

    private sealed record NoteRow(StudyNote Note, string? DocumentTitle, int? ChunkIndex);
}
