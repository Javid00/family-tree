import { memo } from 'react';
import type { NodeProps } from 'reactflow';
import { FamilyTreeScenery } from './FamilyTreeIllustration';

export type ArtworkTip = { id: string; x: number; y: number };
export type ArtworkBranch = {
  kind: 'parent' | 'partner';
  source: ArtworkTip;
  target: ArtworkTip;
  highlighted: boolean;
  fading: boolean;
};

type ArtworkData = {
  width: number;
  height: number;
  branches: ArtworkBranch[];
  hasSelection: boolean;
};

function TreeArtwork({ data }: NodeProps<ArtworkData>) {
  const { width, height, branches, hasSelection } = data;
  return (
    <svg className="interactive-tree-art" width={width} height={height} aria-hidden="true">
      <svg className="interactive-tree-scenery" x="0" y="0" width={width} height={height} viewBox="90 0 300 330" preserveAspectRatio="none">
        <FamilyTreeScenery />
      </svg>
      {branches.map(({ kind, source, target, highlighted, fading }) => {
        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const bend = dx === 0 ? 14 : 0;
        const path = kind === 'partner'
          ? `M ${source.x} ${source.y} C ${source.x + dx * 0.2} ${source.y - 36}, ${target.x - dx * 0.2} ${target.y - 36}, ${target.x} ${target.y}`
          : `M ${source.x} ${source.y} C ${source.x + bend} ${source.y + dy * 0.5}, ${target.x - bend} ${target.y - dy * 0.5}, ${target.x} ${target.y}`;
        return (
          <path
            key={JSON.stringify([kind, source.id, target.id])}
            className={`interactive-tree-branch interactive-tree-branch--${kind}${hasSelection && !highlighted ? ' is-muted' : ''}${highlighted ? ' is-highlighted' : ''}${fading ? ' is-fading' : ''}`}
            data-source={source.id}
            data-target={target.id}
            d={path}
          />
        );
      })}
    </svg>
  );
}

export default memo(TreeArtwork);
