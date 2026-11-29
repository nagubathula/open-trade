import { BacktestResult } from '@/types/trading';

export type PineVersion = 5 | 6;

export type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'COLOR'
  | 'IDENT'
  | 'KEYWORD'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACKET'
  | 'RBRACKET'
  | 'COMMA'
  | 'DOT'
  | 'QUESTION'
  | 'COLON'
  | 'ARROW'
  | 'NEWLINE'
  | 'INDENT'
  | 'DEDENT'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
  isIntLiteral?: boolean;
}

export class PineCompileError extends Error {
  line: number;
  col: number;
  phase: 'lexer' | 'parser' | 'runtime';

  constructor(
    message: string,
    line = 1,
    col = 1,
    phase: 'lexer' | 'parser' | 'runtime' = 'parser'
  ) {
    super(message);
    this.name = 'PineCompileError';
    this.line = line;
    this.col = col;
    this.phase = phase;
  }
}

export interface PineDiagnostic {
  message: string;
  line: number;
  col: number;
  phase: 'lexer' | 'parser' | 'runtime';
}

// ---------------- AST Nodes ----------------

export interface ProgramNode {
  kind: 'Program';
  version: PineVersion;
  body: StmtNode[];
}

export type StmtNode =
  | VarDeclNode
  | TupleDeclNode
  | AssignNode
  | FuncDeclNode
  | ExprStmtNode
  | IfStmtNode
  | ForStmtNode
  | WhileStmtNode
  | SwitchStmtNode
  | BreakStmtNode
  | ContinueStmtNode;

export interface VarDeclNode {
  kind: 'VarDecl';
  nodeId: number;
  name: string;
  qualifier?: 'var' | 'varip';
  typeHint?: string;
  init: ExprNode;
  line: number;
  col: number;
}

export interface TupleDeclNode {
  kind: 'TupleDecl';
  nodeId: number;
  names: string[]; // '_' means ignored slot
  init: ExprNode;
  line: number;
  col: number;
}

export interface AssignNode {
  kind: 'Assign';
  nodeId: number;
  name: string;
  operator: ':=' | '+=' | '-=' | '*=' | '/=' | '%=';
  value: ExprNode;
  line: number;
  col: number;
}

export interface FuncParam {
  name: string;
  typeHint?: string;
  defaultValue?: ExprNode;
}

export interface FuncDeclNode {
  kind: 'FuncDecl';
  nodeId: number;
  name: string;
  params: FuncParam[];
  body: StmtNode[];
  line: number;
  col: number;
}

export interface ExprStmtNode {
  kind: 'ExprStmt';
  expr: ExprNode;
  line: number;
  col: number;
}

export interface IfStmtNode {
  kind: 'IfStmt';
  nodeId: number;
  condition: ExprNode;
  consequent: StmtNode[];
  alternate?: StmtNode[] | IfStmtNode;
  line: number;
  col: number;
}

export interface ForStmtNode {
  kind: 'ForStmt';
  nodeId: number;
  iterator: string;
  start: ExprNode;
  end: ExprNode;
  step?: ExprNode;
  body: StmtNode[];
  line: number;
  col: number;
}

export interface WhileStmtNode {
  kind: 'WhileStmt';
  nodeId: number;
  condition: ExprNode;
  body: StmtNode[];
  line: number;
  col: number;
}

export interface SwitchCase {
  test?: ExprNode; // undefined = default case (`=> ...`)
  body: StmtNode[];
}

export interface SwitchStmtNode {
  kind: 'SwitchStmt';
  nodeId: number;
  discriminant?: ExprNode;
  cases: SwitchCase[];
  line: number;
  col: number;
}

export interface BreakStmtNode {
  kind: 'BreakStmt';
  line: number;
  col: number;
}

export interface ContinueStmtNode {
  kind: 'ContinueStmt';
  line: number;
  col: number;
}

export type ExprNode =
  | NumberLiteralNode
  | StringLiteralNode
  | BoolLiteralNode
  | ColorLiteralNode
  | NaLiteralNode
  | IdentNode
  | MemberExprNode
  | UnaryExprNode
  | BinaryExprNode
  | TernaryExprNode
  | CallExprNode
  | IndexExprNode
  | TupleExprNode
  | IfExprNode
  | SwitchExprNode;

