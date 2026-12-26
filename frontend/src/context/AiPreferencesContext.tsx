import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  loadMigratedPreferences,
  PREFS_STORAGE_KEY_V3,
  type AiPreferences,
  type StudyProfileId,
} from '../utils/profileMigration';

export type { AiPreferences, StudyProfileId };

export interface StudyProfilePreset {
  id: Exclude<StudyProfileId, 'custom'>;
  name: string;
  tagline: string;
  explanations: boolean;
  quizDrafts: boolean;
  recallHints: boolean;
  guidedSessions: boolean;
}

export const DEFAULT_STUDY_PROFILES: StudyProfilePreset[] = [
  {
    id: 'pure',
    name: 'Pure Study',
    tagline: 'Distraction-free reading, highlights, notes, glossary, active recall & flashcards — zero AI',
    explanations: false,
    quizDrafts: false,
    recallHints: false,
    guidedSessions: false,
  },
  {
    id: 'balanced',
    name: 'Guided Companion',
    tagline: 'Open straight into your lecture, with stepped AI hints & explanations only when you ask',
    explanations: true,
    quizDrafts: false,
    recallHints: true,
    guidedSessions: false,
  },
  {
    id: 'full',
    name: 'Full AI Assist',
    tagline: 'Structured focus sessions — optional reading question, stuck helper, classmate probe & wrap-up',
    explanations: true,
    quizDrafts: true,
    recallHints: true,
    guidedSessions: true,
  },
];

export type CustomFeatureKey = 'explanations' | 'quizDrafts' | 'recallHints' | 'guidedSessions';

interface AiPreferencesContextValue {
  prefs: AiPreferences;
  activeProfileLabel: string;
  activeFeatureCount: number;
  canUseAiExplain: boolean;
  canUseAiQuiz: boolean;
  canUseAiHints: boolean;
  canUseGuidedSessions: boolean;
  canUseClassmateProbe: boolean;
  selectProfile: (profileId: StudyProfileId) => void;
  setCustomProfileName: (name: string) => void;
  toggleCustomFeature: (feature: CustomFeatureKey) => void;
}

const AiPreferencesContext = createContext<AiPreferencesContextValue | null>(null);

export function AiPreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<AiPreferences>(() =>
    loadMigratedPreferences((k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    })
  );

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY_V3, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  const selectProfile = (profileId: StudyProfileId) => {
    if (profileId === 'custom') {
      setPrefs((prev) => ({ ...prev, profileId: 'custom' }));
      return;
    }
    const preset = DEFAULT_STUDY_PROFILES.find((p) => p.id === profileId) ?? DEFAULT_STUDY_PROFILES[0];
    setPrefs((prev) => ({
      ...prev,
      profileId: preset.id,
      explanations: preset.explanations,
      quizDrafts: preset.quizDrafts,
      recallHints: preset.recallHints,
      guidedSessions: preset.guidedSessions,
    }));
  };

  const setCustomProfileName = (name: string) => {
    setPrefs((prev) => ({
      ...prev,
      profileId: 'custom',
      customProfileName: name,
    }));
  };

  const toggleCustomFeature = (feature: CustomFeatureKey) => {
    setPrefs((prev) => ({
      ...prev,
      profileId: 'custom',
      [feature]: !prev[feature],
    }));
  };

  const canUseAiExplain = prefs.explanations;
  const canUseAiQuiz = prefs.quizDrafts;
  const canUseAiHints = prefs.recallHints;
  const canUseGuidedSessions = prefs.guidedSessions;
  const canUseClassmateProbe = prefs.explanations && prefs.guidedSessions;

  const activeFeatureCount =
    (canUseAiExplain ? 1 : 0) +
    (canUseAiQuiz ? 1 : 0) +
    (canUseAiHints ? 1 : 0) +
    (canUseGuidedSessions ? 1 : 0);

  const activeProfileLabel =
    prefs.profileId === 'custom'
      ? prefs.customProfileName.trim() || 'Custom Mode'
      : (DEFAULT_STUDY_PROFILES.find((p) => p.id === prefs.profileId)?.name ?? 'Pure Study');

  return (
    <AiPreferencesContext.Provider
      value={{
        prefs,
        activeProfileLabel,
        activeFeatureCount,
        canUseAiExplain,
        canUseAiQuiz,
        canUseAiHints,
        canUseGuidedSessions,
        canUseClassmateProbe,
        selectProfile,
        setCustomProfileName,
        toggleCustomFeature,
      }}
    >
      {children}
    </AiPreferencesContext.Provider>
  );
}

export function useAiPreferences(): AiPreferencesContextValue {
  const ctx = useContext(AiPreferencesContext);
  if (!ctx) {
    throw new Error('useAiPreferences must be used inside AiPreferencesProvider');
  }
  return ctx;
}
