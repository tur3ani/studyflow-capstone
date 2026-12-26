export type StudyProfileId = 'pure' | 'balanced' | 'full' | 'custom';

export interface AiPreferences {
  profileId: StudyProfileId;
  customProfileName: string;
  explanations: boolean;
  quizDrafts: boolean;
  recallHints: boolean;
  guidedSessions: boolean;
}

export const PREFS_STORAGE_KEY_V2 = 'studyflow_mode_profiles_v2';
export const PREFS_STORAGE_KEY_V3 = 'studyflow_mode_profiles_v3';

export const DEFAULT_AI_PREFS: AiPreferences = {
  profileId: 'pure',
  customProfileName: 'My Custom Mode',
  explanations: false,
  quizDrafts: false,
  recallHints: false,
  guidedSessions: false,
};

function isProfileId(val: unknown): val is StudyProfileId {
  return val === 'pure' || val === 'balanced' || val === 'full' || val === 'custom';
}

export function loadMigratedPreferences(
  readStorage: (key: string) => string | null
): AiPreferences {
  try {
    const rawV3 = readStorage(PREFS_STORAGE_KEY_V3);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<AiPreferences>;
      const profileId = isProfileId(parsed.profileId) ? parsed.profileId : 'pure';
      return {
        profileId,
        customProfileName:
          typeof parsed.customProfileName === 'string'
            ? parsed.customProfileName
            : DEFAULT_AI_PREFS.customProfileName,
        explanations: Boolean(parsed.explanations),
        quizDrafts: Boolean(parsed.quizDrafts),
        recallHints: Boolean(parsed.recallHints),
        guidedSessions: Boolean(parsed.guidedSessions),
      };
    }

    const rawV2 = readStorage(PREFS_STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AiPreferences>;
      const profileId = isProfileId(parsed.profileId) ? parsed.profileId : 'pure';
      return {
        profileId,
        customProfileName:
          typeof parsed.customProfileName === 'string'
            ? parsed.customProfileName
            : DEFAULT_AI_PREFS.customProfileName,
        explanations: Boolean(parsed.explanations),
        quizDrafts: Boolean(parsed.quizDrafts),
        recallHints: Boolean(parsed.recallHints),
        guidedSessions: profileId === 'full',
      };
    }
  } catch {
    // Fall back safely to default Pure Study profile on malformed storage
  }

  return { ...DEFAULT_AI_PREFS };
}
