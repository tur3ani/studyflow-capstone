using System.Text;
using System.Text.RegularExpressions;
using StudyApp.Api.Contracts;
using UglyToad.PdfPig;
using UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor;

namespace StudyApp.Api.Services;

/// <summary>
/// Local development mock for the Python AI service.
/// Uses PdfPig to perform real PDF page/paragraph extraction and returns structured bilingual explanations
/// so frontend, C# API, and PostgreSQL flows can be tested end-to-end before the Python service is running.
/// </summary>
public sealed partial class MockAiServiceClient : IAiServiceClient
{
    public string ProviderMode => "mock";

    public Task<PythonExtractResponse> ExtractDocumentAsync(
        Stream fileStream,
        string fileName,
        string contentType,
        Guid documentId,
        CancellationToken ct)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (ext is ".txt" or ".md")
        {
            using var reader = new StreamReader(fileStream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
            var text = reader.ReadToEnd();
            var textChunks = SplitPageIntoChunks(text, pageNumber: 1, startingIndex: 1);
            return Task.FromResult(new PythonExtractResponse(1, textChunks));
        }

        using var ms = new MemoryStream();
        fileStream.CopyTo(ms);
        ms.Position = 0;

        var chunks = new List<ExtractedChunkPayload>();
        var chunkIndex = 1;
        int pageCount;

        using (var pdf = PdfDocument.Open(ms))
        {
            pageCount = pdf.NumberOfPages;
            for (var p = 1; p <= pageCount; p++)
            {
                ct.ThrowIfCancellationRequested();
                var page = pdf.GetPage(p);
                var rawText = (ContentOrderTextExtractor.GetText(page) ?? string.Empty)
                    .Replace("\0", string.Empty)
                    .Trim();

                if (string.IsNullOrWhiteSpace(rawText))
                {
                    chunks.Add(new ExtractedChunkPayload(
                        ChunkIndex: chunkIndex++,
                        PageNumber: p,
                        Heading: $"Page {p} (Scanned / Image Page)",
                        Content: $"[No embedded text was detected on page {p}. When connected to the Python AI service, OCR will extract text from this scanned page.]",
                        CharStart: 0,
                        CharEnd: 0,
                        NeedsOcr: true));
                    continue;
                }

                var pageChunks = SplitPageIntoChunks(rawText, p, chunkIndex);
                chunks.AddRange(pageChunks);
                chunkIndex += pageChunks.Count;
            }
        }

        if (chunks.Count == 0)
        {
            chunks.Add(new ExtractedChunkPayload(
                ChunkIndex: 1,
                PageNumber: 1,
                Heading: Path.GetFileNameWithoutExtension(fileName),
                Content: "[Document contained no extractable text.]",
                CharStart: 0,
                CharEnd: 0,
                NeedsOcr: true));
            pageCount = Math.Max(1, pageCount);
        }

        return Task.FromResult(new PythonExtractResponse(pageCount, chunks));
    }

