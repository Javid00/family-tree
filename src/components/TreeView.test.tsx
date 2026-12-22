import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TreeView } from './TreeView';
import { FamilyTreeIllustration } from './FamilyTreeIllustration';
import { PERSON_NODE_WIDTH } from '../lib/familyLayout';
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

const unrelated: Person = {
  id: 'unrelated',
  name: 'Unrelated Family',
  parentIds: [],
  partnerIds: [],
  createdBy: 'user-1',
};

describe('TreeView', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('draws curved branches only for recorded immediate relationships', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });

    render(
      <>
        <FamilyTreeIllustration className="test-welcome-art" />
        <TreeView
          people={[person, { ...child, parentIds: ['person-1', 'person-1', 'missing'] }, partner, unrelated]}
          selectedId={null}
          onSelect={vi.fn()}
          centerRequest={null}
        />
      </>,
    );

    expect(screen.getByLabelText('Interactive family tree')).toBeTruthy();
    expect(document.querySelector('.interactive-tree-art')).toBeTruthy();
    expect(document.querySelectorAll('.interactive-tree-art .family-tree-canopy')).toHaveLength(3);
    const welcomePaths = [...document.querySelectorAll('.test-welcome-art .family-tree-branch, .test-welcome-art .family-tree-root')];
    const treePaths = [...document.querySelectorAll('.interactive-tree-art .family-tree-branch, .interactive-tree-art .family-tree-root')];
    expect(treePaths.map((path) => path.getAttribute('d'))).toEqual(welcomePaths.map((path) => path.getAttribute('d')));
    expect(document.querySelectorAll('.interactive-tree-art .family-avatar')).toHaveLength(0);
    expect(document.querySelectorAll('.interactive-tree-art .interactive-tree-branch')).toHaveLength(2);
    const artwork = document.querySelector<HTMLElement>('.react-flow__node-treeArtwork')!;
    const [, artX, artY] = artwork.style.transform.match(/translate\(([-.\d]+)px,\s*([-.\d]+)px\)/) ?? [];
    const branches = document.querySelectorAll('.interactive-tree-branch');
    const pairs = [...branches].map((branch) => [
      branch.getAttribute('data-source'),
      branch.getAttribute('data-target'),
    ]);
    expect(pairs).toEqual(expect.arrayContaining([
      ['person-1', 'person-2'],
      ['person-1', 'person-3'],
    ]));
    expect(document.querySelectorAll('.interactive-tree-branch--parent')).toHaveLength(1);
    expect(document.querySelectorAll('.interactive-tree-branch--partner')).toHaveLength(1);
    branches.forEach((branch) => {
      const path = branch.getAttribute('d') ?? '';
      const [, startX, startY, endX, endY] = path.match(/^M\s+([-.\d]+)\s+([-.\d]+)\s+C .*,\s*([-.\d]+)\s+([-.\d]+)$/) ?? [];
      const source = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${branch.getAttribute('data-source')}"]`)!;
      const target = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${branch.getAttribute('data-target')}"]`)!;
      const [, sourceX, sourceY] = source.style.transform.match(/translate\(([-.\d]+)px,\s*([-.\d]+)px\)/) ?? [];
      const [, targetX, targetY] = target.style.transform.match(/translate\(([-.\d]+)px,\s*([-.\d]+)px\)/) ?? [];
      expect(Number(startX)).toBeCloseTo(Number(sourceX) + PERSON_NODE_WIDTH / 2 - Number(artX));
      expect(Number(startY)).toBeCloseTo(Number(sourceY) + 34 - Number(artY));
      expect(Number(endX)).toBeCloseTo(Number(targetX) + PERSON_NODE_WIDTH / 2 - Number(artX));
      expect(Number(endY)).toBeCloseTo(Number(targetY) + 34 - Number(artY));
    });
    expect(document.querySelectorAll('.react-flow__edge')).toHaveLength(0);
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

    fireEvent.click(screen.getByLabelText("Open Alex Family's profile"));

    expect(onSelect).toHaveBeenCalledWith('person-1');
    fireEvent.click(document.querySelector('.interactive-tree-art')!);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('groups shared children without inventing a partnership or additional parents', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const firstParent = { ...person, partnerIds: [] };
    const secondParent = { ...partner, partnerIds: [] };
    const firstChild = { ...child, parentIds: [firstParent.id, secondParent.id] };
    const secondChild = { ...grandchild, parentIds: [firstParent.id, secondParent.id] };
    const singleParentChild = { ...unrelated, parentIds: [firstParent.id] };

    render(
      <TreeView
        people={[firstParent, secondParent, firstChild, secondChild, singleParentChild]}
        selectedId="person-1"
        onSelect={vi.fn()}
        centerRequest={null}
      />,
    );

    const branches = [...document.querySelectorAll('.interactive-tree-branch--parent')].map((branch) => ({
      source: branch.getAttribute('data-source') ?? '',
      target: branch.getAttribute('data-target') ?? '',
    }));
    const parentBranches = branches.filter(({ source, target }) =>
      [firstParent.id, secondParent.id].includes(source) && target.startsWith('parent-junction-upper:'));
    expect(parentBranches).toHaveLength(2);
    expect(new Set(parentBranches.map(({ target }) => target)).size).toBe(1);
    const childBranches = branches.filter(({ source }) => source.startsWith('parent-junction-lower:'));
    expect(childBranches.map(({ target }) => target).sort()).toEqual([firstChild.id, secondChild.id].sort());
    expect(branches).toContainEqual({ source: firstParent.id, target: singleParentChild.id });
    expect(branches).not.toContainEqual({ source: secondParent.id, target: singleParentChild.id });
    expect(document.querySelectorAll('.interactive-tree-branch--partner')).toHaveLength(0);
  });

  it('shows only immediate relationship branches after selecting a person', () => {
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

    expect(screen.getByLabelText('Morgan Family')).toBeTruthy();
    expect(document.querySelectorAll('.interactive-tree-art .interactive-tree-branch')).toHaveLength(3);
    expect(document.querySelector('[data-source="person-1"][data-target="person-4"]')).toBeNull();
    expect(document.querySelectorAll('.react-flow__edge')).toHaveLength(0);
    expect(screen.getByLabelText('Alex Family').classList.contains('selected')).toBe(true);
    expect(screen.getByLabelText('Jamie Family').classList.contains('immediate')).toBe(true);
    expect(screen.getByLabelText('Taylor Family').classList.contains('immediate')).toBe(true);
    expect(screen.getByLabelText('Morgan Family').classList.contains('immediate')).toBe(false);
    expect(document.querySelector('[data-source="person-2"][data-target="person-4"]')?.classList.contains('is-muted')).toBe(true);
    expect(document.querySelector('[data-source="person-1"][data-target="person-2"]')?.classList.contains('is-highlighted')).toBe(true);
  });

  it('collapses and expands descendants without selecting the toggle or hiding disconnected people', async () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const onSelect = vi.fn();
    render(<TreeView people={[person, child, partner, grandchild, unrelated]} selectedId="person-1" onSelect={onSelect} centerRequest={null} />);

    fireEvent.click(screen.getByLabelText('Collapse descendants of Alex Family'));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Expand descendants of Alex Family').getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(screen.queryByLabelText('Jamie Family')).toBeNull());
    expect(screen.queryByLabelText('Morgan Family')).toBeNull();
    expect(screen.getByLabelText('Unrelated Family')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Expand descendants of Alex Family'));
    await waitFor(() => expect(screen.getByLabelText('Jamie Family')).toBeTruthy());
    expect(screen.getByLabelText('Morgan Family')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Collapse descendants of Alex Family'));
    await waitFor(() => expect(screen.queryByLabelText('Jamie Family')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Children' }));
    await waitFor(() => expect(screen.getByLabelText('Jamie Family')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Collapse descendants of Alex Family'));
    await waitFor(() => expect(screen.queryByLabelText('Jamie Family')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    await waitFor(() => expect(screen.getByLabelText('Morgan Family')).toBeTruthy());
  });

  it('reveals a searched descendant and keeps node positions stable when selection changes', async () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const props = { people: [person, child, partner, grandchild, unrelated], onSelect: vi.fn(), centerRequest: null };
    const { rerender } = render(<TreeView {...props} selectedId="person-1" />);
    const before = document.querySelector<HTMLElement>('.react-flow__node[data-id="person-1"]')!.style.transform;
    fireEvent.click(screen.getByLabelText('Collapse descendants of Alex Family'));
    await waitFor(() => expect(screen.queryByLabelText('Morgan Family')).toBeNull());

    rerender(<TreeView {...props} selectedId="person-4" />);
    await waitFor(() => expect(screen.getByLabelText('Morgan Family')).toBeTruthy());
    expect(screen.getByLabelText('Jamie Family')).toBeTruthy();
    expect(document.querySelectorAll('.react-flow__node[data-id="person-4"]')).toHaveLength(1);
    expect(document.querySelector<HTMLElement>('.react-flow__node[data-id="person-1"]')!.style.transform).toBe(before);
  });

  it('updates branches when recorded relationships change', () => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    const props = { selectedId: null, onSelect: vi.fn(), centerRequest: null };
    const { rerender } = render(<TreeView {...props} people={[person, child]} />);
    expect(document.querySelector('[data-source="person-1"][data-target="person-2"]')).toBeTruthy();

    rerender(<TreeView {...props} people={[person, { ...child, parentIds: [] }]} />);
    expect(document.querySelector('[data-source="person-1"][data-target="person-2"]')).toBeNull();
    expect(screen.getByLabelText('Jamie Family')).toBeTruthy();
  });
});
