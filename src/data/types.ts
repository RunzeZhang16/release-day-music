export type PlatformId = 'netease' | 'qq' | 'apple';

export type CategoryId =
  | 'band'
  | 'mandarin-male'
  | 'mandarin-female'
  | 'cantonese-male'
  | 'cantonese-female'
  | 'western-band'
  | 'western-solo'
  | 'japanese-band'
  | 'japanese-solo';

export type ReleaseType = '专辑' | 'EP' | '单曲';

export type StyleId =
  | 'pop'
  | 'rock'
  | 'hip-hop'
  | 'rnb'
  | 'folk'
  | 'electronic'
  | 'jazz'
  | 'instrumental'
  | 'experimental'
  | 'retro'
  | 'groove'
  | 'world'
  | 'metal';

export type ArtistKind = 'band' | 'solo';
export type Gender = 'male' | 'female' | 'nonbinary';

export type PaletteName =
  | 'ember'
  | 'forest'
  | 'sand'
  | 'ink'
  | 'sky'
  | 'mustard'
  | 'blue'
  | 'lilac'
  | 'cream'
  | 'clay'
  | 'rose'
  | 'lime';

export type MotifName = 'rings' | 'stripes' | 'waves' | 'grid' | 'sun' | 'blocks' | 'type' | 'arch';

export interface Platform {
  id: PlatformId;
  name: string;
  short: string;
  glyph: string;
}

export interface Category {
  id: CategoryId;
  label: string;
}

export interface Style {
  id: StyleId;
  label: string;
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface Artist {
  id: string;
  name: string;
  shortName: string;
  kind: ArtistKind;
  gender?: Gender;
  city?: string;
  tags: string[];
  bio: string;
  mark: string;
  palette: PaletteName;
  motif: MotifName;
}

export interface Release {
  id: string;
  artistId: string;
  title: string;
  type: ReleaseType;
  /** ISO date (YYYY-MM-DD). v0 only stores released works with a dated release. */
  date: string;
  category: CategoryId;
  styles: StyleId[];
  editorNote: string;
  /** Standard-edition tracklist, used for album / EP disclosure modules. */
  tracks?: string[];
  /** Small note shown with the tracklist when the list is partial or omits companion tracks. */
  tracklistNote?: string;
  source: SourceLink;
  links?: Partial<Record<PlatformId, string>>;
}

export interface Issue {
  /** YYYY-MM */
  month: string;
  number: number;
  /** The date the month was checked against. */
  dataDate: string;
  releases: Release[];
}
