import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  HelpCircle,
  Info,
  Layers,
  NotebookPen,
  Play,
  Settings,
  Target,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type {
  CalendarEntryDto,
  ContinueStudyingDto,
  DashboardResponse,
  InsightPointDto,
  OpenQuestionDto,
  ProjectSummaryDto,
  TurningPointSummaryDto,
} from '../types/models';
import { ConstellationBrain } from './ConstellationBrain';

interface DashboardHomeProps {
  dashboard: DashboardResponse | null;
  firstProject?: ProjectSummaryDto | null;
  onOpenFirstCourse?: () => void;
  onTriggerQuickImport?: () => void;
  onUpdateDailyGoal: (goalPoints: number) => Promise<void>;
  onOpenSettings: () => void;
  onJumpToInsight: (insight: InsightPointDto) => Promise<void>;
  onContinueStudying: (item: ContinueStudyingDto) => Promise<void>;
  onOpenDueReview: (projectId: string) => Promise<void>;
  onJumpToCalendarEntry: (entry: CalendarEntryDto) => Promise<void>;
  onUpdateCalendarStatus: (entryId: string, status: 'completed' | 'dismissed') => Promise<void>;
  onJumpToOpenQuestion: (q: OpenQuestionDto) => Promise<void>;
  onJumpToTurningPoint: (tp: TurningPointSummaryDto) => Promise<void>;
}

const HEATMAP_COLORS_LIGHT = ['#eceae4', '#bde7dd', '#5cc5af', '#249c83', '#15846e'];
const HEATMAP_COLORS_DARK = ['#121218', '#153932', '#176656', '#4a47b8', '#8052ff'];

