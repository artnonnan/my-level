export type Track = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  parent_id: string | null;
  sort_order: number;
  archived: boolean;
};

export type FieldType = "text" | "textarea" | "number" | "url" | "date";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
};

export type ActivityType = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  default_xp: number;
  unit: string | null;
  xp_per_unit: number;
  pr_bonus: number;
  uses_places: boolean;
  first_visit_xp: number;
  revisit_xp: number;
  fields: FieldDef[];
  default_tracks: Record<string, number>;
  repeatable: boolean;
  sort_order: number;
  archived: boolean;
};

export type Entry = {
  id: string;
  type_id: string;
  title: string;
  date: string;
  note: string;
  cover_url: string;
  amount: number | null;
  details: Record<string, string>;
  pr: boolean;
  endorsed: boolean;
  private: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LedgerRow = {
  id: string;
  date: string;
  created_at: string;
  type_id: string;
  private: boolean;
  pr: boolean;
  endorsed: boolean;
  amount: number | null;
  xp: Record<string, number>;
  places: string[];
};

export type PlaceKind = "province" | "country";

export type Place = {
  code: string;
  kind: PlaceKind;
  name_th: string;
  name_en: string;
  region: string;
  sort_order: number;
};

export type Rule =
  | { kind: "count"; types?: string[]; tracks?: string[]; min: number }
  | { kind: "sum"; types: string[]; min: number }
  | { kind: "streak"; types: string[]; period: "day" | "week"; min: number }
  | { kind: "places"; place_kind?: PlaceKind; region?: string; codes?: string[]; exclude?: string[]; min?: number }
  | { kind: "level"; min: number }
  | { kind: "track_level"; track: string; min: number }
  | { kind: "all_tracks_level"; min: number }
  | { kind: "pr"; min: number }
  | { kind: "endorsed"; min: number };

export type Achievement = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  rule: Rule;
  hidden: boolean;
  sort_order: number;
  archived: boolean;
};

export type Curve = {
  id: number;
  base: number;
  growth: "triangular" | "linear";
  effective_from: string;
  note: string;
  created_at: string;
};

export type BucketItem = {
  id: string;
  title: string;
  place_code: string | null;
  note: string;
  created_at: string;
  deleted_at: string | null;
};

export type Settings = {
  id: number;
  display_name: string;
  tagline: string;
  avatar_url: string;
};

export type ChangeLogRow = {
  id: number;
  at: string;
  actor: string;
  table_name: string;
  row_id: string;
  op: "insert" | "update" | "delete";
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export const REGION_LABEL: Record<string, string> = {
  north: "ภาคเหนือ",
  northeast: "ภาคอีสาน",
  central: "ภาคกลาง",
  east: "ภาคตะวันออก",
  west: "ภาคตะวันตก",
  south: "ภาคใต้",
};