    public Task<PythonExplainChunkResponse> ExplainChunkAsync(
        PythonExplainChunkRequest request,
        CancellationToken ct)
    {
        var terms = ExtractCandidateTechnicalTerms(request.PassageText, request.SelectedTerm);
        var primaryTerm = !string.IsNullOrWhiteSpace(request.SelectedTerm)
            ? request.SelectedTerm.Trim()
            : (terms.FirstOrDefault() ?? request.Heading ?? "Concept");

        var isArabic = !string.Equals(request.TargetLanguage, "en", StringComparison.OrdinalIgnoreCase);
        var headingLabel = string.IsNullOrWhiteSpace(request.Heading)
            ? $"صفحة {request.PageNumber}"
            : request.Heading;

        string explanation;
        string suggestedTitle;

        var normalizedMode = (request.Mode ?? "explain_concept").Trim().ToLowerInvariant();
        var studentDraft = (request.Question ?? string.Empty).Trim();

        if (normalizedMode is "hint_nudge" or "hint_clue" or "classmate_probe" or "stuck_reframe")
        {
            var termsText = terms.Count > 0 ? string.Join(isArabic ? "، " : ", ", terms.Select(t => $"`{t}`")) : $"`{primaryTerm}`";
            var draftNote = string.IsNullOrWhiteSpace(studentDraft)
                ? string.Empty
                : (isArabic ? $"بناءً على محاولتك («{Truncate(studentDraft, 120)}»): " : $"Looking at your draft (\"{Truncate(studentDraft, 120)}\"): ");

            if (isArabic)
            {
                explanation = normalizedMode switch
                {
                    "hint_nudge" => $"{draftNote}تلميح سريع دون كشف الإجابة الكاملة: راجع الدور الدقيق لـ {termsText} في الفقرة (ص {request.PageNumber}) واسأل نفسك: ما الشرط أو السبب الذي يجعل هذا المفهوم يعمل أو يتغير؟",
                    "hint_clue" => $"{draftNote}إشارة أقرب من النص: ركّز على العلاقة بين {termsText} في «{headingLabel}». حاول ربط المصطلح بنتيجته المباشرة المذكورة في المقطع قبل فتح الشرح الكامل.",
                    "classmate_probe" => $"{draftNote}جميل! لكن لو كنتُ زميلك أسمع شرحك الآن فسأسألك سؤالاً واحداً: كيف يرتبط {primaryTerm} تحديداً بالنتيجة المذكورة في الصفحة {request.PageNumber}، وماذا يحدث لو غاب هذا الشرط؟",
                    _ => $"لنبدأ بأصغر خطوة ممكنة في «{headingLabel}» (ص {request.PageNumber}): اقرأ الجملة الأولى التي تذكر `{primaryTerm}` واكتب في سطر واحد فقط ماذا تعني بكلماتك قبل الانتقال لبقية الفقرة."
                };
                suggestedTitle = normalizedMode == "classmate_probe"
                    ? $"{primaryTerm} — شرح ذاتي (ص {request.PageNumber})"
                    : $"{primaryTerm} — تلميح (ص {request.PageNumber})";
            }
            else
            {
                explanation = normalizedMode switch
                {
                    "hint_nudge" => $"{draftNote}Quick nudge (without giving the answer away): re-check how {termsText} behave in this passage (p. {request.PageNumber}). What condition or mechanism drives the outcome here?",
                    "hint_clue" => $"{draftNote}Stronger clue from \"{request.Heading ?? $"Page {request.PageNumber}"}\": connect {termsText} to the cause-and-effect boundary mentioned in this paragraph, then revise your sentence before revealing the full explanation.",
                    "classmate_probe" => $"{draftNote}Gotcha — as a classmate listening to your explanation, one part is still fuzzy to me: how exactly does `{primaryTerm}` lead to the result on page {request.PageNumber}, and what would break if that piece were missing?",
                    _ => $"Smallest first step for \"{request.Heading ?? $"Page {request.PageNumber}"}\": read just the sentence introducing `{primaryTerm}` and write one plain sentence describing what it does before tackling the rest."
                };
                suggestedTitle = normalizedMode == "classmate_probe"
                    ? $"{primaryTerm} — Self-Explanation (p. {request.PageNumber})"
                    : $"{primaryTerm} — Hint Notes (p. {request.PageNumber})";
            }

            return Task.FromResult(new PythonExplainChunkResponse(
                Explanation: explanation,
                KeyTerms: terms,
                SuggestedNoteTitle: suggestedTitle,
                SourcePageNumber: request.PageNumber));
        }

        if (isArabic)
        {
            var termsLine = terms.Count > 0
                ? string.Join("، ", terms.Select(t => $"`{t}`"))
                : $"`{primaryTerm}`";

            var previewSnippet = Truncate(request.PassageText, 190);
            var modeHeader = request.Mode switch
            {
                "explain_term" => $"**تعريف المصطلح (`{primaryTerm}`):**",
                "story_mode" => "**ملخص سطر واحد (Story Mode Draft):**",
                "example" => "**شرح مع مثال تطبيقي:**",
                _ => "**الشرح المبسط للفقرة:**"
            };

            explanation =
                $"""
                {modeHeader}
                تتناول هذه الفقرة من **{headingLabel}** (الصفحة {request.PageNumber}) مفهوم **{primaryTerm}** بشكل مباشر ومرتبط بسياق المحاضرة.

                - **الفكرة الأساسية:** يوضح النص المصدري كيف يعمل المفهوم ولماذا يُستخدم عملياً مع الحفاظ على المصطلحات التقنية بالإنجليزية: {termsLine}.
                - **الربط بالنص الأصلي:** "{previewSnippet}"
                - **نقطة للمراجعة:** تأكد عند المذاكرة من قدرتك على شرح **{primaryTerm}** بأسلوبك الخاص وذكر حالتين أو جانبيْن للمفهوم (مثل التوسع والتقليص أو المزايا والقيود إن وُجدت في النص).
                """;

            suggestedTitle = $"{primaryTerm} — شرح (ص {request.PageNumber})";
        }
        else
        {
            var termsLine = terms.Count > 0
                ? string.Join(", ", terms.Select(t => $"`{t}`"))
                : $"`{primaryTerm}`";

            explanation =
                $"""
                **Concept Explanation (`{primaryTerm}` — Page {request.PageNumber}):**
                This passage under **{request.Heading ?? $"Page {request.PageNumber}"}** introduces **{primaryTerm}** and connects it to the surrounding lecture topic.

                - **Key terms preserved:** {termsLine}
                - **Core takeaway:** Focus on the mechanism, cause-and-effect relationship, and practical boundary conditions described in this paragraph.
                - **Active recall check:** Try restating this passage in one sentence without looking back at page {request.PageNumber}.
                """;

            suggestedTitle = $"{primaryTerm} — Notes (p. {request.PageNumber})";
        }

        return Task.FromResult(new PythonExplainChunkResponse(
            Explanation: explanation,
            KeyTerms: terms,
            SuggestedNoteTitle: suggestedTitle,
            SourcePageNumber: request.PageNumber));
    }

