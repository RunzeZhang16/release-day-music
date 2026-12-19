import type { JSX } from 'react';

export type IconName =
  | 'feed'
  | 'archive'
  | 'bands'
  | 'x'
  | 'arrowUpRight'
  | 'search'
  | 'source';

interface IconProps {
  name: IconName;
  size?: number;
}

const paths: Record<IconName, JSX.Element> = {
  feed: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M8 8.5h8M8 12h5M8 15.5h7" />
    </>
  ),
  archive: (
    <>
      <rect x="4" y="5" width="16" height="4" rx="1" />
      <path d="M5.5 9v10h13V9M9 13h6M9 16.5h4" />
    </>
  ),
  bands: (
    <>
      <circle cx="9" cy="8" r="2.6" />
      <circle cx="16.5" cy="9" r="2" />
      <path d="M3.8 19c.4-3 2.4-5 5.2-5s4.8 2 5.2 5M14 14.2c2.9-.3 5.2 1.2 6 4.3" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  arrowUpRight: <path d="M7 17 17 7M8 7h9v9" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m16 16 4.2 4.2" />
    </>
  ),
  source: (
    <>
      <path d="M6 4.5h9l3 3v12H6z" />
      <path d="M15 4.5v3h3M9 12h6M9 15.5h4" />
    </>
  ),
};

export function Icon({ name, size = 20 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
