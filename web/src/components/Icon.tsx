import React from 'react'

const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4',
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  system: 'M3 4h18v12H3zM8 20h8M12 16v4',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  link: 'M10 13.5l4-4M8.5 15l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0M15.5 9l1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0',
  key: 'M15.5 3a5.5 5.5 0 1 1-2.2 10.5L6.8 20H3v-3.8l6.5-6.5A5.5 5.5 0 0 1 15.5 3ZM16 8h.01',
  eye: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  'eye-off': 'M3 3l18 18M10 6.2c.7-.1 1.3-.2 2-.2 6.4 0 10 6 10 6a16 16 0 0 1-2.6 3M6.1 8.1A16 16 0 0 0 2 12s3.6 6 10 6c1.5 0 2.9-.3 4.1-.9',
  unlock: 'M8 10V7a4 4 0 0 1 7.7-1.5M5 10h14v10H5zM12 14v2',
  logout: 'M11 4H5v16h6M10 12h11m-4-4 4 4-4 4',
  copy: 'M9 9h11v11H9zM15 5H5v10',
  check: 'M5 12l4 4L19 6',
  brush: 'M9 13 18 4a2.1 2.1 0 0 1 3 3l-9 9zM9 13a4 4 0 0 0-4 3c-.5 1.8-1.2 3-2.5 4 4.5.8 8.5-.7 9.5-4M12 10l3 3',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l13 8-13 8z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 8h.01',
  warning: 'M12 3L2 20h20zM12 10v4M12 17h.01',
  file: 'M14 3H6v18h12V7zM14 3v4h4',
  book: 'M12 6c-2-2-5-2-9-2v15c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v15',
  'stat-exchange': 'M4 6h16M4 12h16M4 18h10',
  'data-catalog': 'M5 6a7 3 0 1 0 14 0a7 3 0 1 0-14 0M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  'data-hub': 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  'mission-data': 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  'area-data': 'M3.5 6a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0-5.0 0M15.5 6a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0-5.0 0M9.5 18a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0-5.0 0M8 7.5l3 8M16 7.5l-3 8M8.5 6h7',
  'collection-systems': 'M5.5 4h13a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-13a1.5 1.5 0 0 1-1.5-1.5v-3a1.5 1.5 0 0 1 1.5-1.5zM5.5 14h13a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-13a1.5 1.5 0 0 1-1.5-1.5v-3a1.5 1.5 0 0 1 1.5-1.5zM8 7h.01M8 17h.01',
  'research-governance': 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4',
  'general-admin': 'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V5h6v2M3 13h18',
  category: 'M4 6h16M4 12h16M4 18h10',
}
export type IconName = keyof typeof PATHS

export const Icon = ({ name, size = 22 }: { name: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name as IconName] ?? PATHS.category} />
  </svg>
)

export const Logo = ({ size = 36 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
    <rect width="36" height="36" rx="10" fill="#1387c1" />
    <path d="M9 11L18 18L27 11M18 18V28" stroke="#fff" strokeWidth="1.5" fill="none" />
    <g fill="#fff"><circle cx="18" cy="18" r="4" /><circle cx="9" cy="11" r="2.5" /><circle cx="27" cy="11" r="2.5" /><circle cx="18" cy="28" r="2.5" /></g>
  </svg>
)
export const AdminIcon = () => <span className="km-icon"><Logo size={28} /></span>
export const AdminLogo = () => (
  <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 22, fontWeight: 600 }}>
    <Logo size={44} /> หลังบ้าน KM
  </div>
)
