# Cursive Create Set

Approved for spec drafting: 2026-12-20 (Hong Kong). First version is a local try-out.

## Goal

Add a Create Set screen to Cursive Practice so a teacher can type one English word, set the tempo, draw the joined writing path, then check that path in Preview or Test. This version stays on the current device. It does not save to the database and does not upload music.

## Decision

Use a new Create Set flow from the Cursive Practice list.

Keep the existing letter `c` MVP card and the old admin recorder unchanged.

Rejected alternatives:

- Rebuild the old admin recorder. That page still depends on image upload, audio upload, and database save.
- Make Create Set the only Cursive Practice entry and remove the letter `c` card.

## Scope

In this version:

- One English word as the target text.
- Adjustable BPM.
- Metronome clicks only. No song library and no new music file.
- Target word shown with a font already installed on the computer or iPad.
- Path drawing with mouse, Apple Pencil, or finger.
- Preview mode and Test mode.
- Local session only.

Out of this version:

- Saving, publishing, or showing the set in the student list.
- Custom font files supplied later.
- Uploaded or built-in songs.
- Database or storage changes.
- Official scoring, ranks, or coins.
- Replacing the letter `c` MVP.

## Entry

Cursive Practice list keeps the current letter `c` card and adds a Create Set entry.

Create Set opens its own screen. Back returns to the Cursive Practice list. Leaving the screen discards the unsaved set.

## Create Set screen

The screen has:

- A text box for the target word.
- A BPM control. Default `66`. Allowed range `40` to `120`.
- Metronome playback using the chosen BPM.
- A four-line grid.
- The typed word drawn on that grid with an installed system font.
- Clear, so the drawn path can be redrawn.
- Preview and Test buttons.

Rules:

- Accept English letters only. Empty text, spaces, numbers, or other symbols cannot start drawing, Preview, or Test.
- Changing the word clears the drawn path.
- Preview and Test stay disabled until a path with more than one point exists.
- BPM changes update both the metronome tempo and later orb speed.

## Drawing

The same pointer path is used on computer and iPad:

- Computer: mouse.
- iPad: Apple Pencil, or finger if no pencil is used.

Only one pointer is accepted at a time. The recorded path is the ordered points of the drawing, including later strokes if the pointer lifts and continues. Preview and Test play those strokes in the order they were drawn.

The system font is only a tracing guide. The playable route is the hand-drawn path, not an automatic letter blueprint.

## Orb motion

In Preview and Test, the guide orb travels along the drawn path at a constant speed.

- A longer path takes longer to finish.
- A shorter path finishes sooner.
- Raising BPM makes the orb faster. Lowering BPM makes the orb slower.
- Within one playback, the orb does not speed up or slow down along the line.

Speed rule for this version: at `66` BPM the orb covers `1` four-line-grid unit per beat. Other BPM values scale that speed in proportion. Path length is measured along the drawn points in the same grid units. A pointer lift does not reset playback; the orb continues through later strokes in drawing order.

## Preview

Preview is watch-only.

1. Play a 4-beat count-in.
2. Start the metronome.
3. Move the orb from the start of the drawn path to the end.
4. Do not require writing and do not score.

When the orb finishes, the user can return to Create Set or run Preview again.

## Test

Test uses the same count-in, metronome, and orb motion as Preview.

While the orb is moving, the user writes along with mouse, pencil, or finger. This version only lets the user see whether they can follow the path and speed. It does not save a score.

When the orb finishes, or the user stops, they can return to Create Set, change the path or BPM, or try again.

## Errors

Show English messages and block the action when:

- The target word is empty or contains characters other than English letters.
- Preview or Test is requested before a usable path exists.

No partial set is restored after leaving the screen or refreshing the page.

## Unchanged

- Letter `c` MVP card and player.
- Old Cursive Practice Setup recorder.
- Supabase schema, storage, and student exercise list contents.
- Live deploy is not part of this design step.

## Acceptance

On both computer and iPad:

1. Open Cursive Practice and enter Create Set.
2. Type a word such as `cat`, set BPM, and see the word on the four-line grid in an installed font.
3. Draw a joined path with mouse on computer, and with pencil or finger on iPad.
4. Preview: after the count-in, the orb follows the drawn path at even speed.
5. Raise BPM and confirm both clicks and orb become faster; lower BPM and confirm both become slower.
6. Draw a longer path and confirm Preview lasts longer than a shorter path at the same BPM.
7. Test: write along while the orb moves.
8. Confirm nothing new is saved to the student list or database.
