import { useState, useRef, useEffect, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, MoreHorizontal, GripVertical } from 'lucide-react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SpacedRepetitionSet, SpacedRepetitionTopic } from '../../types';
import { SetAssignmentInfo } from '../../context/SpacedRepetitionContext';
import { QuestionSetCard } from './QuestionSetCard';

const setSortableId = (setId: string) => `set:${setId}`;
const topicSortableId = (topicId: string) => `topic:${topicId}`;
export const containerDroppableId = (topicId: string | null) =>
  topicId ? `container:${topicId}` : 'container:uncategorized';

export { setSortableId, topicSortableId };

interface SortableSetCardProps {
  set: SpacedRepetitionSet;
  isAdmin: boolean;
  assignmentInfo?: SetAssignmentInfo;
  masterModeSetId: string | null;
  setMasterModeSetId: (val: string | null) => void;
  onPractice: () => void;
  onAssign?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function SortableSetCard(props: SortableSetCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: setSortableId(props.set.id),
    data: { type: 'set', setId: props.set.id, topicId: props.set.topic_id ?? null },
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <QuestionSetCard
        {...props}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

interface SetGridProps {
  sets: SpacedRepetitionSet[];
  topicId: string | null;
  isAdmin: boolean;
  setAssignmentMap: Record<string, SetAssignmentInfo>;
  masterModeSetId: string | null;
  setMasterModeSetId: (val: string | null) => void;
  onPractice: (setId: string, title: string) => void;
  onAssign: (setId: string, title: string) => void;
  onEdit: (setId: string) => void;
  onDelete: (setId: string) => void;
}

function SetGrid({
  sets,
  topicId,
  isAdmin,
  setAssignmentMap,
  masterModeSetId,
  setMasterModeSetId,
  onPractice,
  onAssign,
  onEdit,
  onDelete,
}: SetGridProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: containerDroppableId(topicId),
    data: { type: 'container', topicId },
  });

  return (
    <div
      ref={setNodeRef}
      className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-h-[4rem] rounded-lg transition-colors ${
        isOver ? 'bg-blue-50/80 ring-2 ring-blue-200 ring-dashed' : ''
      }`}
    >
      <SortableContext items={sets.map((s) => setSortableId(s.id))} strategy={rectSortingStrategy}>
        {sets.map((set) => (
          <SortableSetCard
            key={set.id}
            set={set}
            isAdmin={isAdmin}
            assignmentInfo={setAssignmentMap[set.id]}
            masterModeSetId={masterModeSetId}
            setMasterModeSetId={setMasterModeSetId}
            onPractice={() => onPractice(set.id, set.title)}
            onAssign={isAdmin ? () => onAssign(set.id, set.title) : undefined}
            onEdit={() => onEdit(set.id)}
            onDelete={() => onDelete(set.id)}
          />
        ))}
      </SortableContext>
      {sets.length === 0 && (
        <div className="col-span-full py-6 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-lg">
          Drop question sets here
        </div>
      )}
    </div>
  );
}

interface UncategorizedSectionProps extends Omit<SetGridProps, 'topicId'> {
  sets: SpacedRepetitionSet[];
}

export function UncategorizedSection(props: UncategorizedSectionProps) {
  if (props.sets.length === 0) return null;

  return (
    <div data-ui="SECTION-SR-UNCATEGORIZED" className="mb-8">
      <SetGrid {...props} topicId={null} />
    </div>
  );
}

interface TopicSectionProps extends Omit<SetGridProps, 'topicId' | 'sets'> {
  topic: SpacedRepetitionTopic;
  sets: SpacedRepetitionSet[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onRenameTopic: () => void;
  onDeleteTopic: () => void;
}

export function TopicSection({
  topic,
  sets,
  collapsed,
  onToggleCollapsed,
  onRenameTopic,
  onDeleteTopic,
  ...gridProps
}: TopicSectionProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: topicSortableId(topic.id),
    data: { type: 'topic', topicId: topic.id },
  });

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-ui="SECTION-SR-TOPIC"
      className="mb-6"
    >
      <div
        data-ui="HEADER-SR-TOPIC"
        className="flex items-center gap-2 py-3 px-2 border-b border-gray-200 mb-4 group"
      >
        <button
          type="button"
          className="p-1 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing touch-none"
          aria-label="Drag topic"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-ui="BTN-SR-TOPIC-TOGGLE"
          onClick={onToggleCollapsed}
          className="flex flex-1 items-center gap-2 min-w-0 text-left"
        >
          <ChevronDown
            className={`w-5 h-5 text-gray-500 shrink-0 transition-transform duration-200 ${
              collapsed ? '-rotate-90' : 'rotate-0'
            }`}
          />
          <span className="font-bold text-gray-900 truncate">{topic.title}</span>
          <span className="text-sm text-gray-500 shrink-0">
            {sets.length} set{sets.length !== 1 ? 's' : ''}
          </span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            data-ui="MENU-SR-TOPIC"
            onClick={() => setMenuOpen((v) => !v)}
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
            aria-label="Topic actions"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1">
              <button
                type="button"
                data-ui="BTN-SR-TOPIC-RENAME"
                className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                onClick={() => {
                  setMenuOpen(false);
                  onRenameTopic();
                }}
              >
                Rename
              </button>
              <button
                type="button"
                data-ui="BTN-SR-TOPIC-DELETE"
                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteTopic();
                }}
              >
                Delete topic
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
          collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
        }`}
      >
        <div className="overflow-hidden">
          <SetGrid {...gridProps} sets={sets} topicId={topic.id} />
        </div>
      </div>
    </div>
  );
}

export function TopicListSortable({
  topics,
  children,
}: {
  topics: SpacedRepetitionTopic[];
  children: ReactNode;
}) {
  return (
    <SortableContext
      items={topics.map((t) => topicSortableId(t.id))}
      strategy={verticalListSortingStrategy}
    >
      {children}
    </SortableContext>
  );
}
