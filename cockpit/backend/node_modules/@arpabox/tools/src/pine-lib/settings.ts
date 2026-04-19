/** Settings — extracts input and style metadata from a Pine Script AST.
 *
 * Generates a JSON companion (_settings.json) with:
 * { indicator, inputs, styles }
 */

import type {
  Node, Program, IndicatorDecl, StringLit, NumberLit, BoolLit,
  NaLit, ArrayLit, Identifier, DotAccess, VarDecl, FuncCall, MethodCall,
} from './ast.js';

// ─── Public API ─────────────────────────────────────────────────────────────

export interface SettingsResult {
  indicator: string;
  inputs: InputEntry[];
  styles: StyleEntry[];
}

export interface InputEntry {
  key: string;
  var: string;
  group: string;
  title: string;
  type: string;
  value: unknown;
  default: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: unknown[];
  tooltip?: string;
}

export interface StyleEntry {
  key: string;
  name: string;
  type: 'color' | 'string';
  value: string;
  default: string;
}

export function extractSettings(prog: Program): SettingsResult {
  const indicatorName = extractIndicatorName(prog);
  const constants = collectConstants(prog);
  const inputs = extractInputs(prog, constants);
  const styles = extractStyles(prog);
  return { indicator: indicatorName, inputs, styles };
}

// ─── Internals ──────────────────────────────────────────────────────────────

function extractIndicatorName(prog: Program): string {
  for (const stmt of prog.statements) {
    if (stmt.kind !== 'IndicatorDecl') continue;
    const decl = stmt as IndicatorDecl;
    if (decl.args?.length && decl.args[0].kind === 'StringLit') return (decl.args[0] as StringLit).value;
    if (decl.kwargs?.['title']?.kind === 'StringLit') return (decl.kwargs['title'] as StringLit).value;
    if (decl.kwargs?.['shorttitle']?.kind === 'StringLit') return (decl.kwargs['shorttitle'] as StringLit).value;
  }
  return 'Indicator';
}

function collectConstants(prog: Program): Map<string, string> {
  const consts = new Map<string, string>();
  for (const stmt of prog.statements) {
    if (stmt.kind !== 'VarDecl') continue;
    const d = stmt as VarDecl;
    if (d.isVar) continue;
    if (d.value?.kind === 'StringLit' && !consts.has(d.name)) {
      consts.set(d.name, (d.value as StringLit).value);
    }
  }
  return consts;
}

function resolveString(node: Node | null | undefined, constants: Map<string, string>): string {
  if (!node) return '';
  if (node.kind === 'StringLit') return (node as StringLit).value;
  if (node.kind === 'Identifier' && constants.has((node as Identifier).name))
    return constants.get((node as Identifier).name)!;
  if (node.kind === 'DotAccess') {
    const da = node as DotAccess;
    if (da.obj.kind === 'Identifier') {
      if (da.member.startsWith('style_')) return da.member.slice(6);
      return `${(da.obj as Identifier).name}.${da.member}`;
    }
  }
  return '';
}

function resolveValue(node: Node | null | undefined): unknown {
  if (!node) return null;
  if (node.kind === 'NumberLit') {
    const n = node as NumberLit;
    return n.isInt ? Math.trunc(n.value) : n.value;
  }
  if (node.kind === 'StringLit') return (node as StringLit).value;
  if (node.kind === 'BoolLit') return (node as BoolLit).value;
  if (node.kind === 'NaLit') return null;
  if (node.kind === 'ArrayLit') return (node as ArrayLit).elements.map(e => resolveValue(e));
  return null;
}

function isInputCall(node: Node): [string, boolean] {
  if (node.kind === 'MethodCall') {
    const mc = node as MethodCall;
    if (mc.obj.kind === 'Identifier' && (mc.obj as Identifier).name === 'input')
      return [mc.method, true];
  }
  if (node.kind === 'FuncCall') {
    const fc = node as FuncCall;
    if (fc.func.kind === 'DotAccess') {
      const da = fc.func as DotAccess;
      if (da.obj.kind === 'Identifier' && (da.obj as Identifier).name === 'input')
        return [da.member, true];
    }
  }
  return ['', false];
}

