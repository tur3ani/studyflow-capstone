namespace StudyApp.Api.Services;

public static class ReviewScheduler
{
    public static (int NextIntervalDays, DateTimeOffset NextReviewAt, string NormalizedConfidence) ComputeNextReview(
        int currentIntervalDays,
        string? confidence,
        bool wasCorrect,
        DateTimeOffset nowUtc)
    {
        var normalized = (confidence ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "sure" => "sure",
            "guessing" => "guessing",
            _ => "shaky"
        };

        if (!wasCorrect)
        {
            return (1, nowUtc.AddHours(12), normalized);
        }

        var nextDays = normalized switch
        {
            "sure" => Math.Max(3, currentIntervalDays <= 0 ? 3 : currentIntervalDays * 2),
            "shaky" => Math.Max(1, currentIntervalDays <= 0 ? 1 : (int)Math.Round(currentIntervalDays * 1.3)),
            _ => 1
        };

        return (nextDays, nowUtc.AddDays(nextDays), normalized);
    }

    public static string MergeHelpLevel(string? current, string? incoming)
    {
        static int Rank(string? level) => (level ?? "none").Trim().ToLowerInvariant() switch
        {
            "full" => 3,
            "clue" => 2,
            "nudge" => 1,
            _ => 0
        };

        var curNorm = NormalizeHelpLevel(current);
        var incNorm = NormalizeHelpLevel(incoming);
        return Rank(incNorm) >= Rank(curNorm) ? incNorm : curNorm;
    }

    public static string NormalizeHelpLevel(string? level) => (level ?? "none").Trim().ToLowerInvariant() switch
    {
        "full" => "full",
        "clue" => "clue",
        "nudge" => "nudge",
        _ => "none"
    };
}
