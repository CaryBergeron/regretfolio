type P = { size?: number };
const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const Logo = ({ size = 22 }: P) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" rx="22" fill="var(--accent)" />
    <path d="M28 16h44v62l-5.5 6-5.5-6-5.5 6-5.5-6-5.5 6-5.5-6-5.5 6-5.5-6z" fill="var(--on-accent)" />
    <path d="M37 28h20M37 36h13" stroke="var(--accent)" strokeOpacity=".3" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M37 66l9.5-9.5 6.5 5.5 11-12.5M56 49.5h8v8" stroke="var(--accent)" strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const Sun = ({ size = 20 }: P) => (<svg {...base(size)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>);
export const Moon = ({ size = 20 }: P) => (<svg {...base(size)}><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" /></svg>);
export const User = ({ size = 20 }: P) => (<svg {...base(size)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>);
export const Home = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg>);
export const List = ({ size = 22 }: P) => (<svg {...base(size)}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>);
export const Plus = ({ size = 18 }: P) => (<svg {...base(size)} strokeWidth={2.6}><path d="M12 5v14M5 12h14" /></svg>);
export const Close = ({ size = 20 }: P) => (<svg {...base(size)} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const Back = ({ size = 20 }: P) => (<svg {...base(size)} strokeWidth={2.2}><path d="M15 6l-6 6 6 6" /></svg>);
export const Chevron = ({ size = 14, open = false }: P & { open?: boolean }) => (<svg {...base(size)} strokeWidth={2.4} style={{ transform: open ? 'rotate(180deg)' : undefined }}><path d="M6 9l6 6 6-6" /></svg>);
export const Flame = ({ size = 14 }: P) => (<svg {...base(size)} strokeWidth={2.4}><path d="M12 2c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z" /></svg>);
export const Pencil = ({ size = 18 }: P) => (<svg {...base(size)}><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>);
export const Trash = ({ size = 18 }: P) => (<svg {...base(size)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>);