    private static List<ExtractedChunkPayload> SplitPageIntoChunks(string rawText, int pageNumber, int startingIndex)
    {
        var normalized = rawText.Replace("\r\n", "\n").Replace('\r', '\n');
        var rawBlocks = MultiNewlineRegex().Split(normalized)
            .Select(b => b.Trim())
            .Where(b => !string.IsNullOrWhiteSpace(b))
            .ToList();

        // If the PDF text had single newlines only, split by line groups / sentences into ~600-char chunks.
        if (rawBlocks.Count == 1 && rawBlocks[0].Length > 750)
        {
            rawBlocks = SplitLongBlock(normalized, maxLength: 650);
        }

        var results = new List<ExtractedChunkPayload>();
        string? currentHeading = null;
        var currentIndex = startingIndex;
        var cursor = 0;

        foreach (var rawBlock in rawBlocks)
        {
            // Check whether a multi-line paragraph begins with its own short section heading line
            // (e.g. "1.1 What Is Cloud Elasticity?\nElasticity is..." or "## Heading\nBody...").
            string? blockHeading = null;
            var blockBody = rawBlock;
            var firstNewline = rawBlock.IndexOf('\n');
            if (firstNewline > 0)
            {
                var firstLine = WhitespaceCleanupRegex().Replace(rawBlock[..firstNewline].Trim(), " ").TrimStart('#', ' ');
                var rest = WhitespaceCleanupRegex().Replace(rawBlock[(firstNewline + 1)..].Trim(), " ");
                if (firstLine.Length is >= 3 and <= 90
                    && !firstLine.EndsWith('.')
                    && rest.Length >= 25)
                {
                    blockHeading = firstLine;
                    blockBody = rest;
                }
            }

            var block = blockHeading is not null
                ? blockBody
                : WhitespaceCleanupRegex().Replace(rawBlock, " ");

            // Short standalone title-like block becomes the heading for the following passage.
            if (blockHeading is null
                && block.Length <= 85
                && !block.EndsWith('.')
                && !block.EndsWith('?')
                && rawBlocks.Count > 1)
            {
                currentHeading = block.TrimStart('#', ' ');
                cursor += rawBlock.Length + 2;
                continue;
            }

            if (block.Length < 25 && results.Count > 0)
            {
                // Merge tiny trailing fragments into previous chunk
                var prev = results[^1];
                var merged = $"{prev.Content}\n{block}";
                results[^1] = prev with { Content = merged, CharEnd = prev.CharStart + merged.Length };
                cursor += rawBlock.Length + 2;
                continue;
            }

            var effectiveHeading = blockHeading ?? currentHeading ?? $"Page {pageNumber} · Passage {results.Count + 1}";
            var start = cursor;
            var end = start + block.Length;
            cursor = end + 1;

            results.Add(new ExtractedChunkPayload(
                ChunkIndex: currentIndex++,
                PageNumber: pageNumber,
                Heading: effectiveHeading,
                Content: block,
                CharStart: start,
                CharEnd: end,
                NeedsOcr: false));
        }

        if (results.Count == 0 && !string.IsNullOrWhiteSpace(currentHeading))
        {
            results.Add(new ExtractedChunkPayload(
                ChunkIndex: currentIndex,
                PageNumber: pageNumber,
                Heading: currentHeading,
                Content: currentHeading,
                CharStart: 0,
                CharEnd: currentHeading.Length,
                NeedsOcr: false));
        }

        return results;
    }

