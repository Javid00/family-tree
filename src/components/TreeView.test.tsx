import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TreeView } from './TreeView';
import type { Person } from '../types';

const person: Person = {
  id: 'person-1',
  name: 'Alex Family',
  parentIds: [],
  partnerIds: [],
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
        people={[person]}
        selectedId={null}
        onSelect={vi.fn()}
        centerRequest={null}
      />,
    );

    expect(screen.getByLabelText('Interactive family tree')).toBeTruthy();
  });
});
