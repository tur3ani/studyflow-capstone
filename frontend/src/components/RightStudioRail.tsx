import {
  BookOpen,
  Brain,
  FileSearch,
  GitBranch,
  HelpCircle,
  Layers,
  LifeBuoy,
  ListTree,
  NotebookPen,
} from 'lucide-react';
import type { TechniqueKind } from './TechniquesView';

export type RightToolKind = 'none' | 'outline' | 'notes' | 'pdf' | 'focus';
export type StudioCenterMode = 'reader' | 'notes' | 'techniques';

interface RightStudioRailProps {
  centerMode: StudioCenterMode;
  activeTechnique: TechniqueKind;
  rightTool: RightToolKind;
  hasDocument: boolean;
  isPdfDoc: boolean;
  docNotesCount: number;
  dueFlashcardsCount: number;
  canUseGuidedSessions: boolean;
  hasActiveGuidedSession: boolean;
  parkedThoughtsCount: number;
  onSelectReader: () => void;
  onToggleRightTool: (tool: Exclude<RightToolKind, 'none'>) => void;
  onSelectTechnique: (technique: TechniqueKind) => void;
}

interface RailButtonProps {
  label: string;
  active: boolean;
  disabled?: boolean;
  badge?: number;
  badgeTone?: 'iris' | 'sage' | 'warm';
  dot?: boolean;
  onClick: () => void;
  icon: typeof BookOpen;
}

function RailButton({
  label,
  active,
  disabled,
  badge,
  badgeTone = 'iris',
  dot,
  onClick,
  icon: Icon,
}: RailButtonProps) {
  const badgeColors =
    badgeTone === 'sage'
      ? { bg: 'var(--sage)', fg: '#ffffff' }
      : badgeTone === 'warm'
        ? { bg: 'var(--warm)', fg: '#000000' }
        : { bg: 'var(--accent)', fg: '#ffffff' };

  return (
    <div className="relative group flex justify-center">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        title={label}
        className="relative h-9 w-9 rounded-xl flex items-center justify-center transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        style={
          active
            ? {
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
              }
            : {
                backgroundColor: 'transparent',
                color: 'var(--ink-muted)',
                border: '1px solid transparent',
              }
        }
      >
        <Icon className="h-4 w-4" />

        {typeof badge === 'number' && badge > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full font-mono-tech text-[9px] font-bold flex items-center justify-center leading-none"
            style={{ backgroundColor: badgeColors.bg, color: badgeColors.fg }}
          >
            {badge > 99 ? '99+' : badge}
          </span>
        )}

        {dot && (!badge || badge === 0) && (
          <span
            className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--warm)' }}
          />
        )}
      </button>

      {/* Left-anchored hover tooltip so labels never clip off the right screen edge */}
      <span
        className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-full mr-2.5 top-1/2 -translate-y-1/2 z-50 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shadow-xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        {label}
      </span>
    </div>
  );
}

export function RightStudioRail({
  centerMode,
  activeTechnique,
  rightTool,
  hasDocument,
  isPdfDoc,
  docNotesCount,
  dueFlashcardsCount,
  canUseGuidedSessions,
  hasActiveGuidedSession,
  parkedThoughtsCount,
  onSelectReader,
  onToggleRightTool,
  onSelectTechnique,
}: RightStudioRailProps) {
  return (
    <aside
      aria-label="Study tools and techniques"
      className="w-12 shrink-0 border-l flex flex-col items-center py-2.5 gap-1.5 select-none z-20"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Anchor: Study Reader */}
      <RailButton
        label="Study Reader"
        icon={BookOpen}
        active={centerMode === 'reader' && rightTool === 'none'}
        onClick={onSelectReader}
      />

      <div className="w-6 h-px my-1" style={{ backgroundColor: 'var(--border-subtle)' }} />

      {/* Group 1: Reading Tools (Right Drawer beside lecture) */}
      <div className="text-[8px] font-mono-tech uppercase tracking-wider mb-0.5" style={{ color: 'var(--ink-muted)' }}>
        Tools
      </div>

      <RailButton
        label="Lecture Outline"
        icon={ListTree}
        active={centerMode === 'reader' && rightTool === 'outline'}
        disabled={!hasDocument}
        onClick={() => onToggleRightTool('outline')}
      />

      <RailButton
        label={centerMode === 'notes' ? 'Full Notes (click for split)' : 'Notes Drawer'}
        icon={NotebookPen}
        active={centerMode === 'notes' || (centerMode === 'reader' && rightTool === 'notes')}
        badge={docNotesCount}
        badgeTone="iris"
        onClick={() => onToggleRightTool('notes')}
      />

      <RailButton
        label={isPdfDoc ? 'Original PDF' : 'Original Source'}
        icon={FileSearch}
        active={centerMode === 'reader' && rightTool === 'pdf'}
        disabled={!hasDocument}
        onClick={() => onToggleRightTool('pdf')}
      />

      {canUseGuidedSessions && (
        <RailButton
          label={hasActiveGuidedSession ? 'Focus Session & Stuck Helper' : 'Start Focus Session'}
          icon={LifeBuoy}
          active={centerMode === 'reader' && rightTool === 'focus'}
          disabled={!hasDocument}
          badge={parkedThoughtsCount > 0 ? parkedThoughtsCount : undefined}
          badgeTone="warm"
          dot={hasActiveGuidedSession}
          onClick={() => onToggleRightTool('focus')}
        />
      )}

      <div className="w-6 h-px my-1.5" style={{ backgroundColor: 'var(--border-subtle)' }} />

      {/* Group 2: Practice Techniques */}
      <div className="text-[8px] font-mono-tech uppercase tracking-wider mb-0.5" style={{ color: 'var(--ink-muted)' }}>
        Practice
      </div>

      <RailButton
        label="Active Recall (3-Step)"
        icon={Brain}
        active={centerMode === 'techniques' && activeTechnique === 'recall'}
        onClick={() => onSelectTechnique('recall')}
      />

      <RailButton
        label="Flashcards & Spaced Review"
        icon={Layers}
        active={centerMode === 'techniques' && activeTechnique === 'flashcards'}
        badge={dueFlashcardsCount}
        badgeTone="sage"
        onClick={() => onSelectTechnique('flashcards')}
      />

      <RailButton
        label="Source-Anchored Quizzes"
        icon={HelpCircle}
        active={centerMode === 'techniques' && activeTechnique === 'quizzes'}
        onClick={() => onSelectTechnique('quizzes')}
      />

      <RailButton
        label="Lecture Concept Map"
        icon={GitBranch}
        active={centerMode === 'techniques' && activeTechnique === 'mindmap'}
        onClick={() => onSelectTechnique('mindmap')}
      />
    </aside>
  );
}
