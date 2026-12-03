import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import MemorizationModeButtons from '../../components/MemorizationModeButtons/MemorizationModeButtons';

describe('MemorizationModeButtons', () => {
  it('renders Classic, Game, and Dictation when all modes are saved', () => {
    const onSelect = vi.fn();
    render(
      <MemorizationModeButtons
        practiceMode="memorization,shuffledGame,dictation"
        onSelect={onSelect}
      />
    );

    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /game/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dictation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /game/i }));
    expect(onSelect).toHaveBeenCalledWith('shuffledGame');

    fireEvent.click(screen.getByRole('button', { name: /dictation/i }));
    expect(onSelect).toHaveBeenCalledWith('dictation');
  });

  it('renders only Classic when practice_mode is missing or classic-only', () => {
    const { rerender } = render(
      <MemorizationModeButtons practiceMode={null} onSelect={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /game/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /dictation/i })).not.toBeInTheDocument();

    rerender(<MemorizationModeButtons practiceMode="memorization" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /game/i })).not.toBeInTheDocument();
  });
});
