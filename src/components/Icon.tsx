const P: Record<string, string> = {
  today: 'M4 6h16M4 12h10M4 18h7',
  plan: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  progress: 'M4 19l5-6 4 3 7-9M15 7h5v5',
  history: 'M12 7v5l3 2M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4 9.5M4 5v4.5h4.5',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2.2.3-1.4-1.4L16.7 4.7 13.7 3.5 12 5 10.3 3.5 7.3 4.7l.3 2.2-1.4 1.4L4 8 3 11l2 1-2 1 1 3 2.2-.3 1.4 1.4-.3 2.2 3 1.2L12 19l1.7 1.5 3-1.2-.3-2.2 1.4-1.4 2.2.3 1-3z',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  check: 'M6 12.5l4 4L18 8',
  swap: 'M7 7h12l-3-3M17 17H5l3 3',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  play: 'M8 5l11 7-11 7z',
  library: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  external: 'M14 5h5v5M19 5l-8 8M18 14v5H5V6h5',
  calc: 'M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01'
};

export function Icon({ name, size = 22, label }: { name: keyof typeof P | string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={P[name] ?? ''} />
    </svg>
  );
}
