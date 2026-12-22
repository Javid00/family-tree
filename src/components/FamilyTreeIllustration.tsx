type FamilyTreeIllustrationProps = {
  className?: string;
};

export function FamilyTreeScenery() {
  return (
    <>
      <circle className="family-tree-canopy family-tree-canopy--one" cx="178" cy="111" r="77" />
      <circle className="family-tree-canopy family-tree-canopy--two" cx="300" cy="101" r="91" />
      <circle className="family-tree-canopy family-tree-canopy--three" cx="238" cy="79" r="71" />
      <path className="family-tree-branch" d="M240 308c-23-47 13-84-5-126-15-35 2-65 5-91" />
      <path className="family-tree-branch" d="M235 219c-42-25-72-60-91-101" />
      <path className="family-tree-branch" d="M245 204c39-27 68-58 91-98" />
      <path className="family-tree-branch" d="M235 269c-43-10-73-28-97-55" />
      <path className="family-tree-branch" d="M245 267c43-12 75-31 99-55" />
      <path className="family-tree-root" d="M240 286c-27 15-46 17-70 15m70-15c27 15 46 17 70 15m-70-15v25" />
      <g className="family-tree-leaves" aria-hidden="true">
        <ellipse cx="176" cy="43" rx="8" ry="15" transform="rotate(-35 176 43)" />
        <ellipse cx="215" cy="28" rx="8" ry="15" transform="rotate(-8 215 28)" />
        <ellipse cx="266" cy="31" rx="8" ry="15" transform="rotate(22 266 31)" />
        <ellipse cx="319" cy="54" rx="8" ry="15" transform="rotate(45 319 54)" />
        <ellipse cx="124" cy="86" rx="8" ry="15" transform="rotate(-48 124 86)" />
        <ellipse cx="355" cy="111" rx="8" ry="15" transform="rotate(48 355 111)" />
      </g>
    </>
  );
}

export function FamilyTreeIllustration({ className = '' }: FamilyTreeIllustrationProps) {
  return (
    <svg
      className={`family-tree-art ${className}`.trim()}
      viewBox="0 0 480 330"
      role="img"
      aria-label="Illustration of relatives connected across generations"
    >
      <FamilyTreeScenery />
      <g className="family-avatar family-avatar--sage" transform="translate(143 96)">
        <circle className="family-avatar__halo" r="29" />
        <circle className="family-avatar__head" cy="-7" r="7" />
        <path className="family-avatar__body" d="M-15 17c1-10 7-15 15-15s14 5 15 15" />
      </g>
      <g className="family-avatar family-avatar--gold" transform="translate(337 96)">
        <circle className="family-avatar__halo" r="29" />
        <circle className="family-avatar__head" cy="-7" r="7" />
        <path className="family-avatar__body" d="M-15 17c1-10 7-15 15-15s14 5 15 15" />
      </g>
      <g className="family-avatar family-avatar--rose" transform="translate(240 165)">
        <circle className="family-avatar__halo" r="30" />
        <circle className="family-avatar__head" cy="-7" r="7" />
        <path className="family-avatar__body" d="M-15 17c1-10 7-15 15-15s14 5 15 15" />
      </g>
      <g className="family-avatar family-avatar--blue" transform="translate(140 226)">
        <circle className="family-avatar__halo" r="27" />
        <circle className="family-avatar__head" cy="-6" r="6" />
        <path className="family-avatar__body" d="M-13 15c1-9 6-13 13-13s12 4 13 13" />
      </g>
      <g className="family-avatar family-avatar--sage" transform="translate(340 226)">
        <circle className="family-avatar__halo" r="27" />
        <circle className="family-avatar__head" cy="-6" r="6" />
        <path className="family-avatar__body" d="M-13 15c1-9 6-13 13-13s12 4 13 13" />
      </g>
      <g className="family-avatar family-avatar--gold" transform="translate(240 278)">
        <circle className="family-avatar__halo" r="25" />
        <circle className="family-avatar__head" cy="-6" r="6" />
        <path className="family-avatar__body" d="M-12 14c1-8 5-12 12-12s11 4 12 12" />
      </g>
    </svg>
  );
}
