import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DateField } from './DateField';

function Form({ onSubmit }: { onSubmit: (date: string) => void }) {
  const [date, setDate] = useState('');
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(date); setDate(''); }}>
      <DateField label="Birth date" value={date} onChange={setDate} />
      <button type="submit">Save</button>
    </form>
  );
}

function type(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(`Birth date ${name}`), { target: { value } });
}

afterEach(cleanup);

describe('DateField', () => {
  it('submits a Persian entry as Gregorian and clears with the form', () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} />);
    type('calendar', 'persian');
    type('day', '۲۲');
    type('month', '11');
    type('year', '۱۳۵۷');
    fireEvent.click(screen.getByText('Save'));
    expect(onSubmit).toHaveBeenCalledWith('1979-02-11');
    expect((screen.getByLabelText('Birth date year') as HTMLInputElement).value).toBe('');
  });

  it('clears a saved or partly typed date in either calendar', () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '1979-02-11' } });
    type('calendar', 'persian');
    fireEvent.click(screen.getByRole('button', { name: 'Clear birth date' }));
    expect((screen.getByLabelText('Birth date year') as HTMLInputElement).value).toBe('');

    type('year', '1402');
    fireEvent.click(screen.getByRole('button', { name: 'Clear birth date' }));
    fireEvent.click(screen.getByText('Save'));
    expect(onSubmit).toHaveBeenCalledWith('');
    expect(screen.queryByRole('button', { name: 'Clear birth date' })).toBeNull();
  });

  it('blocks saving an incomplete or impossible Persian date', () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} />);
    type('calendar', 'persian');
    type('year', '1402');
    fireEvent.click(screen.getByText('Save'));
    type('month', '12');
    type('day', '30');
    fireEvent.click(screen.getByText('Save'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
