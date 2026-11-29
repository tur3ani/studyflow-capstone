using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using StudyApp.Api.Contracts;
using StudyApp.Api.Data;
using StudyApp.Api.Extensions;
using StudyApp.Api.Services;

namespace StudyApp.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/chunks")]
public sealed class ChunksController(AppDbContext db, IAiServiceClient aiService) : ControllerBase
{
    /// <summary>
    /// Explains a specific chunk in the requested language without writing a note.
    /// Saving a note is intentionally a separate action (POST /api/notes).
    /// </summary>
    [HttpPost("{chunkId:guid}/explain")]
    public async Task<ActionResult<ExplainChunkResponse>> Explain(
        Guid chunkId,
        ExplainChunkRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();

        var chunk = await db.DocumentChunks
            .AsNoTracking()
            .Include(c => c.Document)
            .ThenInclude(d => d.Project)
            .FirstOrDefaultAsync(
                c => c.Id == chunkId && c.Document.Project.Workspace.OwnerId == userId,
                ct);

        if (chunk is null)
        {
            return NotFound(new { message = "Paragraph chunk not found in your projects." });
        }

        if (request.Scope is not ("paragraph" or "lecture"))
            return BadRequest(new { message = "Unknown explanation scope." });

        var passages = new List<LecturePassage>();
        if (request.Scope == "lecture")
        {
            if (aiService.ProviderMode == "mock")
                return StatusCode(503, new { message = "Enable the Python explanation service for lecture search." });
            passages = await db.DocumentChunks.AsNoTracking()
                .Where(c => c.DocumentId == chunk.DocumentId && c.Document.Project.Workspace.OwnerId == userId
                    && !c.NeedsOcr && c.Content != "")
                .OrderBy(c => c.ChunkIndex)
                .Select(c => new LecturePassage(c.Id, c.PageNumber, c.Content)).ToListAsync(ct);
        }

        var pythonRequest = new PythonExplainChunkRequest(
            DocumentId: chunk.DocumentId,
            ChunkId: chunk.Id,
            PageNumber: chunk.PageNumber,
            Heading: chunk.Heading,
            PassageText: chunk.Content,
            TargetLanguage: string.IsNullOrWhiteSpace(request.TargetLanguage) ? "ar" : request.TargetLanguage.Trim(),
            Mode: string.IsNullOrWhiteSpace(request.Mode) ? "explain_concept" : request.Mode.Trim(),
            SelectedTerm: request.SelectedTerm,
            ExplanationRulesJson: chunk.Document.Project.ExplanationRulesJson,
            Scope: request.Scope, Question: request.Question, Passages: passages);

        PythonExplainChunkResponse aiResult;
        try
        {
            aiResult = await aiService.ExplainChunkAsync(pythonRequest, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            return StatusCode(503, new { message = "Explanation service unavailable. Check the Python terminal and Gemini key." });
        }
        var cited = (aiResult.SourceChunkIds ?? []).ToHashSet();
        var references = passages.Where(p => cited.Contains(p.ChunkId))
            .Select(p => new PassageReference(p.ChunkId, p.PageNumber)).ToList();

        return Ok(new ExplainChunkResponse(
            DocumentId: chunk.DocumentId,
            ChunkId: chunk.Id,
            SourcePageNumber: chunk.PageNumber,
            Heading: chunk.Heading,
            TargetLanguage: pythonRequest.TargetLanguage,
            Explanation: aiResult.Explanation,
            KeyTerms: aiResult.KeyTerms,
            SuggestedNoteTitle: aiResult.SuggestedNoteTitle,
            ProviderMode: aiService.ProviderMode, References: references));
    }
}
