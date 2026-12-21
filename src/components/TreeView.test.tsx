import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TreeView } from './TreeView';
import type { Person } from '../types';

const person: Person = {
  id: 'person-1',
  name: 'Alex Family',
  birthDate: '1980-04-03',
  deathDate: '2020-06-07',
  city: 'London',
  country: 'United Kingdom',
  parentIds: [],
  partnerIds: ['person-3'],
  createdBy: 'user-1',
};

const child: Person = {
  id: 'person-2',
  name: 'Jamie Family',
  birthDate: '2005-09-10',
  parentIds: ['person-1'],
  partnerIds: [],
  createdBy: 'user-1',
};

const partner: Person = {
  id: 'person-3',
  name: 'Taylor Family',
  parentIds: [],
  partnerIds: ['person-1'],
  createdBy: 'user-1',
};

const grandchild: Person = {
  id: 'person-4',
  name: 'Morgan Family',
  parentIds: ['person-2'],
  partnerIds: [],
  createdBy: 'user-1',
};

describe('TreeView', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders a populated tree without text labels on connections', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });

    render(
      <TreeView
        people={[person, child, partner]}
        selectedId={null}
        onSelect={vi.fn()}
        centerRequest={null}
      />,
    );

    expect(screen.getByLabelText('Interactive family tree')).toBeTruthy();
    expect(screen.queryByText('Parent → child')).toBeNull();
    expect(screen.queryByText('Partner')).toBeNull();
    expect(screen.getByText('1980–2020')).toBeTruthy();
    expect(screen.getByText('2005–')).toBeTruthy();
    expect(screen.getByText('London, United Kingdom')).toBeTruthy();
  });

  it('lets a person be selected by clicking their node', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const onSelect = vi.fn();

    render(
      <TreeView
        people={[person, child, partner]}
        selectedId={null}
        onSelect={onSelect}
        centerRequest={null}
      />,
    );

    fireEvent.click(screen.getByLabelText('Alex Family'));

    expect(onSelect).toHaveBeenCalledWith('person-1');
  });

  it('shows calculated relationships as dotted, non-persisted connections without line labels', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });

    render(
      <TreeView
        people={[person, child, partner, grandchild]}
        selectedId="person-1"
        onSelect={vi.fn()}
        centerRequest={null}
      />,
    );

    expect(screen.queryByText('Grandchild')).toBeNull();
    expect(screen.getByRole('note').textContent).toContain('derived from recorded links; they are not saved');
  });
});
