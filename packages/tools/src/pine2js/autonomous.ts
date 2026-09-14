/**
 * Deliberately small, audited execution subset. Successful chart compilation
 * is not proof that the runtime implements Pine's broker emulator or series.
 * Supports v5/v6 scalar expressions, raw OHLCV history and a single fixed-direction
 * market entry with one explicit full-position exit. Execution state, sessions,
 * multi-timeframe data, pending entries and advanced order semantics fail closed.
 * Order quantity comes from the broker risk policy, not Pine units.
 */
import type {
  Node, Program, FuncCall, MethodCall, DotAccess, Identifier, IndicatorDecl,
  VarDecl, Assignment, IfStmt, ExprStmt, IndexAccess, BinOp, UnaryOp, TernaryOp, NumberLit, StringLit,
} from '../pine-lib/ast.js';
import { extractSettings } from '../pine-lib/settings.js';

export interface ExecutionDiagnostic {
  line: number;
  message: string;
}

export type PineCall = FuncCall | MethodCall;

export function callName(call: PineCall): string {
  const name = (node: Node): string => {
    if (node.kind === 'Identifier') return (node as Identifier).name;
    if (node.kind === 'DotAccess') {
      const dot = node as DotAccess;
      return `${name(dot.obj)}.${dot.member}`;
    }
    return '';
  };
  return call.kind === 'MethodCall'
    ? `${name(call.obj)}.${call.method}` : name(call.func);
}

export function callArgument(call: PineCall, key: string, position: number): Node | undefined {
  return call.kwargs[key] ?? call.args[position];
}

export function collectCalls(value: unknown, calls: PineCall[] = []): PineCall[] {
  if (!value || typeof value !== 'object') return calls;
  if (Array.isArray(value)) {
    for (const item of value) collectCalls(item, calls);
  } else {
    const node = value as Node;
    if (node.kind === 'FuncCall' || node.kind === 'MethodCall') calls.push(node as PineCall);
    for (const item of Object.values(value)) collectCalls(item, calls);
  }
  return calls;
}

const SERIES = new Set(['open', 'high', 'low', 'close', 'volume']);
const CALL_PARAMETERS: Record<string, string[]> = {
  'strategy.entry': ['id', 'direction', 'qty', 'limit', 'stop', 'oca_name', 'oca_type', 'comment', 'alert_message'],
  'strategy.exit': ['id', 'from_entry', 'qty', 'qty_percent', 'profit', 'limit', 'loss', 'stop', 'trail_price', 'trail_points', 'trail_offset', 'oca_name', 'comment', 'comment_profit', 'comment_loss', 'comment_trailing', 'alert_message'],
  'strategy.close': ['id', 'comment', 'qty', 'qty_percent', 'alert_message', 'immediately', 'disable_alert'],
  'input.bool': ['defval', 'title', 'tooltip', 'inline', 'group', 'confirm'],
  'input.int': ['defval', 'title', 'minval', 'maxval', 'step', 'tooltip', 'inline', 'group', 'options', 'confirm'],
  'input.float': ['defval', 'title', 'minval', 'maxval', 'step', 'tooltip', 'inline', 'group', 'options', 'confirm'],
  'input.string': ['defval', 'title', 'options', 'tooltip', 'inline', 'group', 'confirm'],
  na: ['x'], nz: ['source', 'replacement'],
};
const ORDER_ARGUMENTS: Record<string, Set<string>> = {
  'strategy.entry': new Set(['id', 'direction', 'comment']),
  'strategy.exit': new Set(['id', 'from_entry', 'stop', 'limit', 'comment']),
  'strategy.close': new Set(['id', 'comment']),
};
type ScalarType = 'number' | 'string' | 'bool' | 'na' | 'void' | 'unknown';
type Scope = Map<string, ScalarType>;

