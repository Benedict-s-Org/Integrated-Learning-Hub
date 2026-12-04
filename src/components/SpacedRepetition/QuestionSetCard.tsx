import type { CSSProperties, HTMLAttributes } from 'react';
import { Users, Star, Pencil, Trash2 } from 'lucide-react';
import { SpacedRepetitionSet } from '../../types';
import { SetAssignmentInfo } from '../../context/SpacedRepetitionContext';

export interface QuestionSetCardProps {
  set: SpacedRepetitionSet;
  isAdmin: boolean;
  assignmentInfo?: SetAssignmentInfo;
  masterModeSetId: string | null;
  setMasterModeSetId: (val: string | null) => void;
  onPractice: () => void;
  onAssign?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  dragHandleProps?: HTMLAttributes<HTMLElement>;
  isDragging?: boolean;
  style?: CSSProperties;
}

export function QuestionSetCard({
  set,
  isAdmin,
  assignmentInfo,
  masterModeSetId,
  setMasterModeSetId,
  onPractice,
  onAssign,
  onEdit,
  onDelete,
  dragHandleProps,
  isDragging,
  style,
}: QuestionSetCardProps) {
  return (
    <div
      data-ui="CARD-SR-SET"
      style={style}
      className={`bg-white rounded-lg shadow hover:shadow-lg transition-shadow p-6 flex flex-col ${
        isDragging ? 'opacity-90 shadow-xl ring-2 ring-blue-200' : ''
      }`}
      {...dragHandleProps}
    >
      <div className="flex-1">
        <h3 className="font-bold text-gray-900 mb-2 line-clamp-2">{set.title}</h3>
        {set.description && (
          <p className="text-sm text-gray-600 mb-3 line-clamp-2">{set.description}</p>
        )}

        <div className="flex items-center justify-between text-sm text-gray-500 mb-2">
          <span>{set.total_questions} questions</span>
          <span className="px-2 py-1 bg-gray-100 rounded text-xs font-medium">
            {set.difficulty}
          </span>
        </div>

        {isAdmin && assignmentInfo && assignmentInfo.students.length > 0 && (
          <div className="mb-2 p-2 bg-indigo-50 rounded-lg border border-indigo-100">
            <div className="flex items-center gap-1.5 mb-1">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-xs font-semibold text-indigo-700">
                Assigned to {assignmentInfo.students.length} student
                {assignmentInfo.students.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {assignmentInfo.students.map((s) => (
                <span
                  key={s.id}
                  className="text-[10px] px-1.5 py-0.5 bg-white border border-indigo-200 rounded-full text-indigo-700 font-medium truncate max-w-[120px]"
                  title={s.display_name}
                >
                  {s.display_name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="mb-4 p-2 bg-blue-50/50 rounded-lg border border-blue-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Star
              size={14}
              className={
                masterModeSetId === set.id
                  ? 'text-blue-600 fill-blue-600'
                  : 'text-gray-400'
              }
            />
            <span className="text-[10px] font-bold text-gray-700 uppercase tracking-tight">
              Master Mode
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMasterModeSetId(masterModeSetId === set.id ? null : set.id);
            }}
            className={`relative inline-flex h-4 w-8 items-center rounded-full transition-all focus:outline-none ${
              masterModeSetId === set.id ? 'bg-blue-600' : 'bg-gray-200'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                masterModeSetId === set.id ? 'translate-x-4' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      )}

      <div className="flex gap-2 mt-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPractice();
          }}
          className="flex-1 px-3 py-2 bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 transition-colors text-sm"
        >
          Practice
        </button>
        {isAdmin && onAssign && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAssign();
            }}
            className="p-2 text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
            title="Assign to Students"
          >
            <Users className="w-5 h-5" />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
          title="Edit Set"
        >
          <Pencil className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
          title="Delete Set"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