function extractInputs(prog: Program, constants: Map<string, string>): InputEntry[] {
  const inputs: InputEntry[] = [];

  for (const stmt of prog.statements) {
    if (stmt.kind !== 'VarDecl') continue;
    const d = stmt as VarDecl;
    if (!d.value) continue;

    const [inputType, isInput] = isInputCall(d.value);
    if (!isInput) continue;

    const call = d.value as FuncCall | MethodCall;
    const defNode = call.args?.[0] ?? null;
    const defaultVal = inputType === 'color' && defNode ? resolveColor(defNode) : resolveValue(defNode);

    let title = '';
    if (call.args && call.args.length > 1) title = resolveString(call.args[1], constants);
    if (!title && call.kwargs?.['title']) title = resolveString(call.kwargs['title'], constants);

    const group = resolveString(call.kwargs?.['group'], constants);
    const key = group ? `${group}::${title}` : title;

    const entry: InputEntry = {
      key, var: d.name, group, title,
      type: inputType, value: defaultVal, default: defaultVal,
    };

    if (call.kwargs?.['minval']) entry.min = resolveValue(call.kwargs['minval']) as number;
    if (call.kwargs?.['maxval']) entry.max = resolveValue(call.kwargs['maxval']) as number;
    if (call.kwargs?.['step']) entry.step = resolveValue(call.kwargs['step']) as number;
    if (call.kwargs?.['options']) entry.options = resolveValue(call.kwargs['options']) as unknown[];
    if (call.kwargs?.['tooltip']) entry.tooltip = resolveString(call.kwargs['tooltip'], constants);

    inputs.push(entry);
  }

  return inputs;
}

// ─── Color resolution ───────────────────────────────────────────────────────

const COLOR_MAP: Record<string, string> = {
  white: '#FFFFFF', black: '#000000', red: '#FF0000',
  green: '#00FF00', blue: '#0000FF', yellow: '#FFFF00',
  purple: '#800080', orange: '#FFA500', gray: '#808080',
  teal: '#008080', aqua: '#00FFFF', lime: '#00FF00',
  maroon: '#800000', navy: '#000080', olive: '#808000',
  silver: '#C0C0C0', fuchsia: '#FF00FF',
};

function colorToHex(name: string, transparency: number): string {
  const base = COLOR_MAP[name] ?? '#808080';
  const alpha = Math.round(255 * (100 - transparency) / 100);
  return `${base}${alpha.toString(16).toUpperCase().padStart(2, '0')}`;
}

function hexWithAlpha(hex: string, transparency: number): string {
  let base = hex.toUpperCase();
  if (base.length === 4) {
    base = `#${base[1]}${base[1]}${base[2]}${base[2]}${base[3]}${base[3]}`;
  }
  base = base.slice(0, 7);
  const alpha = Math.round(255 * (100 - transparency) / 100);
  return `${base}${alpha.toString(16).toUpperCase().padStart(2, '0')}`;
}

function resolveColorNewArgs(args: Node[]): string | null {
  if (!args.length) return null;
  const base = args[0];
  let transp = 0;
  if (args.length > 1 && args[1].kind === 'NumberLit') transp = Math.trunc((args[1] as NumberLit).value);
  if (base.kind === 'DotAccess') {
    const da = base as DotAccess;
    if (da.obj.kind === 'Identifier' && (da.obj as Identifier).name === 'color')
      return colorToHex(da.member, transp);
  }
  if (base.kind === 'StringLit' && (base as StringLit).value.startsWith('#'))
    return hexWithAlpha((base as StringLit).value, transp);
  return null;
}

function resolveColor(node: Node): string | null {
  if (node.kind === 'MethodCall') {
    const mc = node as MethodCall;
    if (mc.obj.kind === 'Identifier' && (mc.obj as Identifier).name === 'color' && mc.method === 'new')
      return resolveColorNewArgs(mc.args);
  }
  if (node.kind === 'FuncCall') {
    const fc = node as FuncCall;
    if (fc.func.kind === 'DotAccess') {
      const da = fc.func as DotAccess;
      if (da.obj.kind === 'Identifier' && (da.obj as Identifier).name === 'color' && da.member === 'new')
        return resolveColorNewArgs(fc.args);
    }
  }
  if (node.kind === 'DotAccess') {
    const da = node as DotAccess;
    if (da.obj.kind === 'Identifier' && (da.obj as Identifier).name === 'color')
      return colorToHex(da.member, 0);
  }
  if (node.kind === 'StringLit' && (node as StringLit).value.startsWith('#'))
    return hexWithAlpha((node as StringLit).value, 0);
  return null;
}

function humanizeName(name: string): string {
  const prefixes: Record<string, string> = { BX: 'Box', BB: 'Bubble', ST: 'Structure', PV: 'Pivot' };
  const parts = name.split('_');
  if (parts[0] && prefixes[parts[0]]) parts[0] = prefixes[parts[0]];
  return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}

function extractStyles(prog: Program): StyleEntry[] {
  const styles: StyleEntry[] = [];

  for (const stmt of prog.statements) {
    if (stmt.kind !== 'VarDecl') continue;
    const d = stmt as VarDecl;
    if (!d.isVar || !d.value) continue;
    if (d.typeHint !== 'color' && d.typeHint !== 'string') continue;

    if (d.typeHint === 'color') {
      const resolved = resolveColor(d.value);
      if (resolved) {
        styles.push({
          key: d.name, name: humanizeName(d.name),
          type: 'color', value: resolved, default: resolved,
        });
      }
    } else {
      const val = resolveString(d.value, new Map());
      if (val) {
        styles.push({
          key: d.name, name: humanizeName(d.name),
          type: 'string', value: val, default: val,
        });
      }
    }
  }

  return styles;
}
