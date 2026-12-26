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
public sealed class SessionsController(AppDbContext db) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [HttpGet("api/projects/{projectId:guid}/sessions")]
    public async Task<ActionResult<IReadOnlyList<StudySessionDto>>> ListByProject(Guid projectId, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var sessions = await db.StudySessions
            .AsNoTracking()
            .Where(s => s.ProjectId == projectId
                && s.UserId == userId
                && s.Mode != "quiz"
                && s.Mode != "manual_quiz")
            .OrderByDescending(s => s.StartedAt)
            .ToListAsync(ct);

        return Ok(sessions.Select(MapToDto).ToList());
    }

    [HttpPost("api/sessions")]
    public async Task<ActionResult<StudySessionDto>> Create(CreateStudySessionRequest request, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var document = await db.Documents
            .AsNoTracking()
            .FirstOrDefaultAsync(
                d => d.Id == request.DocumentId
                     && d.ProjectId == request.ProjectId
                     && d.Project.Workspace.OwnerId == userId,
                ct);

        if (document is null)
        {
            return NotFound(new { message = "Document not found in this project." });
        }

        var selectedIds = request.SelectedChunkIds ?? [];
        var session = new StudySession
        {
            ProjectId = request.ProjectId,
            DocumentId = request.DocumentId,
            UserId = userId,
            Mode = string.IsNullOrWhiteSpace(request.Mode) ? "3_steps" : request.Mode.Trim(),
            Goal = request.Goal?.Trim(),
            SelectedChunkIdsJson = JsonSerializer.Serialize(selectedIds, JsonOpts),
            PlannedMinutes = request.PlannedMinutes is > 0 and <= 240 ? request.PlannedMinutes : null,
            ReadingQuestion = string.IsNullOrWhiteSpace(request.ReadingQuestion) ? null : request.ReadingQuestion.Trim(),
            WarmupChunkId = request.WarmupChunkId,
            WarmupRecallText = string.IsNullOrWhiteSpace(request.WarmupRecallText) ? null : request.WarmupRecallText.Trim(),
            LastChunkId = request.LastChunkId,
            HelpLevelUsed = ReviewScheduler.NormalizeHelpLevel(request.HelpLevelUsed)
        };

        db.StudySessions.Add(session);
        await db.SaveChangesAsync(ct);

        return Ok(MapToDto(session));
    }

    [HttpPatch("api/sessions/{sessionId:guid}")]
    public async Task<ActionResult<StudySessionDto>> Patch(
        Guid sessionId,
        PatchStudySessionRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var session = await db.StudySessions
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId, ct);

        if (session is null)
        {
            return NotFound();
        }

        if (request.CurrentStep.HasValue && request.CurrentStep.Value >= 1)
        {
            session.CurrentStep = request.CurrentStep.Value;
        }

        if (request.Goal is not null)
        {
            session.Goal = request.Goal.Trim();
        }

        if (request.PlannedMinutes.HasValue && request.PlannedMinutes.Value is > 0 and <= 240)
        {
            session.PlannedMinutes = request.PlannedMinutes.Value;
        }

        if (request.ReadingQuestion is not null)
        {
            session.ReadingQuestion = string.IsNullOrWhiteSpace(request.ReadingQuestion)
                ? null
                : request.ReadingQuestion.Trim();
        }

        if (request.ReadingQuestionAnswer is not null)
        {
            session.ReadingQuestionAnswer = string.IsNullOrWhiteSpace(request.ReadingQuestionAnswer)
                ? null
                : request.ReadingQuestionAnswer.Trim();
        }

        if (request.WarmupRecallText is not null)
        {
            session.WarmupRecallText = string.IsNullOrWhiteSpace(request.WarmupRecallText)
                ? null
                : request.WarmupRecallText.Trim();
        }

        if (request.RecallText is not null)
        {
            session.RecallText = request.RecallText;
        }

        if (request.ParkedThoughts is not null)
        {
            session.ParkedThoughtsJson = JsonSerializer.Serialize(request.ParkedThoughts.Take(50).ToList(), JsonOpts);
        }

        if (request.TurningPoints is not null)
        {
            session.TurningPointsJson = JsonSerializer.Serialize(request.TurningPoints.Take(50).ToList(), JsonOpts);
        }

        if (!string.IsNullOrWhiteSpace(request.HelpLevelUsed))
        {
            session.HelpLevelUsed = ReviewScheduler.MergeHelpLevel(session.HelpLevelUsed, request.HelpLevelUsed);
        }

        if (request.LastChunkId.HasValue)
        {
            session.LastChunkId = request.LastChunkId.Value;
        }

        if (!string.IsNullOrWhiteSpace(request.Status)
            && Enum.TryParse<StudySessionStatus>(request.Status, ignoreCase: true, out var parsedStatus))
        {
            session.Status = parsedStatus;
            if (parsedStatus == StudySessionStatus.Completed && session.CompletedAt is null)
            {
                session.CompletedAt = DateTimeOffset.UtcNow;
            }
        }

        await db.SaveChangesAsync(ct);
        return Ok(MapToDto(session));
    }

    [HttpPut("api/sessions/{sessionId:guid}/recall")]
    public async Task<ActionResult<StudySessionDto>> SaveRecall(
        Guid sessionId,
        UpdateRecallRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var session = await db.StudySessions
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId, ct);

        if (session is null)
        {
            return NotFound();
        }

        session.RecallText = request.RecallText;
        session.CurrentStep = Math.Max(session.CurrentStep, 3);
        await db.SaveChangesAsync(ct);
        return Ok(MapToDto(session));
    }

    private static T DeserializeSafe<T>(string json, T fallback)
    {
        try
        {
            return JsonSerializer.Deserialize<T>(json, JsonOpts) ?? fallback;
        }
        catch
        {
            return fallback;
        }
    }

    private static StudySessionDto MapToDto(StudySession s)
    {
        var chunkIds = DeserializeSafe(s.SelectedChunkIdsJson, new List<Guid>());
        var parked = DeserializeSafe(s.ParkedThoughtsJson, new List<ParkedThoughtDto>());
        var turning = DeserializeSafe(s.TurningPointsJson, new List<TurningPointDto>());

        return new StudySessionDto(
            s.Id,
            s.ProjectId,
            s.DocumentId,
            s.Mode,
            s.Goal,
            s.CurrentStep,
            chunkIds,
            s.RecallText,
            s.RecallFeedbackText,
            s.PlannedMinutes,
            s.ReadingQuestion,
            s.ReadingQuestionAnswer,
            s.WarmupChunkId,
            s.WarmupRecallText,
            parked,
            turning,
            s.HelpLevelUsed,
            s.LastChunkId,
            s.Status.ToString(),
            s.StartedAt,
            s.CompletedAt);
    }
}
