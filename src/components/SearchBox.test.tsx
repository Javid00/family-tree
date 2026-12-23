import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '../types';
import { SearchBox } from './SearchBox';

const person: Person = {
  id: 'alex',
  name: 'Alex Family',
  parentIds: [],
  partnerIds: [],
  createdBy: 'test',
};

describe('SearchBox', () => {
  afterEach(cleanup);

  it('closes and clears results after selecting a person', () => {
    const onPick = vi.fn();
    render(<SearchBox people={[person]} onPick={onPick} />);
    const input = screen.getByRole('searchbox', { name: 'Search people' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: 'Alex Family' }));

    expect(onPick).toHaveBeenCalledWith(person);
    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Alex Family' })).toBeNull();
  });

  it('dismisses results outside the search and reopens them without losing the query', () => {
    render(<><SearchBox people={[person]} onPick={vi.fn()} /><button type="button">Outside</button></>);
    const input = screen.getByRole('searchbox', { name: 'Search people' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Alex' } });
    expect(input.getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('button', { name: 'Alex Family' })).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    fireEvent.focus(input);
    expect(screen.getByRole('button', { name: 'Alex Family' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Alex Family' })).toBeNull();
  });

  it('selects the first result when submitting from the keyboard', () => {
    const onPick = vi.fn();
    render(<SearchBox people={[person]} onPick={onPick} />);
    const input = screen.getByRole('searchbox', { name: 'Search people' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Alex' } });
    fireEvent.submit(input.closest('form')!);
    expect(onPick).toHaveBeenCalledWith(person);
    expect(screen.queryByRole('button', { name: 'Alex Family' })).toBeNull();
  });
});