export function DashboardHome({
  dashboard,
  firstProject,
  onOpenFirstCourse,
  onTriggerQuickImport,
  onUpdateDailyGoal,
  onOpenSettings,
  onJumpToInsight,
  onContinueStudying,
  onOpenDueReview,
  onJumpToCalendarEntry,
  onUpdateCalendarStatus,
  onJumpToOpenQuestion,
  onJumpToTurningPoint,
}: DashboardHomeProps) {
  const { theme } = useTheme();
  const [dashTab, setDashTab] = useState<'overview' | 'how_i_learn'>('overview');
  const [showDetailedWeakPoints, setShowDetailedWeakPoints] = useState(false);
  const [showHeatmapInfo, setShowHeatmapInfo] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState<number>(dashboard?.dailyGoalPoints ?? 6);
  const [savingGoal, setSavingGoal] = useState(false);

  const initials = (dashboard?.displayName ?? 'ST')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  const weeks = useMemo(() => {
    if (!dashboard?.heatmap) return [];
    const grouped: typeof dashboard.heatmap[] = [];
    for (let i = 0; i < dashboard.heatmap.length; i += 7) {
      grouped.push(dashboard.heatmap.slice(i, i + 7));
    }
    return grouped;
  }, [dashboard?.heatmap]);

  const weakPointsByCourse = useMemo(() => {
    const map = new Map<string, InsightPointDto[]>();
    for (const item of dashboard?.detailedWeakPoints ?? []) {
      const list = map.get(item.courseName) ?? [];
      list.push(item);
      map.set(item.courseName, list);
    }
    return Array.from(map.entries());
  }, [dashboard?.detailedWeakPoints]);

  const palette = theme === 'dark' ? HEATMAP_COLORS_DARK : HEATMAP_COLORS_LIGHT;

  const dailyGoal = dashboard?.dailyGoalPoints ?? 6;
  const todayPoints = dashboard?.todayPoints ?? 0;
  const todayPct = Math.min(100, Math.round((todayPoints / Math.max(1, dailyGoal)) * 100));
  const hasStudyHistory =
    (dashboard?.totalLectures ?? 0) > 0 ||
    (dashboard?.totalNotes ?? 0) > 0 ||
    (dashboard?.totalRecallSessions ?? 0) > 0;

  return (
    <div className="flex-1 overflow-y-auto px-6 sm:px-10 lg:px-12 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* 1. Compact Constellation Hero Strip — keeps primary study actions comfortably above the fold */}
        <section
          className="rounded-3xl border px-6 py-5 sm:px-7 sm:py-6 relative overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="grid lg:grid-cols-[1.5fr_0.65fr] items-center gap-5 relative z-10">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <div
                    className="h-10 w-10 rounded-full flex items-center justify-center text-xs font-semibold border shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent)',
                    }}
                  >
                    {initials || 'S'}
                  </div>
                  <div>
                    <h1 className="font-editorial text-2xl sm:text-3xl">
                      {dashboard?.displayName ?? 'Student Studio'}
                    </h1>
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {dashboard?.email} · {dashboard?.preferredLanguage?.toUpperCase() ?? 'EN'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] transition cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <Settings className="h-3 w-3" />
                  Preferences
                </button>
              </div>

              {!hasStudyHistory ? (
                <div className="space-y-3 pt-1">
                  <p className="text-airy text-sm max-w-lg" style={{ color: 'var(--ink-secondary)' }}>
                    Ready to start? Import a lecture (PDF, TXT, or Markdown) into your course to
                    read calmly, highlight key concepts, and build active recall at your own pace.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {onTriggerQuickImport && (
                      <button
                        type="button"
                        onClick={onTriggerQuickImport}
                        className="btn-iris inline-flex items-center gap-1.5 px-5 py-2 text-xs uppercase cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Import First Lecture</span>
                      </button>
                    )}
                    {firstProject && onOpenFirstCourse && (
                      <button
                        type="button"
                        onClick={onOpenFirstCourse}
                        className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <span>
                          Open {firstProject.courseCode ? `${firstProject.courseCode} · ` : ''}
                          {firstProject.name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border"
                      style={{
                        backgroundColor: 'var(--warm-soft)',
                        borderColor: 'var(--warm-border)',
                        color: 'var(--warm)',
                      }}
                    >
                      <Flame className="h-3.5 w-3.5" />
                      {dashboard?.currentStreakDays ?? 0} day streak
                    </span>

                    {(dashboard?.independenceScorePercent ?? 0) > 0 && (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border"
                        style={{
                          backgroundColor: 'var(--sage-soft)',
                          borderColor: 'var(--sage-border)',
                          color: 'var(--sage)',
                        }}
                      >
                        <Target className="h-3.5 w-3.5" />
                        {dashboard?.independenceScorePercent ?? 0}% Independence
                      </span>
                    )}

                    <span className="font-mono-tech text-[11px] ml-auto" style={{ color: todayPct >= 100 ? 'var(--sage)' : 'var(--warm)' }}>
                      Today: {todayPoints} / {dailyGoal} pts ({todayPct}%)
                    </span>
                  </div>

                  <div
                    className="h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--bg-hover)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(todayPoints > 0 ? 6 : 0, todayPct)}%`,
                        backgroundColor: todayPct >= 100 ? 'var(--sage)' : 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Compact Living Constellation Accent */}
            <div className="hidden lg:block h-[116px] w-full">
              <ConstellationBrain
                variant="dashboard"
                energy={Math.max(35, dashboard?.independenceScorePercent ?? 50)}
              />
            </div>
          </div>
        </section>

        {/* 1b. Continue Studying + Due Review & Return Plans Strip */}
        {(dashboard?.continueStudying ||
          (dashboard?.dueFlashcardsCount ?? 0) > 0 ||
          (dashboard?.upcomingPlans?.length ?? 0) > 0) && (
          <section className="grid lg:grid-cols-2 gap-5">
            {dashboard?.continueStudying && (
              <div
                className="rounded-3xl border p-5 sm:p-6 flex flex-col justify-between gap-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="space-y-1.5">
                  <div className="eyebrow-spark">Continue Studying</div>
                  <h2 className="font-editorial text-2xl truncate" dir="auto">
                    {dashboard.continueStudying.documentTitle}
                  </h2>
                  <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {dashboard.continueStudying.courseName} · Page {dashboard.continueStudying.pageNumber}
                    {dashboard.continueStudying.sessionMode === 'guided' && ' · Active guided session'}
                  </div>
                  {dashboard.continueStudying.readingQuestion && (
                    <div
                      className="mt-2 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--warm-border)',
                        color: 'var(--ink-secondary)',
                      }}
                      dir="auto"
                    >
                      <span className="font-semibold" style={{ color: 'var(--warm)' }}>
                        Still open:{' '}
                      </span>
                      {dashboard.continueStudying.readingQuestion}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => void onContinueStudying(dashboard.continueStudying!)}
                    className="btn-iris inline-flex items-center gap-1.5 px-5 py-2 text-xs uppercase cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                </div>
              </div>
            )}

            <div
              className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
                dashboard?.continueStudying ? '' : 'lg:col-span-2'
              }`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4" style={{ color: 'var(--sage)' }} />
                  <h2 className="font-editorial text-2xl">Review & Return Plans</h2>
                </div>
                {(dashboard?.dueFlashcardsCount ?? 0) > 0 && dashboard?.mostOverdueProjectId && (
                  <button
                    type="button"
                    onClick={() => void onOpenDueReview(dashboard.mostOverdueProjectId!)}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--sage-soft)',
                      borderColor: 'var(--sage-border)',
                      color: 'var(--sage)',
                    }}
                  >
                    <span>Review {dashboard.dueFlashcardsCount} due card{dashboard.dueFlashcardsCount === 1 ? '' : 's'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {(dashboard?.upcomingPlans?.length ?? 0) === 0 ? (
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  No scheduled return plans yet. Wrap up a guided session to pick when to revisit a lecture.
                </p>
              ) : (
                <div className="space-y-2">
                  {dashboard!.upcomingPlans.slice(0, 3).map((plan) => (
                    <div
                      key={plan.id}
                      className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void onJumpToCalendarEntry(plan)}
                        className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-85"
                      >
                        <div className="text-xs font-medium truncate" dir="auto">
                          {plan.title}
                        </div>
                        <div className="text-[11px] flex items-center gap-1.5 mt-0.5 flex-wrap" style={{ color: 'var(--ink-muted)' }}>
                          <Calendar className="h-3 w-3 shrink-0" />
                          <span className="font-mono-tech">{plan.scheduledDate}</span>
                          {plan.cueText && <span dir="auto">· {plan.cueText}</span>}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Mark return plan done"
                          onClick={() => void onUpdateCalendarStatus(plan.id, 'completed')}
                          className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--sage)' }}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Dismiss"
                          onClick={() => void onUpdateCalendarStatus(plan.id, 'dismissed')}
                          className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-muted)' }}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Dashboard Insights View Switcher: Overview | How I Learn */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div
            className="inline-flex rounded-full border p-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setDashTab('overview')}
              className="px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition"
              style={
                dashTab === 'overview'
                  ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                  : { color: 'var(--ink-secondary)' }
              }
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setDashTab('how_i_learn')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition"
              style={
                dashTab === 'how_i_learn'
                  ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                  : { color: 'var(--ink-secondary)' }
              }
            >
              <Compass className="h-3 w-3" />
              <span>How I Learn</span>
              {((dashboard?.howILearn?.openQuestions?.length ?? 0) +
                (dashboard?.howILearn?.turningPointsCount ?? 0)) > 0 && (
                <span className="font-mono-tech text-[10px] opacity-80">
                  ({(dashboard?.howILearn?.openQuestions?.length ?? 0) +
                    (dashboard?.howILearn?.turningPointsCount ?? 0)})
                </span>
              )}
            </button>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Activity & calibration patterns guide review — they are not formal grades
          </span>
        </div>

        {dashTab === 'overview' && (
          <>

        {/* 2. Weightless Metric Row (Scale for hierarchy, zero drop shadows) */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Lectures', value: dashboard?.totalLectures ?? 0, icon: BookOpen, color: 'var(--accent)' },
            { label: 'Notes & Highlights', value: dashboard?.totalNotes ?? 0, icon: NotebookPen, color: 'var(--warm)' },
            { label: 'Active Recalls', value: dashboard?.totalRecallSessions ?? 0, icon: Brain, color: 'var(--sage)' },
            { label: 'Quiz Attempts', value: dashboard?.totalQuizAttempts ?? 0, icon: Award, color: 'var(--accent)' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-3xl border px-5 py-4 flex items-center justify-between"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <div className="text-[11px] uppercase tracking-[0.06em] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                    {stat.label}
                  </div>
                  <div className="font-editorial text-3xl mt-1">{stat.value}</div>
                </div>
                <Icon className="h-4 w-4 opacity-80" style={{ color: stat.color }} />
              </div>
            );
          })}
        </section>

        {/* 3. Goal-Scaled Study Consistency Heatmap */}
        <section
          className="rounded-3xl border p-6 sm:p-7 space-y-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-2xl">Study Consistency Heatmap</h2>
                <button
                  type="button"
                  onClick={() => setShowHeatmapInfo((v) => !v)}
                  title="How heatmap points work"
                  className="p-1 rounded-full cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-airy text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
                12 weeks scaled to your daily target ({dailyGoal} pts/day) ·{' '}
                <span style={{ color: 'var(--ink-primary)' }}>{dashboard?.goalMetDays ?? 0}</span> goal days reached
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {editingGoal ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={goalDraft}
                    onChange={(e) =>
                      setGoalDraft(Math.max(2, Math.min(50, Number(e.target.value) || 6)))
                    }
                    className="w-16 rounded-full border px-3 py-1 text-xs font-mono-tech text-center focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    pts/day
                  </span>
                  <button
                    type="button"
                    disabled={savingGoal}
                    onClick={async () => {
                      setSavingGoal(true);
                      try {
                        await onUpdateDailyGoal(goalDraft);
                        setEditingGoal(false);
                      } finally {
                        setSavingGoal(false);
                      }
                    }}
                    className="btn-iris px-3.5 py-1 text-[11px] uppercase cursor-pointer"
                  >
                    {savingGoal ? '...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGoal(false)}
                    className="text-[11px] px-1.5 cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(dailyGoal);
                    setEditingGoal(true);
                  }}
                  className="rounded-full border px-3.5 py-1 text-[11px] font-medium transition cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Set Daily Goal
                </button>
              )}

              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                <span>0%</span>
                {palette.map((hex, idx) => (
                  <span key={idx} className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: hex }} />
                ))}
                <span>100%</span>
              </div>
            </div>
          </div>

          {showHeatmapInfo && (
            <div
              className="rounded-2xl border p-4 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--ink-secondary)',
              }}
            >
              <strong style={{ color: 'var(--warm)' }}>Heatmap Formula:</strong> Active Recall
              entry <strong>+3 pts</strong> · Note / Highlight / Glossary Term <strong>+2 pts</strong> ·
              Lecture import <strong>+2 pts</strong> · Quiz attempt <strong>+1 pt</strong>. Each
              square scales from 0% to 100% of your {dailyGoal} pt daily goal.
            </div>
          )}

          <div className="overflow-x-auto pb-1">
            <div className="inline-flex gap-1.5">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  {week.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count} / ${dailyGoal} pts${day.goalMet ? ' (Goal Met!)' : ''}`}
                      className="h-4 w-4 sm:h-4.5 sm:w-4.5 rounded-[4px] transition-transform hover:scale-110"
                      style={{ backgroundColor: palette[Math.min(4, Math.max(0, day.level))] }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Two-Column Insights: General Weak Points (+ Show More) & Strong Points */}
        <section className="grid lg:grid-cols-2 gap-6 items-start">
          {/* General Weak Points */}
          <div
            className="rounded-3xl border p-6 sm:p-7 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4" style={{ color: 'var(--warm)' }} />
                <h2 className="font-editorial text-2xl">General Weak Points</h2>
              </div>
              <span className="eyebrow-spark">Summary</span>
            </div>

            {!dashboard || dashboard.generalWeakPoints.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-6 text-center text-xs"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
              >
                No general weak points detected yet. High-level study patterns will appear here as
                you recall and quiz yourself.
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard.generalWeakPoints.map((item, idx) => (
                  <div
                    key={`${item.category}-${idx}`}
                    className="rounded-2xl border p-4 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono-tech text-[10px] uppercase tracking-[0.08em] font-semibold"
                        style={{
                          color: item.severity === 'high' ? 'var(--danger)' : 'var(--warm)',
                        }}
                      >
                        {item.category}
                      </span>
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--ink-muted)' }}
                      >
                        {item.affectedCount} item{item.affectedCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="text-sm font-normal">{item.headline}</div>
                    <p className="text-airy text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      {item.observation}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {dashboard && dashboard.detailedWeakPoints.length > 0 && (
              <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setShowDetailedWeakPoints((v) => !v)}
                  className="w-full flex items-center justify-between rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--warm)',
                  }}
                >
                  <span>
                    {showDetailedWeakPoints
                      ? 'Hide Detailed Course Breakdown'
                      : `Show More · Detailed Course Weak Points (${dashboard.detailedWeakPoints.length})`}
                  </span>
                  {showDetailedWeakPoints ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Strong Points */}
          <div
            className="rounded-3xl border p-6 sm:p-7 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <TrendingUp className="h-4 w-4" style={{ color: 'var(--sage)' }} />
                <h2 className="font-editorial text-2xl">Strong Points</h2>
              </div>
              <span
                className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                style={{ color: 'var(--sage)' }}
              >
                Mastered
              </span>
            </div>

            {!dashboard || dashboard.strongPoints.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-6 text-center text-xs"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
              >
                Complete an Active Recall check or score well on a quiz to see your strongest topics
                here.
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard.strongPoints.map((pt, idx) => (
                  <button
                    key={`${pt.documentId}-${idx}`}
                    type="button"
                    onClick={() => void onJumpToInsight(pt)}
                    className="w-full text-left rounded-2xl border p-4 transition cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-normal truncate" dir="auto">
                        {pt.title}
                      </span>
                      <span
                        className="font-mono-tech text-xs font-semibold shrink-0"
                        style={{ color: 'var(--sage)' }}
                      >
                        {pt.scorePercent}%
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {pt.courseName} · {pt.reason}
                    </div>
                    <div
                      className="mt-3 h-1 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--bg-hover)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pt.scorePercent}%`, backgroundColor: 'var(--sage)' }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 5. Detailed Course Weak Points Panel (Revealed on "Show More") */}
        {showDetailedWeakPoints && weakPointsByCourse.length > 0 && (
          <section
            className="rounded-3xl border p-6 sm:p-7 space-y-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--warm-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="eyebrow-spark mb-1">Course Breakdown</div>
                <h3 className="font-editorial text-2xl">
                  Detailed Weak Points & Review Queue
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailedWeakPoints(false)}
                className="text-xs cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                Collapse
              </button>
            </div>

            <div className="space-y-5">
              {weakPointsByCourse.map(([courseName, items]) => (
                <div key={courseName} className="space-y-2.5">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-[0.08em]"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {courseName} ({items.length})
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    {items.map((pt, idx) => (
                      <div
                        key={`${pt.documentId}-${pt.chunkId}-${idx}`}
                        className="rounded-2xl border p-4 flex items-center justify-between gap-3"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate" dir="auto">
                            {pt.title}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                            {pt.reason}
                          </div>
                          {pt.pageNumber && (
                            <div className="font-mono-tech text-[10px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                              Source · Page {pt.pageNumber} · Score {pt.scorePercent}%
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void onJumpToInsight(pt)}
                          className="btn-iris shrink-0 inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] uppercase cursor-pointer"
                        >
                          Review
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
          </>
        )}

        {/* HOW I LEARN TAB */}
        {dashTab === 'how_i_learn' && (
          <div className="space-y-6">
            {/* Row 1: Confidence Calibration (Sure vs. Right) + AI Help Levels Used */}
            <section className="grid lg:grid-cols-2 gap-6">
              <div
                className="rounded-3xl border p-6 sm:p-7 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="eyebrow-spark">Confidence Calibration</div>
                  <h2 className="font-editorial text-2xl mt-1">Sure vs. Right</h2>
                  <p className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
                    Tracks your 1-tap confidence ratings during flashcard review to surface confident mistakes early.
                  </p>
                </div>

                {(() => {
                  const cal = dashboard?.howILearn?.calibration ?? {
                    sureAndRight: 0,
                    sureAndMissed: 0,
                    uncertainAndRight: 0,
                    uncertainAndMissed: 0,
                  };
                  const cells = [
                    { label: 'Sure & Right', value: cal.sureAndRight, sub: 'Solid recall', color: 'var(--sage)' },
                    { label: 'Sure & Missed', value: cal.sureAndMissed, sub: 'Confident mistakes — top priority', color: 'var(--danger)' },
                    { label: 'Uncertain & Right', value: cal.uncertainAndRight, sub: 'Stronger than you felt', color: 'var(--accent)' },
                    { label: 'Uncertain & Missed', value: cal.uncertainAndMissed, sub: 'Known gaps to revisit', color: 'var(--warm)' },
                  ];
                  return (
                    <div className="grid grid-cols-2 gap-3">
                      {cells.map((c) => (
                        <div
                          key={c.label}
                          className="rounded-2xl border p-4 space-y-1"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="text-[11px] font-semibold" style={{ color: c.color }}>
                            {c.label}
                          </div>
                          <div className="font-editorial text-3xl">{c.value}</div>
                          <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {c.sub}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div
                className="rounded-3xl border p-6 sm:p-7 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="eyebrow-spark">Assistance Depth</div>
                  <h2 className="font-editorial text-2xl mt-1">How Much Help You Used</h2>
                  <p className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
                    Highest AI help step reached per study session. You stay in control — the app never locks features.
                  </p>
                </div>

                {(() => {
                  const hl = dashboard?.howILearn?.helpLevels ?? { none: 0, nudge: 0, clue: 0, full: 0 };
                  const total = Math.max(1, hl.none + hl.nudge + hl.clue + hl.full);
                  const rows = [
                    { label: 'Independent (No AI)', count: hl.none, color: 'var(--sage)' },
                    { label: 'Nudge only', count: hl.nudge, color: 'var(--accent)' },
                    { label: 'Clue', count: hl.clue, color: 'var(--warm)' },
                    { label: 'Full Explanation', count: hl.full, color: 'var(--ink-secondary)' },
                  ];
                  return (
                    <div className="space-y-3 pt-1">
                      {rows.map((r) => {
                        const pct = Math.round((r.count / total) * 100);
                        return (
                          <div key={r.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span style={{ color: 'var(--ink-secondary)' }}>{r.label}</span>
                              <span className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                                {r.count} ({hl.none + hl.nudge + hl.clue + hl.full > 0 ? `${pct}%` : '0%'})
                              </span>
                            </div>
                            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-hover)' }}>
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${r.count > 0 ? Math.max(6, pct) : 0}%`, backgroundColor: r.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* Row 2: Recent Turning Points + Open Reading Questions */}
            <section className="grid lg:grid-cols-2 gap-6 items-start">
              <div
                className="rounded-3xl border p-6 sm:p-7 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-2xl">Turning Points</h2>
                  <span className="font-mono-tech text-xs" style={{ color: 'var(--warm)' }}>
                    {dashboard?.howILearn?.turningPointsCount ?? 0} saved
                  </span>
                </div>

                {(dashboard?.howILearn?.recentTurningPoints?.length ?? 0) === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    When you revise an initial guess after a nudge or source check and click{' '}
                    <strong>Save Turning Point</strong>, both versions appear here so mistakes turn into durable memory.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dashboard!.howILearn.recentTurningPoints.map((tp, idx) => (
                      <button
                        key={`${tp.sessionId}-${idx}`}
                        type="button"
                        onClick={() => void onJumpToTurningPoint(tp)}
                        className="w-full text-left rounded-2xl border p-4 space-y-2 cursor-pointer hover:opacity-90"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          <span className="truncate">{tp.courseName} · {tp.documentTitle}</span>
                          {tp.pageNumber && <span className="font-mono-tech shrink-0">p.{tp.pageNumber}</span>}
                        </div>
                        <div className="text-xs line-through opacity-70" dir="auto" style={{ color: 'var(--danger)' }}>
                          {tp.beforeText}
                        </div>
                        <div className="text-xs font-medium" dir="auto" style={{ color: 'var(--sage)' }}>
                          → {tp.afterText}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="rounded-3xl border p-6 sm:p-7 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4" style={{ color: 'var(--warm)' }} />
                    <h2 className="font-editorial text-2xl">Open Reading Questions</h2>
                  </div>
                </div>

                {(dashboard?.howILearn?.openQuestions?.length ?? 0) === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    Unanswered questions pinned during Guided Sessions carry over here so you can resolve them next time.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dashboard!.howILearn.openQuestions.map((oq) => (
                      <button
                        key={oq.sessionId}
                        type="button"
                        onClick={() => void onJumpToOpenQuestion(oq)}
                        className="w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-3 cursor-pointer hover:opacity-90"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium" dir="auto">
                            "{oq.question}"
                          </div>
                          <div className="text-[11px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                            {oq.courseName} · {oq.documentTitle} · p.{oq.pageNumber}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
