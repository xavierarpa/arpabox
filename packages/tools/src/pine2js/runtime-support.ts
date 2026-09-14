/** Runtime feature checks, separate from the live broker's risk/order policy. */
import type { Node, Program, FuncDef, VarDecl, Identifier, IndexAccess, DotAccess, IndicatorDecl } from '../pine-lib/ast.js';
import { callName, collectCalls, type ExecutionDiagnostic } from './autonomous.js';

const CALLS = new Set([
  'input.bool', 'input.int', 'input.float', 'input.string', 'input.color', 'input.session',
  'na', 'nz', 'time', 'math.abs', 'math.min', 'math.max', 'str.tostring',
  'ta.sma', 'ta.highest', 'ta.lowest', 'ta.change', 'color.new',
  'array.new_float', 'array.new_int', 'array.new_line', 'array.new_string',
  'array.get', 'array.set', 'array.size', 'array.push', 'array.shift', 'array.remove',
  'strategy.entry', 'strategy.exit', 'strategy.close',
  ...['opentrades', 'closedtrades'].flatMap(namespace => [
    'entry_id', 'entry_bar_index', 'entry_price', 'size',
    ...(namespace === 'closedtrades' ? ['exit_bar_index', 'exit_price', 'profit'] : []),
  ].map(method => `strategy.${namespace}.${method}`)),
  'box.new', 'box.set_bgcolor', 'box.set_border_color', 'box.set_bottom', 'box.set_right', 'box.set_top',
  'line.new', 'line.delete', 'line.set_x2', 'line.set_xy1', 'line.set_xy2', 'line.set_y1', 'line.set_y2',
  'label.new',
]);
const NODES = new Set([
  'Program', 'NumberLit', 'StringLit', 'BoolLit', 'NaLit', 'ArrayLit', 'Identifier',
  'DotAccess', 'IndexAccess', 'FuncCall', 'MethodCall', 'UnaryOp', 'BinOp', 'TernaryOp',
  'VarDecl', 'Assignment', 'IfStmt', 'ForStmt', 'BreakStmt', 'ContinueStmt',
  'FuncDef', 'TupleUnpack', 'IndicatorDecl', 'PlotCall', 'PlotShapeCall', 'ExprStmt',
]);
const ORDER_PARAMS: Record<string, string[]> = {
  'strategy.entry': ['id', 'direction', 'qty', 'limit', 'stop', 'oca_name', 'oca_type', 'comment', 'alert_message'],
  'strategy.exit': ['id', 'from_entry', 'qty', 'qty_percent', 'profit', 'limit', 'loss', 'stop',
    'trail_price', 'trail_points', 'trail_offset', 'oca_name', 'comment', 'comment_profit', 'comment_loss', 'comment_trailing', 'alert_message'],
  'strategy.close': ['id', 'comment', 'qty', 'qty_percent', 'alert_message', 'immediately', 'disable_alert'],
};

