import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { AssignWizard } from '@/components/AssignmentManagement/AssignWizard';

vi.mock('@/lib/assignments/createAssignments', () => ({
  createAssignmentsUnified: vi.fn(),
}));

vi.mock('@/lib/assignments/fetchAssignmentCatalog', () => ({
  searchExerciseCatalog: vi.fn(async () => []),
}));

vi.mock('@/lib/learningSystem/assignmentService', () => ({
  fetchStudentsForAssignment: vi.fn(async () => [
    { id: 's1', display_name: 'Ada', username: 'ada', class: '4A', classes: ['4A'] },
  ]),
}));

import { createAssignmentsUnified } from '@/lib/assignments/createAssignments';

describe('AssignWizard', () => {
  beforeEach(() => {
    vi.mocked(createAssignmentsUnified).mockReset();
  });

  it('shows Coming soon options for quiz flashcards mindmap as disabled', async () => {
    render(
      <AssignWizard open onClose={() => undefined} onAssigned={() => undefined} />,
    );
    const field = document.querySelector('[data-ui="FIELD-EXERCISE-TYPE"]') as HTMLSelectElement;
    expect(field).toBeTruthy();
    const labels = Array.from(field.options).map((o) => o.textContent || '');
    expect(labels.some((t) => /Quiz \(Coming soon\)/i.test(t))).toBe(true);
    expect(labels.some((t) => /Flashcards \(Coming soon\)/i.test(t))).toBe(true);
    expect(labels.some((t) => /Mindmap \(Coming soon\)/i.test(t))).toBe(true);
    const quiz = Array.from(field.options).find((o) => /Quiz/i.test(o.textContent || ''));
    expect(quiz?.disabled).toBe(true);
  });

  it('does not call RPC when required fields are missing', async () => {
    render(
      <AssignWizard open onClose={() => undefined} onAssigned={() => undefined} />,
    );
    const submit = document.querySelector('[data-ui="BTN-ASSIGN-SUBMIT"]') as HTMLButtonElement;
    expect(submit).toBeTruthy();
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(createAssignmentsUnified).not.toHaveBeenCalled();
  });

  it('renders modal root when open', () => {
    render(
      <AssignWizard open onClose={() => undefined} onAssigned={() => undefined} />,
    );
    expect(document.querySelector('[data-ui="MODAL-ASSIGN-WORK"]')).toBeTruthy();
  });
});
