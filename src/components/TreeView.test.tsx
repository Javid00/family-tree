import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TreeView } from './TreeView';
import type { Person } from '../types';

const person: Person = {
  id: 'person-1',
  name: 'Alex Family',
  parentIds: [],
  partnerIds: ['person-3'],
  createdBy: 'user-1',
};

const child: Person = {
  id: 'person-2',
  name: 'Jamie Family',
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

describe('TreeView', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders a populated tree within React Flow context', () => {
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
    expect(screen.getByText('Parent → child')).toBeTruthy();
    expect(screen.getByText('Partner')).toBeTruthy();
  });
});
