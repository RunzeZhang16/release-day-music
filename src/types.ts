export type Tab = 'feed' | 'artists' | 'archive';

export type DetailTarget =
  | { type: 'release'; id: string }
  | { type: 'artist'; id: string }
  | null;