    private static List<string> SplitLongBlock(string text, int maxLength)
    {
        var lines = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var chunks = new List<string>();
        var sb = new StringBuilder();

        foreach (var line in lines)
        {
            if (sb.Length > 0 && sb.Length + line.Length + 1 > maxLength)
            {
                chunks.Add(sb.ToString().Trim());
                sb.Clear();
            }

            if (sb.Length > 0)
            {
                sb.Append(' ');
            }

            sb.Append(line);
        }

        if (sb.Length > 0)
        {
            chunks.Add(sb.ToString().Trim());
        }

        return chunks;
    }

    private static List<string> ExtractCandidateTechnicalTerms(string text, string? selectedTerm)
    {
        var results = new List<string>();
        if (!string.IsNullOrWhiteSpace(selectedTerm))
        {
            results.Add(selectedTerm.Trim());
        }

        var matches = EnglishTermRegex().Matches(text);
        var stopWords = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "The", "This", "That", "With", "From", "Into", "When", "Where", "What", "Which",
            "Page", "Chapter", "Lecture", "Figure", "Table", "Section", "Example", "Because",
            "However", "Therefore", "These", "Those", "Their", "There", "About", "After", "Before",
            "Unlike", "Instead", "Without", "Within", "Although", "While", "Using", "Being", "Having",
            "Every", "First", "Second", "Third", "Other", "Since", "Under", "Through", "During",
            "Between", "Should", "Would", "Could", "Special", "Topics", "Introduction", "Objectives",
            "Assignment", "Summary", "Overview", "Review", "Notes", "Happy", "Code", "Fall", "Spring"
        };

        foreach (Match match in matches)
        {
            var term = match.Value.Trim();
            if (term.Length < 4 || stopWords.Contains(term))
            {
                continue;
            }

            if (!results.Contains(term, StringComparer.OrdinalIgnoreCase))
            {
                results.Add(term);
            }

            if (results.Count >= 5)
            {
                break;
            }
        }

        return results;
    }

    private static string Truncate(string value, int maxLength)
    {
        if (value.Length <= maxLength)
        {
            return value;
        }

        return value[..maxLength].TrimEnd() + "...";
    }

    [GeneratedRegex(@"\n\s*\n+")]
    private static partial Regex MultiNewlineRegex();

    [GeneratedRegex(@"[ \t]+")]
    private static partial Regex WhitespaceCleanupRegex();

    [GeneratedRegex(@"\b(?:[A-Z]{2,}|[A-Z][a-z]+(?:[A-Z][a-z]+)*|[a-zA-Z]+-[a-zA-Z]+)\b")]
    private static partial Regex EnglishTermRegex();
}
