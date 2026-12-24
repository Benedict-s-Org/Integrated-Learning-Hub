# Reading Practice Mode Lock

Approved for spec drafting: 2026-12-24 (Hong Kong).

## Goal

Make Reading Practice playable and finishable again. Each practice has exactly one mode: Unscramble, Proofreading, or Advanced. Preview, student play, and assignment completion all follow that mode. Students only see reading work that a teacher assigned.

## Decision

Store the mode on the practice itself. Do not guess it from the first question.

Keep Unscramble, Proofreading, and Advanced fully separate. A student or admin preview cannot switch from one mode to another. The creator also locks the mode after it is chosen.

Students only see teacher-assigned reading. Auto-recommended reading is removed from the student Reading Practice list and from Assignments.

Rejected alternatives:

- Patch question loading only, and keep guessing mode from the first question.
- Keep auto-recommend mixed into the student list.
- Let Unscramble and Advanced switch inside the same practice.

## Scope

In this version:

- Add `practice_mode` on `reading_practices`.
- Backfill existing practices.
- Save and edit write `practice_mode`.
- Notion sync keeps the stored mode and only imports matching questions.
- Admin list shows the mode.
- Preview and student play load only that mode, with no mode switcher.
- Advanced stays in full-sentence typing.
- Empty practices show a clear message and a way back.
- Student Reading Practice and Assignments show only teacher-assigned reading.
- Finishing a teacher assignment marks it complete and returns to the page the student came from.

Out of this version:

- Creator layout redesign.
- Hint and the unused filter button.
- A score summary page after finishing.
- Turning auto-recommend into a separate self-practice track.
- Reward coin changes. New practices still save `reward_coins` as `0`.
- Navigation permission checks for the Reading Practice entry.

## Terminology

Display labels must be consistent across Creator, Admin list, Preview, Student cards, and Assignments:

- `unscramble` → **Unscramble**
- `proofreading` → **Proofreading**
- `advanced` → **Advanced**

The stored value stays `advanced`. Older UI copy that says Advance is renamed to Advanced.

## Data

Add `practice_mode` to `public.reading_practices`.

Allowed values:

- `unscramble`
- `proofreading`
- `advanced`

Default for a new row with no questions: `unscramble`.

Question types map to practice modes as follows:

- `rearrange` or `aplus-coordinates` → `unscramble`
- `proofreading` → `proofreading`
- `full-typing` → `advanced`

Saving a practice writes both:

- practice `practice_mode` from the locked creator mode
- each question `interaction_type` for that same mode:
  - Unscramble → `aplus-coordinates`
  - Proofreading → `proofreading`
  - Advanced → `full-typing`

Old Unscramble questions may still be `rearrange`. Play and preview treat `rearrange` and `aplus-coordinates` as Unscramble questions.

## Backfill

A migration fills `practice_mode` for existing practices:

- If every question maps to the same mode, use that mode.
- If questions mix modes, use the first question by `order_index`, then `created_at`.
- If the practice has no questions, use `unscramble`.

After backfill, preview and play load only questions that belong to the stored mode. Leftover questions of another type stay in the database and stay hidden.

- **Edit save behavior:** Saving an edit must not delete hidden leftover questions of other modes; keep them untouched in the database for safety.
- **Admin visibility:** Show a subtle note on the admin card if a practice has hidden questions of other modes, for example `2 hidden question(s) from other modes`.

## Creator

On the PDF / Notion step, the teacher still chooses Unscramble, Proofreading, or Advanced.

After that choice, the workspace mode buttons are locked. The teacher cannot change Unscramble / Proofreading / Advanced while building or editing that practice.

To make another mode, the teacher creates a new practice.

Edit opens with the stored `practice_mode`. If an old row has no stored mode yet, edit falls back to the backfill rule, then locks that mode. Edit loads only questions that belong to that mode.

The Notion question list in the workspace only shows questions for the locked mode.

## Admin list, preview, and sync

Each admin practice card shows Unscramble, Proofreading, or Advanced from `practice_mode`. The question count on that card counts only questions that belong to the stored mode.

Practice preview reads `practice_mode` and opens that mode only:

- `unscramble` → drag-and-drop sentence building
- `proofreading` → find and correct the error
- `advanced` → type the whole sentence

Preview does not default to Unscramble.

Finishing the last question in admin preview must not call `mark_assignment_complete` or write any completion record; it simply returns to the Admin list.

Sync from Notion keeps the practice's stored `practice_mode`. It only imports questions that match that mode.

- If an old practice has no stored `practice_mode` yet: run the backfill rule first before importing, or fall back to `unscramble` if the practice has no existing questions, lock that mode, and then only import matching questions from Notion.

## Student list and Assignments

Current callers of `get_student_assignments_unified`:

- Student Reading Practice
- Assignments
- AssignedMemorizations, which already keeps only memorization rows
- diagnostics / source inspector checks

AssignedMemorizations and diagnostics do not depend on auto-recommended reading rows. This version therefore stops `get_student_assignments_unified` from returning `auto_recommend` reading rows. No extra filter parameter is added.

Reading Practice and Assignments therefore only show teacher-assigned reading.

Student cards show Unscramble, Proofreading, or Advanced from `practice_mode`. Advanced is not labelled Proofread.

The assignment payload includes `practice_mode`, so the student page does not infer mode from the first question.

## Play

Student play and admin preview use the same loader.

Load rules:

- `unscramble`: questions whose `interaction_type` is `rearrange` or `aplus-coordinates`
- `proofreading`: questions whose `interaction_type` is `proofreading`
- `advanced`: questions whose `interaction_type` is `full-typing`

The Unscramble / Advanced Mode switcher is removed.

If no matching questions load, the screen says the practice has no questions yet and offers Back.

Starting from Reading Practice keeps the assignment id. Starting from Assignments also keeps the assignment id.

- **Guardrail:** If a student, not admin preview, lands on the play screen without a valid `assignment_id`, for example via an old bookmark or a missing assignment, do not allow starting the quiz. Display a clear message and a button back to Reading Practice / Assignments.

## Completion

Because the list only contains teacher assignments, finishing the last question in student play calls `mark_assignment_complete` with the real assignment id.

After success:

- the assignment is marked complete
- the Reading Practice card can show Done
- Assignments shows the completed state

Return path:

- opened from Reading Practice → back to the student Reading Practice list
- opened from Assignments → back to Assignments
- opened from Admin preview → back to Admin list, with no completion call

## Testing

- Create one Unscramble, one Proofreading, and one Advanced practice. Each saves the matching `practice_mode`.
- Admin preview for all three modes shows questions, does not offer a mode switch, and does not trigger `mark_assignment_complete` on finish.
- A student with a teacher assignment can start and finish each mode.
- Advanced play is typing only.
- A practice with no matching questions shows the empty message.
- Student landing on play without `assignment_id` sees the guardrail message and a way back.
- Auto-recommended reading no longer appears in Reading Practice or Assignments.
- Finishing a teacher assignment marks Done and updates Assignments.
- Editing an existing practice keeps the locked mode and preserves hidden leftover questions, if any.
- Old practices receive a backfilled `practice_mode`.
- Notion sync on an empty old practice without `practice_mode` respects the fallback/locked mode and only imports matching questions.
- Display labels use Unscramble, Proofreading, and Advanced on Creator, Admin list, Preview, Student cards, and Assignments.
