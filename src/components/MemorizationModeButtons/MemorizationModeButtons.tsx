import React from 'react';
import { Layers, Play, RotateCcw, type LucideIcon } from 'lucide-react';
import type { PracticeMode } from '../../types';
import { PRACTICE_MODE_ORDER, parsePracticeModes, practiceModeLabel } from '../../utils/practiceModes';

export interface MemorizationModeButtonsProps {
  practiceMode?: string | null;
  onSelect: (mode: PracticeMode) => void;
  className?: string;
  /** Optional wrapper click stop so parent card handlers do not steal the mode click. */
  stopPropagation?: boolean;
}

const modeButtonClass: Record<PracticeMode, string> = {
  memorization: 'bg-blue-600 hover:bg-blue-700',
  shuffledGame: 'bg-purple-600 hover:bg-purple-700',
  dictation: 'bg-indigo-600 hover:bg-indigo-700',
};

const modeIcon: Record<PracticeMode, LucideIcon> = {
  memorization: Play,
  shuffledGame: RotateCcw,
  dictation: Layers,
};

const modeUi: Record<PracticeMode, string> = {
  memorization: 'BTN-PREVIEW-CLASSIC',
  shuffledGame: 'BTN-PREVIEW-GAME',
  dictation: 'BTN-PREVIEW-DICTATION',
};

export const modesFromPracticeMode = (practiceMode?: string | null): PracticeMode[] =>
  parsePracticeModes(practiceMode);

export const MemorizationModeButtons: React.FC<MemorizationModeButtonsProps> = ({
  practiceMode,
  onSelect,
  className = '',
  stopPropagation = true,
}) => {
  const modes = PRACTICE_MODE_ORDER.filter(mode => modesFromPracticeMode(practiceMode).includes(mode));

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()} data-ui="FORM-ASSIGNMENT-MODES">
      {modes.map(mode => {
        const Icon = modeIcon[mode];
        return (
          <button
            key={mode}
            type="button"
            data-ui={modeUi[mode]}
            onClick={event => {
              if (stopPropagation) {
                event.stopPropagation();
              }
              onSelect(mode);
            }}
            className={`flex items-center space-x-1 px-3 py-2 text-white text-sm rounded-lg transition-colors ${modeButtonClass[mode]}`}
            title={`Open ${practiceModeLabel(mode)} Mode`}
          >
            <Icon size={14} />
            <span>{practiceModeLabel(mode)}</span>
          </button>
        );
      })}
    </div>
  );
};

export default MemorizationModeButtons;
