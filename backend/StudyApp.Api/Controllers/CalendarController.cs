using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyApp.Api.Contracts;
using StudyApp.Api.Data;
using StudyApp.Api.Domain.Entities;
using StudyApp.Api.Extensions;

namespace StudyApp.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/calendar")]
public sealed class CalendarController(AppDbContext db) : ControllerBase
{
    private static readonly HashSet<string> AllowedStatuses =
        new(StringComparer.OrdinalIgnoreCase) { "planned", "completed", "dismissed" };

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CalendarEntryDto>>> List(CancellationToken ct)
    {
        var userId = User.GetUserId();
        var entries = await db.CalendarEntries
            .AsNoTracking()
            .Where(c => c.UserId == userId && c.Status != "dismissed")
            .OrderBy(c => c.ScheduledDate)
            .ThenByDescending(c => c.CreatedAt)
            .Take(30)
            .Select(c => new CalendarEntryDto(
                c.Id,
                c.ProjectId,
                string.IsNullOrWhiteSpace(c.Project.CourseCode)
                    ? c.Project.Name
                    : $"{c.Project.CourseCode} · {c.Project.Name}",
                c.DocumentId,
                c.Document != null ? c.Document.Title : null,
                c.ChunkId,
                c.SessionId,
                c.Title,
                c.CueText,
                c.ScheduledDate.ToString("yyyy-MM-dd"),
                c.Status,
                c.CreatedAt))
            .ToListAsync(ct);

        return Ok(entries);
    }

    [HttpPost]
    public async Task<ActionResult<CalendarEntryDto>> Create(
        CreateCalendarEntryRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();

        if (!DateOnly.TryParse(request.ScheduledDate, out var scheduledDate))
        {
            return BadRequest(new { message = "Invalid scheduledDate. Use YYYY-MM-DD format." });
        }

        var project = await db.Projects
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == request.ProjectId && p.Workspace.OwnerId == userId, ct);

        if (project is null)
        {
            return NotFound(new { message = "Course not found." });
        }

        string? documentTitle = null;
        if (request.DocumentId.HasValue)
        {
            var doc = await db.Documents
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.Id == request.DocumentId.Value && d.ProjectId == project.Id, ct);
            if (doc is null)
            {
                return BadRequest(new { message = "Document does not belong to this course." });
            }
            documentTitle = doc.Title;
        }

        var entry = new CalendarEntry
        {
            UserId = userId,
            ProjectId = project.Id,
            DocumentId = request.DocumentId,
            ChunkId = request.ChunkId,
            SessionId = request.SessionId,
            Title = request.Title.Trim(),
            CueText = string.IsNullOrWhiteSpace(request.CueText) ? null : request.CueText.Trim(),
            ScheduledDate = scheduledDate,
            Status = "planned"
        };

        db.CalendarEntries.Add(entry);
        await db.SaveChangesAsync(ct);

        var courseName = string.IsNullOrWhiteSpace(project.CourseCode)
            ? project.Name
            : $"{project.CourseCode} · {project.Name}";

        return Ok(new CalendarEntryDto(
            entry.Id,
            entry.ProjectId,
            courseName,
            entry.DocumentId,
            documentTitle,
            entry.ChunkId,
            entry.SessionId,
            entry.Title,
            entry.CueText,
            entry.ScheduledDate.ToString("yyyy-MM-dd"),
            entry.Status,
            entry.CreatedAt));
    }

    [HttpPatch("{entryId:guid}")]
    public async Task<ActionResult<CalendarEntryDto>> Patch(
        Guid entryId,
        PatchCalendarEntryRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var entry = await db.CalendarEntries
            .Include(c => c.Project)
            .Include(c => c.Document)
            .FirstOrDefaultAsync(c => c.Id == entryId && c.UserId == userId, ct);

        if (entry is null)
        {
            return NotFound();
        }

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            var clean = request.Status.Trim().ToLowerInvariant();
            if (!AllowedStatuses.Contains(clean))
            {
                return BadRequest(new { message = "Invalid status. Use planned, completed, or dismissed." });
            }
            entry.Status = clean;
        }

        if (!string.IsNullOrWhiteSpace(request.ScheduledDate))
        {
            if (!DateOnly.TryParse(request.ScheduledDate, out var parsedDate))
            {
                return BadRequest(new { message = "Invalid scheduledDate. Use YYYY-MM-DD format." });
            }
            entry.ScheduledDate = parsedDate;
        }

        if (!string.IsNullOrWhiteSpace(request.Title))
        {
            entry.Title = request.Title.Trim();
        }

        if (request.CueText is not null)
        {
            entry.CueText = string.IsNullOrWhiteSpace(request.CueText) ? null : request.CueText.Trim();
        }

        await db.SaveChangesAsync(ct);

        var courseName = string.IsNullOrWhiteSpace(entry.Project.CourseCode)
            ? entry.Project.Name
            : $"{entry.Project.CourseCode} · {entry.Project.Name}";

        return Ok(new CalendarEntryDto(
            entry.Id,
            entry.ProjectId,
            courseName,
            entry.DocumentId,
            entry.Document?.Title,
            entry.ChunkId,
            entry.SessionId,
            entry.Title,
            entry.CueText,
            entry.ScheduledDate.ToString("yyyy-MM-dd"),
            entry.Status,
            entry.CreatedAt));
    }

    [HttpDelete("{entryId:guid}")]
    public async Task<IActionResult> Delete(Guid entryId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var entry = await db.CalendarEntries
            .FirstOrDefaultAsync(c => c.Id == entryId && c.UserId == userId, ct);

        if (entry is null)
        {
            return NotFound();
        }

        db.CalendarEntries.Remove(entry);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }
}