export interface NumberLiteralNode {
  kind: 'NumberLiteral';
  value: number;
  isInt: boolean;
  line: number;
  col: number;
}

export interface StringLiteralNode {
  kind: 'StringLiteral';
  value: string;
  line: number;
  col: number;
}

export interface BoolLiteralNode {
  kind: 'BoolLiteral';
  value: boolean;
  line: number;
  col: number;
}

export interface ColorLiteralNode {
  kind: 'ColorLiteral';
  value: string;
  line: number;
  col: number;
}

export interface NaLiteralNode {
  kind: 'NaLiteral';
  line: number;
  col: number;
}

export interface IdentNode {
  kind: 'Ident';
  nodeId: number;
  name: string;
  line: number;
  col: number;
}

export interface MemberExprNode {
  kind: 'MemberExpr';
  nodeId: number;
  object: ExprNode;
  property: string;
  line: number;
  col: number;
}

export interface UnaryExprNode {
  kind: 'UnaryExpr';
  operator: '-' | '+' | 'not';
  argument: ExprNode;
  line: number;
  col: number;
}

export interface BinaryExprNode {
  kind: 'BinaryExpr';
  operator: string;
  left: ExprNode;
  right: ExprNode;
  line: number;
  col: number;
}

export interface TernaryExprNode {
  kind: 'TernaryExpr';
  condition: ExprNode;
  consequent: ExprNode;
  alternate: ExprNode;
  line: number;
  col: number;
}

export interface CallArg {
  name?: string;
  value: ExprNode;
}

export interface CallExprNode {
  kind: 'CallExpr';
  nodeId: number;
  callee: ExprNode;
  args: CallArg[];
  line: number;
  col: number;
}

export interface IndexExprNode {
  kind: 'IndexExpr';
  nodeId: number;
  object: ExprNode;
  index: ExprNode;
  line: number;
  col: number;
}

export interface TupleExprNode {
  kind: 'TupleExpr';
  elements: ExprNode[];
  line: number;
  col: number;
}

export interface IfExprNode {
  kind: 'IfExpr';
  stmt: IfStmtNode;
  line: number;
  col: number;
}

export interface SwitchExprNode {
  kind: 'SwitchExpr';
  stmt: SwitchStmtNode;
  line: number;
  col: number;
}

// ---------------- Runtime & Output Types ----------------

export type PineInputType = 'int' | 'float' | 'bool' | 'string' | 'source' | 'color';

export type PineInputValue = number | boolean | string;

export interface PineInputDef {
  id: string;
  title: string;
  type: PineInputType;
  defval: PineInputValue;
  minval?: number;
  maxval?: number;
  step?: number;
  options?: string[];
}

export type PinePlotStyle =
  | 'line'
  | 'stepline'
  | 'histogram'
  | 'columns'
  | 'area'
  | 'circles'
  | 'cross'
  | 'linebr';

export interface PinePlotPoint {
  time: number;
  value: number | null; // null represents na break
  color?: string;
}

export interface PinePlotOutput {
  id: string;
  title: string;
  color: string;
  linewidth: number;
  style: PinePlotStyle;
  forceOverlay?: boolean;
  points: PinePlotPoint[];
}

export interface PineHlineOutput {
  id: string;
  price: number;
  title: string;
  color: string;
  linestyle: 'solid' | 'dashed' | 'dotted';
  linewidth: number;
}

export interface PineFillOutput {
  plot1Id: string;
  plot2Id: string;
  color: string;
  title: string;
}

export interface PineMarkerOutput {
  time: number;
  position: 'aboveBar' | 'belowBar' | 'inBar';
  color: string;
  shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square';
  text: string;
}

export interface PineBgColorPoint {
  time: number;
  color: string;
}

export interface PineScriptMeta {
  kind: 'indicator' | 'strategy';
  title: string;
  shortTitle: string;
  overlay: boolean;
  version: PineVersion;
  initialCapital: number;
  commissionValue: number;
  inputs: PineInputDef[];
}

export interface PineExecutionResult {
  ok: boolean;
  error?: PineDiagnostic;
  meta: PineScriptMeta;
  plots: PinePlotOutput[];
  hlines: PineHlineOutput[];
  fills: PineFillOutput[];
  markers: PineMarkerOutput[];
  bgColors: PineBgColorPoint[];
  barColors: PineBgColorPoint[];
  backtest?: BacktestResult;
  executionMs: number;
}
