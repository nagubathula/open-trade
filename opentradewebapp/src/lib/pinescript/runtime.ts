import { BacktestResult, BacktestTrade, Candle } from '@/types/trading';
import { parsePineScript } from './parser';
import {
  callMathFunction,
  callStrFunction,
  isNa,
  PINE_NAMESPACE_CONSTANTS,
  pineColorFromGradient,
  pineColorNew,
  pineColorRgb,
  PinePlotRef,
  PineTuple,
  PineValue,
  ResolvedArg,
  resolveArgs,
  ROOT_NAMESPACES,
  TaStateStore,
  toBool,
  toNum,
  toStr,
} from './stdlib';
import {
  CallExprNode,
  ExprNode,
  FuncDeclNode,
  IfStmtNode,
  PineBgColorPoint,
  PineCompileError,
  PineExecutionResult,
  PineFillOutput,
  PineHlineOutput,
  PineInputDef,
  PineInputValue,
  PineMarkerOutput,
  PinePlotOutput,
  PinePlotStyle,
  PineScriptMeta,
  ProgramNode,
  StmtNode,
  SwitchStmtNode,
} from './types';

const MAX_OPS = 2_500_000;
const MAX_LOOP_ITERS = 2_000;

const DEFAULT_PLOT_PALETTE = [
  '#2962FF',
  '#FF6D00',
  '#089981',
  '#F23645',
  '#9C27B0',
  '#00BCD4',
  '#FFEB3B',
  '#E91E63',
];

class BreakSignal {}
class ContinueSignal {}

interface Scope {
  parent: Scope | null;
  series: Map<string, PineValue[]>;
  varDeclared: Set<string>;
  funcs: Map<string, FuncDeclNode>;
}

interface PendingExit {
  fromEntry?: string;
  stop?: number;
  limit?: number;
}

class PineRuntime {
  private program: ProgramNode;
  private candles: Candle[];
  private inputOverrides: Record<string, PineInputValue>;
  private ta = new TaStateStore();
  private exprHistory = new Map<string, PineValue[]>();

  private globalScope: Scope;
  private callPath = 'root';
  private barIdx = 0;
  private ops = 0;
  private currentVarTarget: string | null = null;

  public meta: PineScriptMeta;
  private plotsMap = new Map<string, PinePlotOutput>();
  private hlinesMap = new Map<string, PineHlineOutput>();
  private fillsMap = new Map<string, PineFillOutput>();
  private markers: PineMarkerOutput[] = [];
  private bgColors: PineBgColorPoint[] = [];
  private barColors: PineBgColorPoint[] = [];
  private registeredInputIds = new Set<string>();

  // Strategy simulation state
  private hasStrategyCalls = false;
  private equity = 100000;
  private peakEquity = 100000;
  private maxDrawdown = 0;
  private maxDrawdownPercent = 0;
  private positionSize = 0; // >0 long, <0 short
  private positionAvgPrice = 0;
  private positionEntryTime = 0;
  private positionEntryId = '';
  private pendingExit: PendingExit | null = null;
  private trades: BacktestTrade[] = [];
  private strategyMarkers: BacktestResult['markers'] = [];
  private equityCurve: { time: number; value: number }[] = [];

  constructor(
    program: ProgramNode,
    candles: Candle[],
    inputOverrides: Record<string, PineInputValue> = {}
  ) {
    this.program = program;
    this.candles = candles;
    this.inputOverrides = inputOverrides;
    this.globalScope = {
      parent: null,
      series: new Map(),
      varDeclared: new Set(),
      funcs: new Map(),
    };
    this.meta = {
      kind: 'indicator',
      title: 'Custom Pine Script',
      shortTitle: 'Pine',
      overlay: true,
      version: program.version,
      initialCapital: 100000,
      commissionValue: 0,
      inputs: [],
    };
  }

  private tick(line: number, col: number): void {
    this.ops++;
    if (this.ops > MAX_OPS) {
      throw new PineCompileError(
        'Script execution exceeded operation budget (possible infinite loop)',
        line,
        col,
        'runtime'
      );
    }
  }

  public run(): PineExecutionResult {
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (this.candles.length === 0) {
      return {
        ok: true,
        meta: this.meta,
        plots: [],
        hlines: [],
        fills: [],
        markers: [],
        bgColors: [],
        barColors: [],
        executionMs: 0,
      };
    }

    for (let i = 0; i < this.candles.length; i++) {
      this.barIdx = i;
      this.callPath = 'root';

      // Check pending stop/limit exits before running current bar logic
      if (this.hasStrategyCalls && this.positionSize !== 0 && this.pendingExit) {
        this.checkPendingExitOnBar(this.candles[i]);
      }

      for (const stmt of this.program.body) {
        this.execStmt(stmt, this.globalScope);
      }

      // Track strategy mark-to-market equity curve
      if (this.meta.kind === 'strategy' || this.hasStrategyCalls) {
        this.recordBarEquity(this.candles[i], i === this.candles.length - 1);
      }
    }

    const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const backtest =
      this.meta.kind === 'strategy' || this.hasStrategyCalls
        ? this.buildBacktestResult()
        : undefined;

    return {
      ok: true,
      meta: this.meta,
      plots: Array.from(this.plotsMap.values()),
      hlines: Array.from(this.hlinesMap.values()),
      fills: Array.from(this.fillsMap.values()),
      markers: this.markers,
      bgColors: this.bgColors,
      barColors: this.barColors,
      backtest,
      executionMs: Number((endMs - startMs).toFixed(2)),
    };
  }

  // ---------------- Scope Helpers ----------------

  private setVar(scope: Scope, name: string, val: PineValue): void {
    let arr = scope.series.get(name);
    if (!arr) {
      arr = [];
      scope.series.set(name, arr);
    }
    arr[this.barIdx] = val;
  }

  private getVar(scope: Scope, name: string, offset = 0): PineValue | undefined {
    let cur: Scope | null = scope;
    while (cur) {
      const arr = cur.series.get(name);
      if (arr !== undefined) {
        const idx = this.barIdx - offset;
        if (idx < 0) return null;
        return arr[idx] !== undefined ? arr[idx] : null;
      }
      cur = cur.parent;
    }
    return undefined;
  }