export function inspectPineRuntime(program: Program): ExecutionDiagnostic[] {
  const issues: ExecutionDiagnostic[] = [];
  const fail = (node: Node, message: string) => issues.push({ line: node.line, message });
  if (![5, 6].includes(program.version)) fail(program, 'Only Pine v5/v6 execution is implemented.');
  const functions = new Map(program.statements.filter(n => n.kind === 'FuncDef').map(n => [(n as FuncDef).name, n.line]));
  const globals = new Map(program.statements.filter(n => n.kind === 'VarDecl').map(n => [(n as VarDecl).name, n.line]));
  for (const call of collectCalls(program)) {
    const name = callName(call);
    if (!CALLS.has(name) && !functions.has(name)) fail(call, `Runtime call is not implemented: ${name}.`);
    const functionLine = functions.get(name);
    if (functionLine !== undefined && functionLine > call.line) {
      fail(call, `Pine function ${name} is called before its declaration on line ${functionLine}.`);
    }
    if ((functions.has(name) || /^(array|math|ta)\./.test(name)) && Object.keys(call.kwargs).length) {
      fail(call, `Named arguments for ${name} are not implemented.`);
    }
    if ((name === 'label.new' && call.args.length > 3)
      || ((name === 'line.new' || name === 'box.new') && call.args.length > 4)) {
      fail(call, `Optional positional drawing parameters are unsupported; use named arguments for ${name}.`);
    }
    const parameters = ORDER_PARAMS[name];
    if (parameters) {
      if (name === 'strategy.exit' && !(call.kwargs.from_entry ?? call.args[1])) {
        fail(call, 'Global exit reservation semantics are not implemented; an explicit from_entry is required.');
      }
      for (const key of Object.keys(call.kwargs)) {
        const index = parameters.indexOf(key);
        if (index < 0 || index < call.args.length) fail(call, `Unknown or duplicate Pine ${name} argument: ${key}.`);
      }
      const unsupported = name === 'strategy.entry' ? ['limit', 'stop', 'oca_name', 'oca_type']
        : name === 'strategy.exit' ? ['qty', 'qty_percent', 'profit', 'loss', 'trail_price', 'trail_points', 'trail_offset', 'oca_name']
          : ['immediately'];
      for (const key of unsupported) {
        const value = call.kwargs[key] ?? call.args[parameters.indexOf(key)];
        if (value && value.kind !== 'NaLit' && !(key === 'immediately' && value.kind === 'BoolLit' && !(value as Node & { value: boolean }).value)) {
          fail(call, `Runtime ${name} ${key}= semantics are not implemented.`);
        }
      }
    }
  }
  function visit(value: unknown, functionBody = false, local = false): void {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { for (const child of value) visit(child, functionBody, local); return; }
    const node = value as Node;
    if (typeof node.kind === 'string') {
      if (!NODES.has(node.kind)) fail(node, `Runtime syntax is not implemented: ${node.kind}.`);
      if (node.kind === 'IndicatorDecl') {
        const declaration = node as IndicatorDecl;
        const supported = new Set(['title', 'shorttitle', 'overlay', 'max_boxes_count', 'max_labels_count', 'max_lines_count',
          'pyramiding', 'default_qty_type', 'default_qty_value', 'commission_type', 'commission_value', 'slippage']);
        if (declaration.args.length > 1) fail(node, 'Positional declaration options are not implemented.');
        for (const key of Object.keys(declaration.kwargs)) {
          if (!supported.has(key)) fail(node, `Runtime declaration setting is not implemented: ${key}.`);
        }
      }
      if (node.kind === 'DotAccess' && (node as DotAccess).obj.kind === 'Identifier') {
        const dot = node as DotAccess;
        const namespace = (dot.obj as Identifier).name;
        const members: Record<string, string[]> = {
          strategy: ['long', 'short', 'percent_of_equity', 'fixed', 'cash', 'commission', 'entry', 'exit', 'close',
            'position_size', 'position_avg_price', 'equity', 'netprofit', 'opentrades', 'closedtrades'],
          syminfo: ['mintick', 'pointvalue', 'timezone'],
          timeframe: ['period'],
          barstate: ['isconfirmed', 'isfirst', 'islast', 'isnew', 'ishistory'],
        };
        if (members[namespace] && !members[namespace].includes(dot.member)) {
          fail(node, `Runtime member is not implemented: ${namespace}.${dot.member}.`);
        }
      }
      if (node.kind === 'Identifier' && !functionBody) {
        const name = (node as Identifier).name;
        const declaration = globals.get(name);
        if (declaration && declaration > node.line) fail(node, `Pine identifier ${name} is used before its declaration on line ${declaration}.`);
      }
      if (node.kind === 'VarDecl' && ((node as VarDecl).isVarip || (local && (node as VarDecl).isVar))) {
        fail(node, 'Local persistent variables and varip are not implemented.');
      }
      if (node.kind === 'IndexAccess') {
        const index = node as IndexAccess;
        const obj = index.obj;
        const scalar = obj.kind === 'Identifier' && (globals.has((obj as Identifier).name)
          || ['open', 'high', 'low', 'close', 'volume', 'time', 'bar_index'].includes((obj as Identifier).name));
        const strategy = obj.kind === 'DotAccess' && (obj as DotAccess).obj.kind === 'Identifier'
          && ((obj as DotAccess).obj as Identifier).name === 'strategy';
        if (!scalar && !strategy) fail(node, 'History of local/function-call expressions is not implemented.');
      }
    }
    for (const [key, child] of Object.entries(value)) {
      visit(child, functionBody || node.kind === 'FuncDef', local || (key === 'body' && node.kind !== 'Program'));
    }
  }
  visit(program);
  return issues;
}