export function inspectAutonomousStrategy(program: Program): ExecutionDiagnostic[] {
  const diagnostics: ExecutionDiagnostic[] = [];
  const fail = (node: Node, message: string): void => {
    diagnostics.push({ line: node.line, message });
  };
  const declarations = program.statements.filter(s => s.kind === 'IndicatorDecl') as IndicatorDecl[];
  if (declarations.length !== 1 || declarations[0].declKind !== 'strategy') {
    fail(program, 'Operate requires exactly one strategy() declaration.');
  }
  if (![5, 6].includes(program.version)) fail(program, 'Only Pine v5/v6 execution is implemented.');
  const inputKeys = new Set<string>();
  for (const input of extractSettings(program).inputs) {
    if (input.key && inputKeys.has(input.key)) fail(program, `Duplicate input title/group key is unsupported: ${input.key}.`);
    inputKeys.add(input.key);
  }
  const entries = collectCalls(program).filter(call => callName(call) === 'strategy.entry');
  const exits = collectCalls(program).filter(call => callName(call) === 'strategy.exit');
  const ids = (calls: PineCall[]) => new Set(calls.map(call => {
    const id = callArgument(call, 'id', 0);
    return id?.kind === 'StringLit' ? (id as StringLit).value : '';
  }));
  if (ids(entries).size > 1 || ids(exits).size > 1) {
    fail(program, 'Only one entry ID and one exit ID are supported; pyramiding and exit-order reservations are not implemented.');
  }
  const directions = new Set(entries.map(call => {
    const direction = callArgument(call, 'direction', 1) as DotAccess | undefined;
    if (direction?.kind !== 'DotAccess' || direction.obj.kind !== 'Identifier'
      || (direction.obj as Identifier).name !== 'strategy' || !['long', 'short'].includes(direction.member)) {
      fail(call, 'Entry direction must be a fixed strategy.long or strategy.short.');
    }
    return direction?.member;
  }));
  if (directions.size > 1) fail(program, 'Automatic position reversal is not implemented for autonomous execution.');
  const globals: Scope = new Map([...SERIES, 'bar_index'].map(name => [name, 'number']));

  const assignable = (expected: ScalarType, actual: ScalarType): boolean =>
    expected === actual || (actual === 'na' && (expected === 'number' || expected === 'string'));

  function expression(node: Node, scope: Scope, orderStatement = false): ScalarType {
    switch (node.kind) {
      case 'NumberLit':
        if (!Number.isFinite((node as NumberLit).value)) fail(node, 'Nonfinite numeric literals are unsupported.');
        return 'number';
      case 'StringLit': return 'string';
      case 'BoolLit': return 'bool';
      case 'NaLit': return 'na';
      case 'Identifier':
        if (!scope.has((node as Identifier).name)) fail(node, `Unsupported or undefined identifier: ${(node as Identifier).name}.`);
        return scope.get((node as Identifier).name) ?? 'unknown';
      case 'DotAccess': {
        const dot = node as DotAccess;
        const path = dot.obj.kind === 'Identifier' ? `${(dot.obj as Identifier).name}.${dot.member}` : '';
        if (path !== 'strategy.long' && path !== 'strategy.short') {
          fail(node, `Unsupported execution state/namespace: ${path || 'nested member access'}.`);
        }
        return path === 'strategy.long' || path === 'strategy.short' ? 'number' : 'unknown';
      }
      case 'IndexAccess': {
        const index = node as IndexAccess;
        if (index.obj.kind !== 'Identifier' || !SERIES.has((index.obj as Identifier).name)
          || index.index.kind !== 'NumberLit' || !Number.isInteger((index.index as NumberLit).value)
          || (index.index as NumberLit).value < 0) {
          fail(node, 'History is supported only on raw OHLCV with a nonnegative literal index.');
        } else if ((index.index as NumberLit).value >= 1000) {
          fail(node, 'History offsets above 999 exceed the guaranteed 1000 closed-candle warmup.');
        }
        return 'number';
      }
      case 'UnaryOp': {
        const unary = node as UnaryOp;
        const type = expression(unary.operand, scope);
        if (unary.op === 'not') {
          if (type !== 'bool') fail(node, 'Pine v6 not requires a boolean operand.');
          return 'bool';
        }
        if (!assignable('number', type)) fail(node, 'Numeric unary operators require numeric operands.');
        return 'number';
      }
      case 'BinOp': {
        const op = node as BinOp;
        const left = expression(op.left, scope);
        const right = expression(op.right, scope);
        if (op.op === 'and' || op.op === 'or') {
          if (left !== 'bool' || right !== 'bool') fail(node, 'Pine v6 logical operators require boolean operands.');
          return 'bool';
        }
        if (['==', '!=', '>', '<', '>=', '<='].includes(op.op)) {
          if (!assignable(left, right) && !assignable(right, left)) fail(node, 'Incompatible comparison operands.');
          if (!['==', '!='].includes(op.op) && (!assignable('number', left) || !assignable('number', right))) {
            fail(node, 'Ordered comparisons require numeric operands.');
          }
          return 'bool';
        }
        if (op.op === '+' && left === 'string' && right === 'string') return 'string';
        if (!assignable('number', left) || !assignable('number', right)) fail(node, 'Arithmetic requires numeric operands.');
        return 'number';
      }
      case 'TernaryOp': {
        const ternary = node as TernaryOp;
        if (expression(ternary.cond, scope) !== 'bool') fail(node, 'Pine v6 conditions require a boolean expression.');
        const thenType = expression(ternary.thenVal, scope);
        const elseType = expression(ternary.elseVal, scope);
        if (!assignable(thenType, elseType) && !assignable(elseType, thenType)) fail(node, 'Incompatible conditional branches.');
        return thenType === 'na' ? elseType : thenType;
      }
      case 'FuncCall': case 'MethodCall': {
        const call = node as PineCall;
        const name = callName(call);
        const parameters = CALL_PARAMETERS[name];
        if (!parameters) {
          fail(call, `Unsupported autonomous call: ${name || node.kind}.`);
          return 'unknown';
        }
        if (call.args.length > parameters.length) fail(call, `Too many arguments for ${name}.`);
        for (const key of Object.keys(call.kwargs)) {
          const index = parameters.indexOf(key);
          if (index < 0 || index < call.args.length) fail(call, `Unknown or duplicate ${name} argument: ${key}.`);
        }
        const allowed = ORDER_ARGUMENTS[name];
        if (allowed) {
          if (!orderStatement) fail(call, 'Strategy orders must be standalone statements, not nested expressions.');
          for (const [index, key] of parameters.entries()) {
            const arg = callArgument(call, key, index);
            if (arg && arg.kind !== 'NaLit' && !allowed.has(key)) {
              fail(call, `${name} ${key}= is not supported for autonomous execution${name === 'strategy.entry' && key === 'stop' ? '; it is an entry trigger, not a stop-loss' : ''}.`);
            }
          }
          const id = callArgument(call, 'id', 0);
          if (id?.kind !== 'StringLit') fail(call, `${name} requires a literal order ID.`);
          if (name === 'strategy.exit' && callArgument(call, 'from_entry', 1)?.kind !== 'StringLit') {
            fail(call, 'strategy.exit requires a literal from_entry; global/dynamic exit matching is unsupported.');
          }
        }
        const types = new Map([...call.args, ...Object.values(call.kwargs)].map(arg => [arg, expression(arg, scope)]));
        const argumentType = (key: string, position: number): ScalarType =>
          types.get(callArgument(call, key, position)!) ?? 'unknown';
        if (allowed) {
          for (const key of ['direction', 'qty', 'limit', 'stop']) {
            const index = parameters.indexOf(key);
            if (index >= 0 && callArgument(call, key, index) && !assignable('number', argumentType(key, index))) {
              fail(node, `${name} ${key} must be numeric.`);
            }
          }
          if (name === 'strategy.entry' && argumentType('direction', 1) !== 'number') fail(node, 'strategy.entry requires a direction.');
        }
        if (name.startsWith('input.')) {
          const type: ScalarType = name === 'input.bool' ? 'bool' : name === 'input.string' ? 'string' : 'number';
          if (!assignable(type, argumentType('defval', 0))) fail(node, `Invalid ${name} default type.`);
          return type;
        }
        if (name === 'na' || name === 'nz') {
          const type = argumentType(name === 'na' ? 'x' : 'source', 0);
          if (type === 'bool' || type === 'void' || type === 'unknown') fail(node, `Pine v6 ${name} does not accept this argument type.`);
          if (name === 'na') return 'bool';
          const replacement = callArgument(call, 'replacement', 1);
          if (replacement && type !== 'na' && !assignable(type, types.get(replacement)!)) fail(node, 'Incompatible nz replacement.');
          return type === 'na' ? (replacement ? types.get(replacement)! : 'number') : type;
        }
        return 'void';
      }
      default: fail(node, `Unsupported autonomous expression: ${node.kind}.`);
    }
    return 'unknown';
  }

  function statements(nodes: Node[], scope: Scope, topLevel: boolean): void {
    for (const node of nodes) {
      switch (node.kind) {
        case 'IndicatorDecl': {
          const decl = node as IndicatorDecl;
          const displayOnly = new Set(['title', 'shorttitle', 'overlay', 'max_boxes_count', 'max_labels_count', 'max_lines_count']);
          if (!topLevel || decl.args.length > 1) fail(decl, 'Unsupported positional strategy declaration settings.');
          for (const key of Object.keys(decl.kwargs)) {
            if (!displayOnly.has(key)) fail(decl, `strategy() setting ${key} is not implemented by autonomous execution.`);
          }
          break;
        }
        case 'VarDecl': {
          const declaration = node as VarDecl;
          if (declaration.isVarip || (declaration.isVar && (!topLevel || !declaration.value
            || !['NumberLit', 'StringLit', 'BoolLit', 'NaLit'].includes(declaration.value.kind)))) {
            fail(node, 'Persistent variables require top-level literal initializers; varip is unsupported.');
          }
          if (scope.has(declaration.name)) fail(node, `Duplicate or shadowed identifier: ${declaration.name}.`);
          const actual = declaration.value ? expression(declaration.value, scope) : 'na';
          const hints: Record<string, ScalarType> = { int: 'number', float: 'number', bool: 'bool', string: 'string' };
          const expected = declaration.typeHint ? hints[declaration.typeHint] : actual;
          if (!expected || expected === 'void' || expected === 'unknown' || expected === 'na' || !assignable(expected, actual)) {
            fail(node, 'Unsupported or incompatible variable type.');
          }
          scope.set(declaration.name, expected ?? 'unknown');
          break;
        }
        case 'Assignment': {
          const assignment = node as Assignment;
          if (assignment.op !== ':=') fail(node, 'Compound assignments are unsupported; use explicit Pine arithmetic and :=.');
          if (assignment.target.kind !== 'Identifier' || SERIES.has((assignment.target as Identifier).name)
            || (assignment.target as Identifier).name === 'bar_index') fail(node, 'Unsupported assignment target.');
          const target = expression(assignment.target, scope);
          if (!assignable(target, expression(assignment.value, scope))) fail(node, 'Incompatible reassignment type.');
          break;
        }
        case 'IfStmt': {
          const condition = node as IfStmt;
          if (expression(condition.cond, scope) !== 'bool') fail(node, 'Pine v6 conditions require a boolean expression.');
          statements(condition.body, new Map(scope), false);
          for (const [test, body] of condition.elseifClauses) {
            if (expression(test, scope) !== 'bool') fail(node, 'Pine v6 conditions require a boolean expression.');
            statements(body, new Map(scope), false);
          }
          statements(condition.elseBody, new Map(scope), false);
          break;
        }
        case 'ExprStmt': expression((node as ExprStmt).expr, scope, true); break;
        default: fail(node, `Unsupported autonomous statement: ${node.kind}.`);
      }
    }
  }
  statements(program.statements, globals, true);
  return diagnostics;
}