  private assignExistingVar(scope: Scope, name: string, val: PineValue): boolean {
    let cur: Scope | null = scope;
    while (cur) {
      if (cur.series.has(name)) {
        cur.series.get(name)![this.barIdx] = val;
        return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  private findFunc(scope: Scope, name: string): FuncDeclNode | undefined {
    let cur: Scope | null = scope;
    while (cur) {
      const fn = cur.funcs.get(name);
      if (fn) return fn;
      cur = cur.parent;
    }
    return undefined;
  }

  // ---------------- Built-in Bar Values ----------------

  private getBuiltinSeries(name: string, offset = 0): PineValue | undefined {
    const idx = this.barIdx - offset;
    if (name === 'bar_index') return idx >= 0 ? idx : null;
    if (name === 'last_bar_index') return this.candles.length - 1;
    if (idx < 0 || idx >= this.candles.length) {
      if (
        name === 'open' ||
        name === 'high' ||
        name === 'low' ||
        name === 'close' ||
        name === 'volume' ||
        name === 'hl2' ||
        name === 'hlc3' ||
        name === 'ohlc4' ||
        name === 'hlcc4' ||
        name === 'time'
      ) {
        return null;
      }
      return undefined;
    }
    const c = this.candles[idx];
    switch (name) {
      case 'open':
        return c.open;
      case 'high':
        return c.high;
      case 'low':
        return c.low;
      case 'close':
        return c.close;
      case 'volume':
        return c.volume;
      case 'hl2':
        return (c.high + c.low) / 2;
      case 'hlc3':
        return (c.high + c.low + c.close) / 3;
      case 'ohlc4':
        return (c.open + c.high + c.low + c.close) / 4;
      case 'hlcc4':
        return (c.high + c.low + c.close + c.close) / 4;
      case 'time':
        return c.time * 1000;
      default:
        return undefined;
    }
  }

  // ---------------- Statements ----------------

  private execBlock(stmts: StmtNode[], scope: Scope): PineValue {
    let last: PineValue = null;
    for (const s of stmts) {
      last = this.execStmt(s, scope);
    }
    return last;
  }

  private execStmt(stmt: StmtNode, scope: Scope): PineValue {
    this.tick(stmt.line, stmt.col);

    switch (stmt.kind) {
      case 'FuncDecl': {
        scope.funcs.set(stmt.name, stmt);
        return null;
      }

      case 'VarDecl': {
        if (stmt.qualifier === 'var' || stmt.qualifier === 'varip') {
          if (!scope.varDeclared.has(stmt.name)) {
            scope.varDeclared.add(stmt.name);
            const prevTarget = this.currentVarTarget;
            this.currentVarTarget = stmt.name;
            const val = this.evalExpr(stmt.init, scope);
            this.currentVarTarget = prevTarget;
            this.setVar(scope, stmt.name, val);
            return val;
          }
          // Carry forward previous bar value
          const prevVal = this.barIdx > 0 ? this.getVar(scope, stmt.name, 1) ?? null : null;
          this.setVar(scope, stmt.name, prevVal);
          return prevVal;
        }
        const prevTarget = this.currentVarTarget;
        this.currentVarTarget = stmt.name;
        const val = this.evalExpr(stmt.init, scope);
        this.currentVarTarget = prevTarget;
        this.setVar(scope, stmt.name, val);
        return val;
      }

      case 'TupleDecl': {
        const val = this.evalExpr(stmt.init, scope);
        const vals =
          val && typeof val === 'object' && '__kind' in val && val.__kind === 'tuple'
            ? val.values
            : [val];
        stmt.names.forEach((name, idx) => {
          if (name !== '_') {
            this.setVar(scope, name, vals[idx] !== undefined ? vals[idx] : null);
          }
        });
        return val;
      }

      case 'Assign': {
        const rhs = this.evalExpr(stmt.value, scope);
        let nextVal: PineValue = rhs;
        if (stmt.operator !== ':=') {
          const cur = this.getVar(scope, stmt.name, 0) ?? null;
          const a = toNum(cur);
          const b = toNum(rhs);
          if (stmt.operator === '+=' && (typeof cur === 'string' || typeof rhs === 'string')) {
            nextVal = toStr(cur) + toStr(rhs);
          } else if (!Number.isFinite(a) || !Number.isFinite(b)) {
            nextVal = null;
          } else if (stmt.operator === '+=') nextVal = a + b;
          else if (stmt.operator === '-=') nextVal = a - b;
          else if (stmt.operator === '*=') nextVal = a * b;
          else if (stmt.operator === '/=') nextVal = b === 0 ? null : a / b;
          else if (stmt.operator === '%=') nextVal = b === 0 ? null : a % b;
        }
        if (!this.assignExistingVar(scope, stmt.name, nextVal)) {
          this.setVar(scope, stmt.name, nextVal);
        }
        return nextVal;
      }

      case 'ExprStmt':
        return this.evalExpr(stmt.expr, scope);

      case 'IfStmt':
        return this.execIfStmt(stmt, scope);

      case 'SwitchStmt':
        return this.execSwitchStmt(stmt, scope);

      case 'ForStmt': {
        const startVal = Math.trunc(toNum(this.evalExpr(stmt.start, scope)));
        const endVal = Math.trunc(toNum(this.evalExpr(stmt.end, scope)));
        const stepVal = stmt.step
          ? Math.trunc(toNum(this.evalExpr(stmt.step, scope)))
          : startVal <= endVal
          ? 1
          : -1;
        if (!Number.isFinite(startVal) || !Number.isFinite(endVal) || !Number.isFinite(stepVal) || stepVal === 0) {
          return null;
        }
        let last: PineValue = null;
        let iters = 0;
        for (
          let v = startVal;
          stepVal > 0 ? v <= endVal : v >= endVal;
          v += stepVal
        ) {
          if (++iters > MAX_LOOP_ITERS) {
            throw new PineCompileError(
              `For loop exceeded ${MAX_LOOP_ITERS} iterations on bar ${this.barIdx}`,
              stmt.line,
              stmt.col,
              'runtime'
            );
          }
          this.setVar(scope, stmt.iterator, v);
          try {
            last = this.execBlock(stmt.body, scope);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return last;
      }

      case 'WhileStmt': {
        let last: PineValue = null;
        let iters = 0;
        while (toBool(this.evalExpr(stmt.condition, scope))) {
          if (++iters > MAX_LOOP_ITERS) {
            throw new PineCompileError(
              `While loop exceeded ${MAX_LOOP_ITERS} iterations on bar ${this.barIdx}`,
              stmt.line,
              stmt.col,
              'runtime'
            );
          }
          try {
            last = this.execBlock(stmt.body, scope);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return last;
      }

      case 'BreakStmt':
        throw new BreakSignal();

      case 'ContinueStmt':
        throw new ContinueSignal();
    }
  }

  private execIfStmt(stmt: IfStmtNode, scope: Scope): PineValue {
    const cond = toBool(this.evalExpr(stmt.condition, scope));
    if (cond) {
      return this.execBlock(stmt.consequent, scope);
    }
    if (stmt.alternate) {
      if (Array.isArray(stmt.alternate)) {
        return this.execBlock(stmt.alternate, scope);
      }
      return this.execIfStmt(stmt.alternate, scope);
    }
    return null;
  }

  private execSwitchStmt(stmt: SwitchStmtNode, scope: Scope): PineValue {
    const hasDisc = stmt.discriminant !== undefined;
    const discVal = hasDisc ? this.evalExpr(stmt.discriminant!, scope) : null;
    for (const c of stmt.cases) {
      if (!c.test) {
        return this.execBlock(c.body, scope);
      }
      const testVal = this.evalExpr(c.test, scope);
      const matched = hasDisc ? testVal === discVal : toBool(testVal);
      if (matched) {
        return this.execBlock(c.body, scope);
      }
    }
    return null;
  }

  // ---------------- Expressions ----------------

  private evalExpr(expr: ExprNode, scope: Scope): PineValue {
    this.tick(expr.line, expr.col);

    switch (expr.kind) {
      case 'NumberLiteral':
        return expr.value;
      case 'StringLiteral':
        return expr.value;
      case 'BoolLiteral':
        return expr.value;
      case 'ColorLiteral':
        return expr.value;
      case 'NaLiteral':
        return null;

      case 'Ident': {
        const local = this.getVar(scope, expr.name, 0);
        if (local !== undefined) return local;
        const builtin = this.getBuiltinSeries(expr.name, 0);
        if (builtin !== undefined) return builtin;
        if (ROOT_NAMESPACES.has(expr.name)) {
          return { __kind: 'namespace', name: expr.name };
        }
        // Gracefully return na for unknown identifiers only if standard; otherwise throw clear error
        throw new PineCompileError(
          `Undeclared identifier '${expr.name}'`,
          expr.line,
          expr.col,
          'runtime'
        );
      }

      case 'MemberExpr': {
        const obj = this.evalExpr(expr.object, scope);
        if (obj && typeof obj === 'object' && '__kind' in obj && obj.__kind === 'namespace') {
          const ns = obj.name;
          const prop = expr.property;
          // Dynamic runtime properties
          if (ns === 'barstate') {
            if (prop === 'isfirst') return this.barIdx === 0;
            if (prop === 'islast') return this.barIdx === this.candles.length - 1;
            if (prop === 'ishistory') return true;
            if (prop === 'isrealtime') return this.barIdx === this.candles.length - 1;
            if (prop === 'isconfirmed') return true;
          }
          if (ns === 'strategy') {
            if (prop === 'position_size') return this.positionSize;
            if (prop === 'position_avg_price') return this.positionAvgPrice;
            if (prop === 'equity') return this.equity;
            if (prop === 'netprofit') return this.equity - this.meta.initialCapital;
            if (prop === 'closedtrades') return this.trades.length;
            if (prop === 'opentrades') return this.positionSize !== 0 ? 1 : 0;
          }
          if (ns === 'ta' && prop === 'tr') {
            return this.ta.tr(this.candles, this.barIdx, false);
          }
          if (ns === 'ta' && prop === 'obv') {
            return this.ta.obv(`${this.callPath}:ta.obv:${expr.nodeId}`, this.candles, this.barIdx);
          }
          if (ns === 'ta' && prop === 'vwap') {
            const c = this.candles[this.barIdx];
            return this.ta.vwap(
              `${this.callPath}:ta.vwap:${expr.nodeId}`,
              this.candles,
              this.barIdx,
              (c.high + c.low + c.close) / 3
            );
          }
          const table = PINE_NAMESPACE_CONSTANTS[ns];
          if (table && prop in table) {
            return table[prop];
          }
        }
        return null;
      }

      case 'UnaryExpr': {
        const val = this.evalExpr(expr.argument, scope);
        if (expr.operator === 'not') {
          return !toBool(val);
        }
        if (isNa(val)) return null;
        const n = toNum(val);
        return expr.operator === '-' ? -n : +n;
      }

      case 'BinaryExpr': {
        const op = expr.operator;
        // Short-circuiting logical ops (standard in v6, safe in v5)
        if (op === 'and') {
          const l = toBool(this.evalExpr(expr.left, scope));
          if (!l) return false;
          return toBool(this.evalExpr(expr.right, scope));
        }
        if (op === 'or') {
          const l = toBool(this.evalExpr(expr.left, scope));
          if (l) return true;
          return toBool(this.evalExpr(expr.right, scope));
        }

        const lv = this.evalExpr(expr.left, scope);
        const rv = this.evalExpr(expr.right, scope);

        if (op === '==') {
          if (isNa(lv) && isNa(rv)) return false;
          return lv === rv;
        }
        if (op === '!=') {
          if (isNa(lv) && isNa(rv)) return false;
          return lv !== rv;
        }
        if (op === '+' && (typeof lv === 'string' || typeof rv === 'string')) {
          return toStr(lv) + toStr(rv);
        }
        if (isNa(lv) || isNa(rv)) return null;
        const a = toNum(lv);
        const b = toNum(rv);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

        switch (op) {
          case '+':
            return a + b;
          case '-':
            return a - b;
          case '*':
            return a * b;
          case '/': {
            if (b === 0) return null;
            // Pine v5 integer literal division truncates toward zero; Pine v6 always returns float
            if (
              this.program.version === 5 &&
              expr.left.kind === 'NumberLiteral' &&
              expr.left.isInt &&
              expr.right.kind === 'NumberLiteral' &&
              expr.right.isInt
            ) {
              return Math.trunc(a / b);
            }
            return a / b;
          }
          case '%':
            return b === 0 ? null : a % b;
          case '<':
            return a < b;
          case '<=':
            return a <= b;
          case '>':
            return a > b;
          case '>=':
            return a >= b;
          default:
            return null;
        }
      }

      case 'TernaryExpr': {
        const cond = toBool(this.evalExpr(expr.condition, scope));
        return cond
          ? this.evalExpr(expr.consequent, scope)
          : this.evalExpr(expr.alternate, scope);
      }

      case 'IndexExpr': {
        const offVal = this.evalExpr(expr.index, scope);
        if (isNa(offVal)) return null;
        const offset = Math.max(0, Math.floor(toNum(offVal)));

        if (expr.object.kind === 'Ident') {
          const name = expr.object.name;
          const local = this.getVar(scope, name, offset);
          if (local !== undefined) return local;
          const builtin = this.getBuiltinSeries(name, offset);
          if (builtin !== undefined) return builtin;
          throw new PineCompileError(
            `Undeclared identifier '${name}'`,
            expr.line,
            expr.col,
            'runtime'
          );
        }

        // General expression history buffer: evaluate current bar and read `barIdx - offset`
        const histKey = `${this.callPath}:idx:${expr.nodeId}`;
        const curVal = this.evalExpr(expr.object, scope);
        let buf = this.exprHistory.get(histKey);
        if (!buf) {
          buf = [];
          this.exprHistory.set(histKey, buf);
        }
        buf[this.barIdx] = curVal;
        const targetIdx = this.barIdx - offset;
        return targetIdx >= 0 ? buf[targetIdx] ?? null : null;
      }

      case 'TupleExpr': {
        const values = expr.elements.map((el) => this.evalExpr(el, scope));
        return { __kind: 'tuple', values } as PineTuple;
      }

      case 'IfExpr':
        return this.execIfStmt(expr.stmt, scope);

      case 'SwitchExpr':
        return this.execSwitchStmt(expr.stmt, scope);

      case 'CallExpr':
        return this.evalCall(expr, scope);
    }
  }

  // ---------------- Function Calls & Built-ins ----------------

  private getCallName(callee: ExprNode): string | null {
    if (callee.kind === 'Ident') return callee.name;
    if (callee.kind === 'MemberExpr') {
      const left = this.getCallName(callee.object);
      return left ? `${left}.${callee.property}` : null;
    }
    return null;
  }

  private evalCall(call: CallExprNode, scope: Scope): PineValue {
    const fnName = this.getCallName(call.callee);
    if (!fnName) {
      throw new PineCompileError('Expression is not callable', call.line, call.col, 'runtime');
    }

    // Special handling for input.source so we capture source identifier name on bar 0
    if (fnName === 'input.source') {
      return this.handleInputSource(call, scope);
    }

    // Evaluate all arguments
    const evalArgs: ResolvedArg[] = call.args.map((a) => ({
      name: a.name,
      value: this.evalExpr(a.value, scope),
    }));
    const posVals = evalArgs.map((a) => a.value);
    const key = `${this.callPath}:${fnName}:${call.nodeId}`;

    // 1. User-defined function
    const userFn = this.findFunc(scope, fnName);
    if (userFn) {
      return this.invokeUserFunc(userFn, evalArgs, scope, call.nodeId);
    }

    // 2. Script declaration headers
    if (fnName === 'indicator' || fnName === 'study') {
      if (this.barIdx === 0) {
        const a = resolveArgs(evalArgs, ['title', 'shorttitle', 'overlay', 'format', 'precision']);
        this.meta.kind = 'indicator';
        if (typeof a.title === 'string') this.meta.title = a.title;
        this.meta.shortTitle =
          typeof a.shorttitle === 'string' ? a.shorttitle : this.meta.title;
        if (a.overlay !== undefined) this.meta.overlay = toBool(a.overlay);
        else this.meta.overlay = false; // Pine default is overlay=false!
      }
      return null;
    }

    if (fnName === 'strategy') {
      if (this.barIdx === 0) {
        const a = resolveArgs(evalArgs, [
          'title',
          'shorttitle',
          'overlay',
          'format',
          'precision',
        ]);
        this.meta.kind = 'strategy';
        this.hasStrategyCalls = true;
        if (typeof a.title === 'string') this.meta.title = a.title;
        this.meta.shortTitle =
          typeof a.shorttitle === 'string' ? a.shorttitle : this.meta.title;
        if (a.overlay !== undefined) this.meta.overlay = toBool(a.overlay);
        else this.meta.overlay = false;
        if (a.initial_capital !== undefined && Number.isFinite(toNum(a.initial_capital))) {
          this.meta.initialCapital = Math.max(100, toNum(a.initial_capital));
          this.equity = this.meta.initialCapital;
          this.peakEquity = this.meta.initialCapital;
        }
        if (a.commission_value !== undefined && Number.isFinite(toNum(a.commission_value))) {
          this.meta.commissionValue = Math.max(0, toNum(a.commission_value));
        }
      }
      return null;
    }

    // 3. Inputs
    if (
      fnName === 'input' ||
      fnName === 'input.int' ||
      fnName === 'input.float' ||
      fnName === 'input.bool' ||
      fnName === 'input.string' ||
      fnName === 'input.color'
    ) {
      return this.handleInput(fnName, call, evalArgs);
    }

    // 4. Core helpers
    if (fnName === 'nz') {
      const x = posVals[0];
      const rep = posVals.length > 1 ? posVals[1] : 0;
      return isNa(x) ? rep : x;
    }
    if (fnName === 'na') {
      return isNa(posVals[0]);
    }
    if (fnName === 'fixnan') {
      const res = this.ta.fixnan(key, toNum(posVals[0]));
      return Number.isFinite(res) ? res : null;
    }
    if (fnName === 'int') {
      const n = toNum(posVals[0]);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    }
    if (fnName === 'float') {
      const n = toNum(posVals[0]);
      return Number.isFinite(n) ? n : null;
    }
    if (fnName === 'bool') {
      return toBool(posVals[0]);
    }
    if (fnName === 'string') {
      return toStr(posVals[0]);
    }
    if (fnName === 'alert' || fnName === 'alertcondition') {
      return null;
    }

    // 5. Color namespace functions
    if (fnName === 'color.new') {
      const a = resolveArgs(evalArgs, ['color', 'transp']);
      return pineColorNew(a.color ?? null, a.transp ?? 0);
    }
    if (fnName === 'color.rgb') {
      const a = resolveArgs(evalArgs, ['red', 'green', 'blue', 'transp']);
      return pineColorRgb(a.red ?? 0, a.green ?? 0, a.blue ?? 0, a.transp ?? 0);
    }
    if (fnName === 'color.from_gradient') {
      return pineColorFromGradient(
        posVals[0] ?? null,
        posVals[1] ?? 0,
        posVals[2] ?? 100,
        posVals[3] ?? '#2962FF',
        posVals[4] ?? '#F23645'
      );
    }

    // 6. Math & String namespaces
    if (fnName.startsWith('math.')) {
      const sub = fnName.slice(5);
      if (sub === 'sum') {
        const res = this.ta.sum(key, this.barIdx, toNum(posVals[0]), toNum(posVals[1]) || 1);
        return Number.isFinite(res) ? res : null;
      }
      return callMathFunction(sub, posVals);
    }
    if (fnName.startsWith('str.')) {
      return callStrFunction(fnName.slice(4), posVals);
    }

    // 7. TA namespace
    if (fnName.startsWith('ta.')) {
      return this.handleTaCall(fnName.slice(3), key, evalArgs, posVals);
    }

    // 8. Chart Output calls
    if (fnName === 'plot') {
      return this.handlePlot(call.nodeId, evalArgs);
    }
    if (fnName === 'hline') {
      return this.handleHline(call.nodeId, evalArgs);
    }
    if (fnName === 'fill') {
      return this.handleFill(call.nodeId, evalArgs);
    }
    if (fnName === 'plotshape' || fnName === 'plotchar') {
      return this.handlePlotShape(evalArgs);
    }
    if (fnName === 'bgcolor') {
      const a = resolveArgs(evalArgs, ['color']);
      if (typeof a.color === 'string' && !isNa(a.color)) {
        this.bgColors.push({ time: this.candles[this.barIdx].time, color: a.color });
      }
      return null;
    }
    if (fnName === 'barcolor') {
      const a = resolveArgs(evalArgs, ['color']);
      if (typeof a.color === 'string' && !isNa(a.color)) {
        this.barColors.push({ time: this.candles[this.barIdx].time, color: a.color });
      }
      return null;
    }

    // 9. Strategy calls
    if (fnName.startsWith('strategy.')) {
      return this.handleStrategyCall(fnName.slice(9), evalArgs);
    }

    throw new PineCompileError(
      `Unsupported function '${fnName}()'`,
      call.line,
      call.col,
      'runtime'
    );
  }

  private invokeUserFunc(
    fn: FuncDeclNode,
    evalArgs: ResolvedArg[],
    parentScope: Scope,
    callNodeId: number
  ): PineValue {
    const paramNames = fn.params.map((p) => p.name);
    const mapped = resolveArgs(evalArgs, paramNames);
    const localScope: Scope = {
      parent: parentScope,
      series: new Map(),
      varDeclared: new Set(),
      funcs: new Map(),
    };

    for (const p of fn.params) {
      let v = mapped[p.name];
      if (v === undefined && p.defaultValue) {
        v = this.evalExpr(p.defaultValue, parentScope);
      }
      this.setVar(localScope, p.name, v !== undefined ? v : null);
    }

    const prevPath = this.callPath;
    this.callPath = `${prevPath}>${fn.name}#${callNodeId}`;
    try {
      return this.execBlock(fn.body, localScope);
    } finally {
      this.callPath = prevPath;
    }
  }

  // ---------------- Inputs ----------------

  private handleInput(
    fnName: string,
    call: CallExprNode,
    evalArgs: ResolvedArg[]
  ): PineValue {
    const a = resolveArgs(evalArgs, ['defval', 'title', 'minval', 'maxval', 'step', 'options']);
    const id = this.currentVarTarget || `input_${call.nodeId}`;
    const defval = a.defval ?? (fnName === 'input.bool' ? false : fnName === 'input.string' ? '' : 14);

    let type: PineInputDef['type'] = 'float';
    if (fnName === 'input.int') type = 'int';
    else if (fnName === 'input.float') type = 'float';
    else if (fnName === 'input.bool') type = 'bool';
    else if (fnName === 'input.string') type = 'string';
    else if (fnName === 'input.color') type = 'color';
    else if (typeof defval === 'boolean') type = 'bool';
    else if (typeof defval === 'string') type = defval.startsWith('#') ? 'color' : 'string';
    else if (typeof defval === 'number') type = Number.isInteger(defval) ? 'int' : 'float';

    if (this.barIdx === 0 && !this.registeredInputIds.has(id)) {
      this.registeredInputIds.add(id);
      const title = typeof a.title === 'string' && a.title.trim() ? a.title : id;
      const defClean: PineInputValue =
        typeof defval === 'number' || typeof defval === 'boolean' || typeof defval === 'string'
          ? defval
          : 0;
      const def: PineInputDef = {
        id,
        title,
        type,
        defval: defClean,
        minval: typeof a.minval === 'number' ? a.minval : undefined,
        maxval: typeof a.maxval === 'number' ? a.maxval : undefined,
        step: typeof a.step === 'number' ? a.step : undefined,
      };
      this.meta.inputs.push(def);
    }

    const override = this.inputOverrides[id];
    if (override !== undefined) {
      if (type === 'int') return Math.round(Number(override));
      if (type === 'float') return Number(override);
      if (type === 'bool') return Boolean(override);
      return String(override);
    }
    return defval;
  }

  private handleInputSource(call: CallExprNode, scope: Scope): PineValue {
    const id = this.currentVarTarget || `source_${call.nodeId}`;
    // Detect default source name from AST (e.g. `close`, `hlc3`, `hl2`)
    const firstArg = call.args.find((a) => !a.name || a.name === 'defval');
    let defaultSourceName = 'close';
    if (firstArg && firstArg.value.kind === 'Ident') {
      defaultSourceName = firstArg.value.name;
    }

    const titleArg =
      call.args.find((a) => a.name === 'title') ??
      (call.args.length > 1 && !call.args[1].name ? call.args[1] : undefined);
    const titleVal = titleArg ? this.evalExpr(titleArg.value, scope) : id;

    if (this.barIdx === 0 && !this.registeredInputIds.has(id)) {
      this.registeredInputIds.add(id);
      this.meta.inputs.push({
        id,
        title: typeof titleVal === 'string' && titleVal.trim() ? titleVal : id,
        type: 'source',
        defval: defaultSourceName,
        options: ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'],
      });
    }

    const override = this.inputOverrides[id];
    if (typeof override === 'string') {
      const val = this.getBuiltinSeries(override, 0);
      if (val !== undefined) return val;
    }
    return firstArg ? this.evalExpr(firstArg.value, scope) : this.getBuiltinSeries('close', 0) ?? null;
  }

  // ---------------- TA Dispatch ----------------

  private handleTaCall(
    name: string,
    key: string,
    evalArgs: ResolvedArg[],
    pos: PineValue[]
  ): PineValue {
    const c = this.candles[this.barIdx];
    const numOrNull = (v: number): PineValue => (Number.isFinite(v) ? v : null);
    const tuple = (vals: number[]): PineTuple => ({
      __kind: 'tuple',
      values: vals.map((v) => (Number.isFinite(v) ? v : null)),
    });

    switch (name) {
      case 'sma':
        return numOrNull(this.ta.sma(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'ema':
        return numOrNull(this.ta.ema(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'rma':
        return numOrNull(this.ta.rma(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'wma':
        return numOrNull(this.ta.wma(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'vwma':
        return numOrNull(
          this.ta.vwma(key, this.barIdx, toNum(pos[0]), c.volume, toNum(pos[1]) || 14)
        );
      case 'hma':
        return numOrNull(this.ta.hma(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'swma':
        return numOrNull(this.ta.swma(key, this.barIdx, toNum(pos[0])));
      case 'linreg':
        return numOrNull(
          this.ta.linreg(
            key,
            this.barIdx,
            toNum(pos[0]),
            toNum(pos[1]) || 14,
            toNum(pos[2]) || 0
          )
        );
      case 'rsi':
        return numOrNull(this.ta.rsi(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'macd': {
        const a = resolveArgs(evalArgs, ['source', 'fastlen', 'slowlen', 'siglen']);
        return tuple(
          this.ta.macd(
            key,
            this.barIdx,
            toNum(a.source),
            toNum(a.fastlen) || 12,
            toNum(a.slowlen) || 26,
            toNum(a.siglen) || 9
          )
        );
      }
      case 'bb': {
        const a = resolveArgs(evalArgs, ['series', 'length', 'mult']);
        return tuple(
          this.ta.bb(key, this.barIdx, toNum(a.series), toNum(a.length) || 20, toNum(a.mult) || 2)
        );
      }
      case 'bbw': {
        const a = resolveArgs(evalArgs, ['series', 'length', 'mult']);
        return numOrNull(
          this.ta.bbw(key, this.barIdx, toNum(a.series), toNum(a.length) || 20, toNum(a.mult) || 2)
        );
      }
      case 'kc': {
        const a = resolveArgs(evalArgs, ['series', 'length', 'mult']);
        return tuple(
          this.ta.kc(
            key,
            this.candles,
            this.barIdx,
            toNum(a.series),
            toNum(a.length) || 20,
            toNum(a.mult) || 2
          )
        );
      }
      case 'atr':
        return numOrNull(this.ta.atr(key, this.candles, this.barIdx, toNum(pos[0]) || 14));
      case 'tr':
        return numOrNull(this.ta.tr(this.candles, this.barIdx, toBool(pos[0])));
      case 'supertrend': {
        const a = resolveArgs(evalArgs, ['factor', 'atrPeriod']);
        return tuple(
          this.ta.supertrend(
            key,
            this.candles,
            this.barIdx,
            toNum(a.factor) || 3,
            toNum(a.atrPeriod) || 10
          )
        );
      }
      case 'stoch': {
        const a = resolveArgs(evalArgs, ['source', 'high', 'low', 'length']);
        return numOrNull(
          this.ta.stoch(
            key,
            this.barIdx,
            toNum(a.source),
            toNum(a.high),
            toNum(a.low),
            toNum(a.length) || 14
          )
        );
      }
      case 'cci':
        return numOrNull(this.ta.cci(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 20));
      case 'dmi': {
        const a = resolveArgs(evalArgs, ['diLength', 'adxSmoothing']);
        return tuple(
          this.ta.dmi(
            key,
            this.candles,
            this.barIdx,
            toNum(a.diLength) || 14,
            toNum(a.adxSmoothing) || 14
          )
        );
      }
      case 'vwap':
        return numOrNull(
          this.ta.vwap(
            key,
            this.candles,
            this.barIdx,
            pos.length > 0 ? toNum(pos[0]) : (c.high + c.low + c.close) / 3
          )
        );
      case 'sar':
        return numOrNull(
          this.ta.sar(
            key,
            this.candles,
            this.barIdx,
            toNum(pos[0]) || 0.02,
            toNum(pos[1]) || 0.02,
            toNum(pos[2]) || 0.2
          )
        );
      case 'stdev':
        return numOrNull(this.ta.stdev(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 20));
      case 'variance':
        return numOrNull(this.ta.variance(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 20));
      case 'dev':
        return numOrNull(this.ta.dev(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 20));
      case 'highest': {
        const src = pos.length === 1 ? c.high : toNum(pos[0]);
        const len = pos.length === 1 ? toNum(pos[0]) : toNum(pos[1]);
        return numOrNull(this.ta.highest(key, this.barIdx, src, len || 14));
      }
      case 'lowest': {
        const src = pos.length === 1 ? c.low : toNum(pos[0]);
        const len = pos.length === 1 ? toNum(pos[0]) : toNum(pos[1]);
        return numOrNull(this.ta.lowest(key, this.barIdx, src, len || 14));
      }
      case 'highestbars': {
        const src = pos.length === 1 ? c.high : toNum(pos[0]);
        const len = pos.length === 1 ? toNum(pos[0]) : toNum(pos[1]);
        return numOrNull(this.ta.highestbars(key, this.barIdx, src, len || 14));
      }
      case 'lowestbars': {
        const src = pos.length === 1 ? c.low : toNum(pos[0]);
        const len = pos.length === 1 ? toNum(pos[0]) : toNum(pos[1]);
        return numOrNull(this.ta.lowestbars(key, this.barIdx, src, len || 14));
      }
      case 'pivothigh': {
        const src = pos.length === 2 ? c.high : toNum(pos[0]);
        const left = pos.length === 2 ? toNum(pos[0]) : toNum(pos[1]);
        const right = pos.length === 2 ? toNum(pos[1]) : toNum(pos[2]);
        return numOrNull(this.ta.pivothigh(key, this.barIdx, src, left || 5, right || 5));
      }
      case 'pivotlow': {
        const src = pos.length === 2 ? c.low : toNum(pos[0]);
        const left = pos.length === 2 ? toNum(pos[0]) : toNum(pos[1]);
        const right = pos.length === 2 ? toNum(pos[1]) : toNum(pos[2]);
        return numOrNull(this.ta.pivotlow(key, this.barIdx, src, left || 5, right || 5));
      }
      case 'change':
        return numOrNull(this.ta.change(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 1));
      case 'mom':
        return numOrNull(this.ta.change(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 10));
      case 'roc':
        return numOrNull(this.ta.roc(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 9));
      case 'cmo':
        return numOrNull(this.ta.cmo(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 9));
      case 'mfi':
        return numOrNull(
          this.ta.mfi(key, this.barIdx, toNum(pos[0]), c.volume, toNum(pos[1]) || 14)
        );
      case 'obv':
        return numOrNull(this.ta.obv(key, this.candles, this.barIdx));
      case 'crossover':
        return this.ta.crossover(key, this.barIdx, toNum(pos[0]), toNum(pos[1]));
      case 'crossunder':
        return this.ta.crossunder(key, this.barIdx, toNum(pos[0]), toNum(pos[1]));
      case 'cross':
        return this.ta.cross(key, this.barIdx, toNum(pos[0]), toNum(pos[1]));
      case 'rising':
        return this.ta.rising(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 1);
      case 'falling':
        return this.ta.falling(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 1);
      case 'cum':
        return numOrNull(this.ta.cum(key, toNum(pos[0])));
      case 'barssince':
        return numOrNull(this.ta.barssince(key, toBool(pos[0])));
      case 'valuewhen':
        return numOrNull(
          this.ta.valuewhen(key, toBool(pos[0]), toNum(pos[1]), toNum(pos[2]) || 0)
        );
      case 'median':
        return numOrNull(this.ta.median(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 14));
      case 'percentrank':
        return numOrNull(
          this.ta.percentrank(key, this.barIdx, toNum(pos[0]), toNum(pos[1]) || 20)
        );
      default:
        return null;
    }
  }

  // ---------------- Chart Outputs ----------------

  private handlePlot(nodeId: number, evalArgs: ResolvedArg[]): PinePlotRef {
    const a = resolveArgs(evalArgs, [
      'series',
      'title',
      'color',
      'linewidth',
      'style',
      'trackprice',
      'histbase',
      'offset',
      'join',
      'editable',
      'show_last',
      'display',
      'force_overlay',
    ]);
    const id = `plot_${nodeId}`;
    let plotObj = this.plotsMap.get(id);
    if (!plotObj) {
      const idx = this.plotsMap.size;
      const defaultColor = DEFAULT_PLOT_PALETTE[idx % DEFAULT_PLOT_PALETTE.length];
      plotObj = {
        id,
        title: typeof a.title === 'string' && a.title ? a.title : `Plot ${idx + 1}`,
        color: typeof a.color === 'string' && a.color ? a.color : defaultColor,
        linewidth: Math.max(1, Math.min(4, Math.round(toNum(a.linewidth) || 2))),
        style: (typeof a.style === 'string' ? a.style : 'line') as PinePlotStyle,
        forceOverlay: a.force_overlay !== undefined ? toBool(a.force_overlay) : undefined,
        points: [],
      };
      this.plotsMap.set(id, plotObj);
    }

    const numVal = toNum(a.series);
    const barColor = typeof a.color === 'string' && a.color ? a.color : undefined;
    plotObj.points.push({
      time: this.candles[this.barIdx].time,
      value: Number.isFinite(numVal) ? numVal : null,
      color: barColor,
    });

    return { __kind: 'plotRef', id };
  }

  private handleHline(nodeId: number, evalArgs: ResolvedArg[]): PineValue {
    const id = `hline_${nodeId}`;
    if (this.barIdx === 0 && !this.hlinesMap.has(id)) {
      const a = resolveArgs(evalArgs, ['price', 'title', 'color', 'linestyle', 'linewidth']);
      const price = toNum(a.price);
      if (Number.isFinite(price)) {
        const ls = a.linestyle;
        const linestyle: 'solid' | 'dashed' | 'dotted' =
          ls === 'solid' || ls === 'dotted' || ls === 'dashed' ? ls : 'dashed';
        this.hlinesMap.set(id, {
          id,
          price,
          title: typeof a.title === 'string' ? a.title : '',
          color: typeof a.color === 'string' ? a.color : '#787B86',
          linestyle,
          linewidth: Math.max(1, Math.min(3, Math.round(toNum(a.linewidth) || 1))),
        });
      }
    }
    return { __kind: 'hlineRef', id };
  }

  private handleFill(nodeId: number, evalArgs: ResolvedArg[]): PineValue {
    const id = `fill_${nodeId}`;
    if (this.barIdx === 0 && !this.fillsMap.has(id)) {
      const a = resolveArgs(evalArgs, ['plot1', 'plot2', 'color', 'title']);
      const p1 = a.plot1;
      const p2 = a.plot2;
      if (
        p1 &&
        typeof p1 === 'object' &&
        'id' in p1 &&
        p2 &&
        typeof p2 === 'object' &&
        'id' in p2
      ) {
        this.fillsMap.set(id, {
          plot1Id: p1.id,
          plot2Id: p2.id,
          color: typeof a.color === 'string' ? a.color : 'rgba(41, 98, 255, 0.14)',
          title: typeof a.title === 'string' ? a.title : '',
        });
      }
    }
    return null;
  }

  private handlePlotShape(evalArgs: ResolvedArg[]): PineValue {
    const a = resolveArgs(evalArgs, [
      'series',
      'title',
      'style',
      'location',
      'color',
      'offset',
      'text',
      'textcolor',
    ]);
    if (!toBool(a.series)) return null;

    const rawLoc = typeof a.location === 'string' ? a.location : 'aboveBar';
    const position: 'aboveBar' | 'belowBar' | 'inBar' =
      rawLoc === 'belowBar' || rawLoc === 'inBar' ? rawLoc : 'aboveBar';

    const rawStyle = typeof a.style === 'string' ? a.style : 'circle';
    const shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square' =
      rawStyle === 'arrowUp' ||
      rawStyle === 'arrowDown' ||
      rawStyle === 'square' ||
      rawStyle === 'circle'
        ? rawStyle
        : position === 'belowBar'
        ? 'arrowUp'
        : 'arrowDown';

    this.markers.push({
      time: this.candles[this.barIdx].time,
      position,
      color: typeof a.color === 'string' ? a.color : '#2962FF',
      shape,
      text: typeof a.text === 'string' ? a.text : typeof a.title === 'string' ? a.title : '',
    });
    return null;
  }

  // ---------------- Strategy Engine ----------------

  private handleStrategyCall(name: string, evalArgs: ResolvedArg[]): PineValue {
    this.hasStrategyCalls = true;
    const c = this.candles[this.barIdx];

    if (name === 'entry') {
      const a = resolveArgs(evalArgs, ['id', 'direction', 'qty', 'limit', 'stop']);
      const id = typeof a.id === 'string' ? a.id : 'Entry';
      const dir = a.direction === 'short' ? 'short' : 'long';
      const customQty = a.qty !== undefined && Number.isFinite(toNum(a.qty)) ? toNum(a.qty) : null;

      // If already in opposite direction, close first (reversal)
      if (
        (dir === 'long' && this.positionSize < 0) ||
        (dir === 'short' && this.positionSize > 0)
      ) {
        this.closeOpenPosition(c.close, c.time);
      }

      // Open if flat
      if (this.positionSize === 0 && c.close > 0) {
        const qty = customQty && customQty > 0 ? customQty : (this.equity * 0.95) / c.close;
        this.positionSize = dir === 'long' ? qty : -qty;
        this.positionAvgPrice = c.close;
        this.positionEntryTime = c.time;
        this.positionEntryId = id;
        this.pendingExit = null;

        this.strategyMarkers.push({
          time: c.time,
          position: dir === 'long' ? 'belowBar' : 'aboveBar',
          color: dir === 'long' ? '#2962FF' : '#FF6D00',
          shape: dir === 'long' ? 'arrowUp' : 'arrowDown',
          text: id.slice(0, 14),
        });
      }
      return null;
    }

    if (name === 'close' || name === 'close_all') {
      const a = resolveArgs(evalArgs, ['id']);
      if (this.positionSize !== 0) {
        if (name === 'close_all' || !a.id || a.id === this.positionEntryId) {
          this.closeOpenPosition(c.close, c.time);
        }
      }
      return null;
    }

    if (name === 'exit') {
      const a = resolveArgs(evalArgs, ['id', 'from_entry', 'qty', 'qty_percent', 'profit', 'limit', 'loss', 'stop']);
      if (this.positionSize !== 0) {
        const stopVal = a.stop !== undefined && Number.isFinite(toNum(a.stop)) ? toNum(a.stop) : undefined;
        const limitVal = a.limit !== undefined && Number.isFinite(toNum(a.limit)) ? toNum(a.limit) : undefined;
        this.pendingExit = {
          fromEntry: typeof a.from_entry === 'string' ? a.from_entry : undefined,
          stop: stopVal,
          limit: limitVal,
        };
      }
      return null;
    }

    return null;
  }

  private checkPendingExitOnBar(c: Candle): void {
    const ex = this.pendingExit;
    if (!ex || this.positionSize === 0) return;
    if (ex.fromEntry && ex.fromEntry !== this.positionEntryId) return;

    if (this.positionSize > 0) {
      if (ex.stop !== undefined && c.low <= ex.stop) {
        this.closeOpenPosition(ex.stop, c.time);
      } else if (ex.limit !== undefined && c.high >= ex.limit) {
        this.closeOpenPosition(ex.limit, c.time);
      }
    } else if (this.positionSize < 0) {
      if (ex.stop !== undefined && c.high >= ex.stop) {
        this.closeOpenPosition(ex.stop, c.time);
      } else if (ex.limit !== undefined && c.low <= ex.limit) {
        this.closeOpenPosition(ex.limit, c.time);
      }
    }
  }

  private closeOpenPosition(exitPrice: number, exitTime: number): void {
    if (this.positionSize === 0) return;
    const isLong = this.positionSize > 0;
    const qty = Math.abs(this.positionSize);
    const grossPnl = isLong
      ? (exitPrice - this.positionAvgPrice) * qty
      : (this.positionAvgPrice - exitPrice) * qty;
    const commission =
      this.meta.commissionValue > 0
        ? (this.positionAvgPrice * qty + exitPrice * qty) * (this.meta.commissionValue / 100)
        : 0;
    const pnl = grossPnl - commission;
    const pnlPercent =
      this.positionAvgPrice > 0
        ? ((isLong ? exitPrice - this.positionAvgPrice : this.positionAvgPrice - exitPrice) /
            this.positionAvgPrice) *
          100
        : 0;

    this.equity += pnl;
    this.trades.push({
      id: this.trades.length + 1,
      side: isLong ? 'Long' : 'Short',
      entryTime: this.positionEntryTime,
      entryPrice: this.positionAvgPrice,
      exitTime,
      exitPrice,
      pnl,
      pnlPercent,
      cumulativePnl: this.equity - this.meta.initialCapital,
    });

    this.strategyMarkers.push({
      time: exitTime,
      position: isLong ? 'aboveBar' : 'belowBar',
      color: pnl >= 0 ? '#089981' : '#F23645',
      shape: isLong ? 'arrowDown' : 'arrowUp',
      text: `${pnl >= 0 ? '+' : ''}${pnlPercent.toFixed(1)}%`,
    });

    this.positionSize = 0;
    this.positionAvgPrice = 0;
    this.positionEntryId = '';
    this.pendingExit = null;
  }

  private recordBarEquity(c: Candle, isLastBar: boolean): void {
    if (isLastBar && this.positionSize !== 0) {
      this.closeOpenPosition(c.close, c.time);
    }
    let mtm = this.equity;
    if (this.positionSize !== 0) {
      const qty = Math.abs(this.positionSize);
      mtm +=
        this.positionSize > 0
          ? (c.close - this.positionAvgPrice) * qty
          : (this.positionAvgPrice - c.close) * qty;
    }
    if (mtm > this.peakEquity) this.peakEquity = mtm;
    const dd = this.peakEquity - mtm;
    const ddPct = this.peakEquity > 0 ? (dd / this.peakEquity) * 100 : 0;
    if (dd > this.maxDrawdown) {
      this.maxDrawdown = dd;
      this.maxDrawdownPercent = ddPct;
    }
    this.equityCurve.push({ time: c.time, value: mtm });
  }

  private buildBacktestResult(): BacktestResult {
    const initialCapital = this.meta.initialCapital;
    const trades = this.trades;
    const winningTrades = trades.filter((t) => t.pnl > 0);
    const losingTrades = trades.filter((t) => t.pnl <= 0);
    const grossProfit = winningTrades.reduce((a, t) => a + t.pnl, 0);
    const grossLoss = Math.abs(losingTrades.reduce((a, t) => a + t.pnl, 0));
    const netProfit = this.equity - initialCapital;

    const firstClose = this.candles[0]?.close ?? 1;
    const lastClose = this.candles[this.candles.length - 1]?.close ?? firstClose;
    const buyAndHoldPercent =
      firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

    const tradeReturns = trades.map((t) => t.pnlPercent / 100);
    const meanRet =
      tradeReturns.length > 0
        ? tradeReturns.reduce((a, b) => a + b, 0) / tradeReturns.length
        : 0;
    const stdRet =
      tradeReturns.length > 1
        ? Math.sqrt(
            tradeReturns.reduce((s, r) => s + (r - meanRet) ** 2, 0) / tradeReturns.length
          )
        : 0;
    const downReturns = tradeReturns.filter((r) => r < 0);
    const downDev =
      downReturns.length > 0
        ? Math.sqrt(downReturns.reduce((s, r) => s + r * r, 0) / downReturns.length)
        : 0;
    const sharpeRatio =
      stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(Math.max(1, trades.length)) : 0;
    const sortinoRatio =
      downDev > 0 ? (meanRet / downDev) * Math.sqrt(Math.max(1, trades.length)) : sharpeRatio;

    let maxConsecutiveWins = 0;
    let maxConsecutiveLosses = 0;
    let curW = 0;
    let curL = 0;
    let largestWin = 0;
    let largestLoss = 0;
    for (const t of trades) {
      if (t.pnl > 0) {
        curW++;
        curL = 0;
        if (curW > maxConsecutiveWins) maxConsecutiveWins = curW;
        if (t.pnl > largestWin) largestWin = t.pnl;
      } else {
        curL++;
        curW = 0;
        if (curL > maxConsecutiveLosses) maxConsecutiveLosses = curL;
        if (t.pnl < largestLoss) largestLoss = t.pnl;
      }
    }

    return {
      strategyName: this.meta.title,
      netProfit,
      netProfitPercent: (netProfit / initialCapital) * 100,
      buyAndHoldPercent,
      sharpeRatio,
      sortinoRatio,
      largestWin,
      largestLoss,
      maxConsecutiveWins,
      maxConsecutiveLosses,
      totalTrades: trades.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
      maxDrawdown: this.maxDrawdown,
      maxDrawdownPercent: this.maxDrawdownPercent,
      avgTrade: trades.length > 0 ? netProfit / trades.length : 0,
      equityCurve: this.equityCurve,
      trades,
      markers: this.strategyMarkers,
    };
  }
}

export function executePineScript(
  source: string,
  candles: Candle[],
  inputOverrides: Record<string, PineInputValue> = {}
): PineExecutionResult {
  const defaultMeta: PineScriptMeta = {
    kind: 'indicator',
    title: 'Custom Pine Script',
    shortTitle: 'Pine',
    overlay: true,
    version: 6,
    initialCapital: 100000,
    commissionValue: 0,
    inputs: [],
  };

  try {
    const program = parsePineScript(source);
    const runtime = new PineRuntime(program, candles, inputOverrides);
    return runtime.run();
  } catch (err) {
    if (err instanceof PineCompileError) {
      return {
        ok: false,
        error: {
          message: err.message,
          line: err.line,
          col: err.col,
          phase: err.phase,
        },
        meta: defaultMeta,
        plots: [],
        hlines: [],
        fills: [],
        markers: [],
        bgColors: [],
        barColors: [],
        executionMs: 0,
      };
    }
    return {
      ok: false,
      error: {
        message: err instanceof Error ? err.message : 'Unknown Pine Script execution error',
        line: 1,
        col: 1,
        phase: 'runtime',
      },
      meta: defaultMeta,
      plots: [],
      hlines: [],
      fills: [],
      markers: [],
      bgColors: [],
      barColors: [],
      executionMs: 0,
    };
  }
}
