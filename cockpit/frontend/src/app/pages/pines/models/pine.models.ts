export interface PineInputMeta {
  key: string;
  var: string;
  group: string;
  title: string;
  type: 'bool' | 'int' | 'float' | 'string' | 'color' | 'session' | 'source';
  value: unknown;
  default: unknown;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  options?: unknown[] | null;
  tooltip?: string | null;
}

export interface PineFileInfo {
  filename: string;
  path: string;
  kind: 'indicator' | 'strategy' | 'library';
  name: string;
  input_count: number;
  group_count: number;
  variants: Record<string, boolean>;
  subfolder: string;
}

export interface PineDetail {
  filename: string;
  path: string;
  kind: 'indicator' | 'strategy' | 'library';
  name: string;
  source: string;
  inputs: PineInputMeta[];
  variants: Record<string, boolean>;
}

export interface PineInputUpdateRequest {
  inputs: Record<string, unknown>;
}
