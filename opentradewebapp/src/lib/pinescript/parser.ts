import {
  AssignNode,
  CallArg,
  ExprNode,
  ForStmtNode,
  FuncDeclNode,
  FuncParam,
  IfStmtNode,
  PineCompileError,
  ProgramNode,
  StmtNode,
  SwitchCase,
  SwitchStmtNode,
  Token,
  TokenType,
  TupleDeclNode,
  VarDeclNode,
  WhileStmtNode,
} from './types';
import { tokenizePine } from './lexer';

const TYPE_NAMES = new Set([
  'int',
  'float',
  'bool',
  'string',
  'color',
  'line',
  'label',
  'box',
  'table',
  'plot',
  'hline',
]);

const QUALIFIER_KEYWORDS = new Set(['const', 'simple', 'series']);

const COMPOUND_ASSIGN_OPS = new Set([':=', '+=', '-=', '*=', '/=', '%=']);

class PineParser {
  private tokens: Token[];
  private pos = 0;
  private nextNodeId = 1;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private allocId(): number {
    return this.nextNodeId++;
  }

  private peek(offset = 0): Token {
    const idx = this.pos + offset;
    if (idx >= this.tokens.length) return this.tokens[this.tokens.length - 1];
    return this.tokens[idx];
  }

  private advance(): Token {
    const t = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  private check(type: TokenType, value?: string): boolean {
    const t = this.peek();
    if (t.type !== type) return false;
    if (value !== undefined && t.value !== value) return false;
    return true;
  }

  private match(type: TokenType, value?: string): Token | null {
    if (this.check(type, value)) return this.advance();
    return null;
  }

  private expect(type: TokenType, value?: string, msg?: string): Token {
    const t = this.peek();
    if (t.type === type && (value === undefined || t.value === value)) {
      return this.advance();
    }
    const expected = msg ?? (value ? `'${value}'` : type);
    throw new PineCompileError(
      `Expected ${expected}, got '${t.value || t.type}'`,
      t.line,
      t.col,
      'parser'
    );
  }

  private skipNewlines(): void {
    while (this.check('NEWLINE')) this.advance();
  }

  public parseProgram(version: 5 | 6): ProgramNode {
    const body: StmtNode[] = [];
    this.skipNewlines();
    while (!this.check('EOF')) {
      // Skip stray DEDENT at top level just in case
      if (this.check('DEDENT')) {
        this.advance();
        this.skipNewlines();
        continue;
      }
      body.push(this.parseStatement());
      this.skipNewlines();
    }
    return { kind: 'Program', version, body };
  }

  private parseBlock(): StmtNode[] {
    this.skipNewlines();
    this.expect('INDENT', undefined, 'indented block');
    const stmts: StmtNode[] = [];
    this.skipNewlines();
    while (!this.check('DEDENT') && !this.check('EOF')) {
      stmts.push(this.parseStatement());
      this.skipNewlines();
    }
    if (this.check('DEDENT')) this.advance();
    return stmts;
  }

  private parseStatement(): StmtNode {
    const tok = this.peek();

    // Ignore `import ...` gracefully (not executed in Phase 1)
    if (tok.type === 'KEYWORD' && tok.value === 'import') {
      while (!this.check('NEWLINE') && !this.check('DEDENT') && !this.check('EOF')) {
        this.advance();
      }
      this.match('NEWLINE');
      return { kind: 'ExprStmt', expr: { kind: 'NaLiteral', line: tok.line, col: tok.col }, line: tok.line, col: tok.col };
    }

    // Optional `export` prefix on function declarations
    if (tok.type === 'KEYWORD' && tok.value === 'export') {
      this.advance();
    }

    const cur = this.peek();

    if (cur.type === 'KEYWORD') {
      if (cur.value === 'if') return this.parseIfStmt();
      if (cur.value === 'for') return this.parseForStmt();
      if (cur.value === 'while') return this.parseWhileStmt();
      if (cur.value === 'switch') return this.parseSwitchStmt();
      if (cur.value === 'break') {
        this.advance();
        this.match('NEWLINE');
        return { kind: 'BreakStmt', line: cur.line, col: cur.col };
      }
      if (cur.value === 'continue') {
        this.advance();
        this.match('NEWLINE');
        return { kind: 'ContinueStmt', line: cur.line, col: cur.col };
      }
      if (cur.value === 'var' || cur.value === 'varip') {
        return this.parseVarDecl();
      }
      if (QUALIFIER_KEYWORDS.has(cur.value)) {
        return this.parseVarDecl();
      }
    }

    // Tuple destructuring: [a, b, c] = expr
    if (cur.type === 'LBRACKET' && this.looksLikeTupleDecl()) {
      return this.parseTupleDecl();
    }

    // Function declaration: name(params) => ...
    if (cur.type === 'IDENT' && this.looksLikeFuncDecl()) {
      return this.parseFuncDecl();
    }

    // Typed variable declaration: int x = 5 | float y = na
    if (cur.type === 'IDENT' && TYPE_NAMES.has(cur.value) && this.looksLikeTypedVarDecl()) {
      return this.parseVarDecl();
    }

    // Simple variable declaration: name = expr
    if (cur.type === 'IDENT' && this.peek(1).type === 'OP' && this.peek(1).value === '=') {
      const nameTok = this.advance();
      this.advance(); // '='
      const init = this.parseExpression();
      this.match('NEWLINE');
      return {
        kind: 'VarDecl',
        nodeId: this.allocId(),
        name: nameTok.value,
        init,
        line: nameTok.line,
        col: nameTok.col,
      };
    }

    // Reassignment / compound assignment: name := expr | name += expr
    if (
      cur.type === 'IDENT' &&
      this.peek(1).type === 'OP' &&
      COMPOUND_ASSIGN_OPS.has(this.peek(1).value)
    ) {
      const nameTok = this.advance();
      const opTok = this.advance();
      const value = this.parseExpression();
      this.match('NEWLINE');
      return {
        kind: 'Assign',
        nodeId: this.allocId(),
        name: nameTok.value,
        operator: opTok.value as AssignNode['operator'],
        value,
        line: nameTok.line,
        col: nameTok.col,
      };
    }

    // Expression statement
    const expr = this.parseExpression();
    this.match('NEWLINE');
    return { kind: 'ExprStmt', expr, line: cur.line, col: cur.col };
  }

  private looksLikeTupleDecl(): boolean {
    let i = 1; // skip '['
    if (this.peek(i).type !== 'IDENT') return false;
    while (true) {
      if (this.peek(i).type !== 'IDENT') return false;
      i++;
      if (this.peek(i).type === 'COMMA') {
        i++;
        continue;
      }
      if (this.peek(i).type === 'RBRACKET') {
        i++;
        break;
      }
      return false;
    }
    const next = this.peek(i);
    return next.type === 'OP' && (next.value === '=' || next.value === ':=');
  }

  private parseTupleDecl(): TupleDeclNode {
    const start = this.expect('LBRACKET');
    const names: string[] = [];
    while (!this.check('RBRACKET') && !this.check('EOF')) {
      const id = this.expect('IDENT', undefined, 'identifier in tuple');
      names.push(id.value);
      if (!this.match('COMMA')) break;
    }
    this.expect('RBRACKET');
    const op = this.peek();
    if (op.type === 'OP' && (op.value === '=' || op.value === ':=')) {
      this.advance();
    } else {
      throw new PineCompileError("Expected '=' after tuple destructuring", op.line, op.col, 'parser');
    }
    const init = this.parseExpression();
    this.match('NEWLINE');
    return {
      kind: 'TupleDecl',
      nodeId: this.allocId(),
      names,
      init,
      line: start.line,
      col: start.col,
    };
  }

  private looksLikeTypedVarDecl(): boolean {
    // e.g. `float x = ...` or `int count = 0`
    const t1 = this.peek(1);
    const t2 = this.peek(2);
    return t1.type === 'IDENT' && t2.type === 'OP' && t2.value === '=';
  }

  private parseVarDecl(): VarDeclNode {
    const start = this.peek();
    let qualifier: 'var' | 'varip' | undefined;
    let typeHint: string | undefined;

    if (this.check('KEYWORD', 'var') || this.check('KEYWORD', 'varip')) {
      qualifier = this.advance().value as 'var' | 'varip';
    }
    // Optional series/simple/const qualifier
    if (this.peek().type === 'KEYWORD' && QUALIFIER_KEYWORDS.has(this.peek().value)) {
      this.advance();
    }
    // Optional type hint (e.g., `float`, `int`, `bool`, `color`, `string`)
    if (
      this.peek().type === 'IDENT' &&
      TYPE_NAMES.has(this.peek().value) &&
      this.peek(1).type === 'IDENT'
    ) {
      typeHint = this.advance().value;
    }

    const nameTok = this.expect('IDENT', undefined, 'variable name');
    this.expect('OP', '=');
    const init = this.parseExpression();
    this.match('NEWLINE');

    return {
      kind: 'VarDecl',
      nodeId: this.allocId(),
      name: nameTok.value,
      qualifier,
      typeHint,
      init,
      line: start.line,
      col: start.col,
    };
  }

  private looksLikeFuncDecl(): boolean {
    if (this.peek(0).type !== 'IDENT' || this.peek(1).type !== 'LPAREN') return false;
    let depth = 0;
    let i = 1;
    while (i < 120) {
      const t = this.peek(i);
      if (t.type === 'EOF' || t.type === 'NEWLINE') return false;
      if (t.type === 'LPAREN') depth++;
      else if (t.type === 'RPAREN') {
        depth--;
        if (depth === 0) {
          return this.peek(i + 1).type === 'ARROW';
        }
      }
      i++;
    }
    return false;
  }

  private parseFuncDecl(): FuncDeclNode {
    const nameTok = this.expect('IDENT');
    this.expect('LPAREN');
    const params: FuncParam[] = [];
    while (!this.check('RPAREN') && !this.check('EOF')) {
      // Optional series/simple/const qualifier
      if (this.peek().type === 'KEYWORD' && QUALIFIER_KEYWORDS.has(this.peek().value)) {
        this.advance();
      }
      let typeHint: string | undefined;
      if (
        this.peek().type === 'IDENT' &&
        TYPE_NAMES.has(this.peek().value) &&
        this.peek(1).type === 'IDENT'
      ) {
        typeHint = this.advance().value;
      }
      const pName = this.expect('IDENT', undefined, 'parameter name');
      let defaultValue: ExprNode | undefined;
      if (this.match('OP', '=')) {
        defaultValue = this.parseExpression();
      }
      params.push({ name: pName.value, typeHint, defaultValue });
      if (!this.match('COMMA')) break;
    }
    this.expect('RPAREN');
    this.expect('ARROW');

    let body: StmtNode[];
    if (this.check('NEWLINE')) {
      body = this.parseBlock();
    } else {
      const expr = this.parseExpression();
      this.match('NEWLINE');
      body = [{ kind: 'ExprStmt', expr, line: expr.line, col: expr.col }];
    }

    return {
      kind: 'FuncDecl',
      nodeId: this.allocId(),
      name: nameTok.value,
      params,
      body,
      line: nameTok.line,
      col: nameTok.col,
    };
  }

  private parseIfStmt(): IfStmtNode {
    const start = this.expect('KEYWORD', 'if');
    const condition = this.parseExpression();
    let consequent: StmtNode[];
    if (this.check('NEWLINE')) {
      consequent = this.parseBlock();
    } else {
      const expr = this.parseExpression();
      this.match('NEWLINE');
      consequent = [{ kind: 'ExprStmt', expr, line: expr.line, col: expr.col }];
    }

    this.skipNewlines();
    let alternate: StmtNode[] | IfStmtNode | undefined;
    if (this.match('KEYWORD', 'else')) {
      if (this.check('KEYWORD', 'if')) {
        alternate = this.parseIfStmt();
      } else if (this.check('NEWLINE')) {
        alternate = this.parseBlock();
      } else {
        const expr = this.parseExpression();
        this.match('NEWLINE');
        alternate = [{ kind: 'ExprStmt', expr, line: expr.line, col: expr.col }];
      }
    }

    return {
      kind: 'IfStmt',
      nodeId: this.allocId(),
      condition,
      consequent,
      alternate,
      line: start.line,
      col: start.col,
    };
  }

  private parseForStmt(): ForStmtNode {
    const start = this.expect('KEYWORD', 'for');
    // Optional `int` type hint
    if (
      this.peek().type === 'IDENT' &&
      this.peek().value === 'int' &&
      this.peek(1).type === 'IDENT'
    ) {
      this.advance();
    }
    const iter = this.expect('IDENT', undefined, 'loop variable');
    this.expect('OP', '=');
    const startExpr = this.parseExpression();
    this.expect('KEYWORD', 'to');
    const endExpr = this.parseExpression();
    let stepExpr: ExprNode | undefined;
    if (this.match('KEYWORD', 'by')) {
      stepExpr = this.parseExpression();
    }
    const body = this.parseBlock();
    return {
      kind: 'ForStmt',
      nodeId: this.allocId(),
      iterator: iter.value,
      start: startExpr,
      end: endExpr,
      step: stepExpr,
      body,
      line: start.line,
      col: start.col,
    };
  }

  private parseWhileStmt(): WhileStmtNode {
    const start = this.expect('KEYWORD', 'while');
    const condition = this.parseExpression();
    const body = this.parseBlock();
    return {
      kind: 'WhileStmt',
      nodeId: this.allocId(),
      condition,
      body,
      line: start.line,
      col: start.col,
    };
  }

  private parseSwitchStmt(): SwitchStmtNode {
    const start = this.expect('KEYWORD', 'switch');
    let discriminant: ExprNode | undefined;
    if (!this.check('NEWLINE') && !this.check('INDENT') && !this.check('EOF')) {
      discriminant = this.parseExpression();
    }
    this.skipNewlines();
    this.expect('INDENT', undefined, 'switch cases block');
    const cases: SwitchCase[] = [];
    this.skipNewlines();
    while (!this.check('DEDENT') && !this.check('EOF')) {
      let test: ExprNode | undefined;
      if (this.match('ARROW')) {
        // Default branch: `=> ...`
        test = undefined;
      } else {
        test = this.parseExpression();
        this.expect('ARROW');
      }
      let body: StmtNode[];
      if (this.check('NEWLINE')) {
        body = this.parseBlock();
      } else {
        const stmt = this.parseStatement();
        body = [stmt];
      }
      cases.push({ test, body });
      this.skipNewlines();
    }
    if (this.check('DEDENT')) this.advance();
    return {
      kind: 'SwitchStmt',
      nodeId: this.allocId(),
      discriminant,
      cases,
      line: start.line,
      col: start.col,
    };
  }

  // ---------------- Expressions ----------------

  private parseExpression(): ExprNode {
    const cur = this.peek();
    if (cur.type === 'KEYWORD' && cur.value === 'if') {
      const stmt = this.parseIfStmt();
      return { kind: 'IfExpr', stmt, line: cur.line, col: cur.col };
    }
    if (cur.type === 'KEYWORD' && cur.value === 'switch') {
      const stmt = this.parseSwitchStmt();
      return { kind: 'SwitchExpr', stmt, line: cur.line, col: cur.col };
    }
    return this.parseTernary();
  }

  private parseTernary(): ExprNode {
    const cond = this.parseOr();
    if (this.match('QUESTION')) {
      const consequent = this.parseExpression();
      this.expect('COLON');
      const alternate = this.parseExpression();
      return {
        kind: 'TernaryExpr',
        condition: cond,
        consequent,
        alternate,
        line: cond.line,
        col: cond.col,
      };
    }
    return cond;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.match('KEYWORD', 'or')) {
      const right = this.parseAnd();
      left = { kind: 'BinaryExpr', operator: 'or', left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseEquality();
    while (this.match('KEYWORD', 'and')) {
      const right = this.parseEquality();
      left = { kind: 'BinaryExpr', operator: 'and', left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseEquality(): ExprNode {
    let left = this.parseComparison();
    while (this.check('OP', '==') || this.check('OP', '!=')) {
      const op = this.advance().value;
      const right = this.parseComparison();
      left = { kind: 'BinaryExpr', operator: op, left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseComparison(): ExprNode {
    let left = this.parseAdditive();
    while (
      this.check('OP', '<') ||
      this.check('OP', '<=') ||
      this.check('OP', '>') ||
      this.check('OP', '>=')
    ) {
      const op = this.advance().value;
      const right = this.parseAdditive();
      left = { kind: 'BinaryExpr', operator: op, left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (this.check('OP', '+') || this.check('OP', '-')) {
      const op = this.advance().value;
      const right = this.parseMultiplicative();
      left = { kind: 'BinaryExpr', operator: op, left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    while (this.check('OP', '*') || this.check('OP', '/') || this.check('OP', '%')) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = { kind: 'BinaryExpr', operator: op, left, right, line: left.line, col: left.col };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const t = this.peek();
    if (t.type === 'OP' && (t.value === '-' || t.value === '+')) {
      this.advance();
      const argument = this.parseUnary();
      return {
        kind: 'UnaryExpr',
        operator: t.value as '-' | '+',
        argument,
        line: t.line,
        col: t.col,
      };
    }
    if (t.type === 'KEYWORD' && t.value === 'not') {
      this.advance();
      const argument = this.parseUnary();
      return {
        kind: 'UnaryExpr',
        operator: 'not',
        argument,
        line: t.line,
        col: t.col,
      };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): ExprNode {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('DOT')) {
        const propTok = this.peek();
        // Allow IDENT or KEYWORD as property name (e.g. `strategy.long`, `color.new`, `ta.change`)
        if (propTok.type === 'IDENT' || propTok.type === 'KEYWORD') {
          this.advance();
          expr = {
            kind: 'MemberExpr',
            nodeId: this.allocId(),
            object: expr,
            property: propTok.value,
            line: expr.line,
            col: expr.col,
          };
          continue;
        }
        throw new PineCompileError(
          `Expected property name after '.', got '${propTok.value || propTok.type}'`,
          propTok.line,
          propTok.col,
          'parser'
        );
      }

      if (this.match('LPAREN')) {
        const args: CallArg[] = [];
        while (!this.check('RPAREN') && !this.check('EOF')) {
          // Named arg: ident = expr
          if (
            (this.peek(0).type === 'IDENT' || this.peek(0).type === 'KEYWORD') &&
            this.peek(1).type === 'OP' &&
            this.peek(1).value === '='
          ) {
            const nameTok = this.advance();
            this.advance(); // '='
            const value = this.parseExpression();
            args.push({ name: nameTok.value, value });
          } else {
            const value = this.parseExpression();
            args.push({ value });
          }
          if (!this.match('COMMA')) break;
        }
        this.expect('RPAREN');
        expr = {
          kind: 'CallExpr',
          nodeId: this.allocId(),
          callee: expr,
          args,
          line: expr.line,
          col: expr.col,
        };
        continue;
      }

      if (this.match('LBRACKET')) {
        const index = this.parseExpression();
        this.expect('RBRACKET');
        expr = {
          kind: 'IndexExpr',
          nodeId: this.allocId(),
          object: expr,
          index,
          line: expr.line,
          col: expr.col,
        };
        continue;
      }

      break;
    }
    return expr;
  }

  private parsePrimary(): ExprNode {
    const t = this.peek();

    if (t.type === 'NUMBER') {
      this.advance();
      return {
        kind: 'NumberLiteral',
        value: parseFloat(t.value),
        isInt: Boolean(t.isIntLiteral),
        line: t.line,
        col: t.col,
      };
    }

    if (t.type === 'STRING') {
      this.advance();
      return { kind: 'StringLiteral', value: t.value, line: t.line, col: t.col };
    }

    if (t.type === 'COLOR') {
      this.advance();
      return { kind: 'ColorLiteral', value: t.value, line: t.line, col: t.col };
    }

    if (t.type === 'KEYWORD') {
      if (t.value === 'true' || t.value === 'false') {
        this.advance();
        return { kind: 'BoolLiteral', value: t.value === 'true', line: t.line, col: t.col };
      }
      if (t.value === 'na') {
        this.advance();
        // Support both `na` literal AND `na(x)` function call!
        if (this.check('LPAREN')) {
          return { kind: 'Ident', nodeId: this.allocId(), name: 'na', line: t.line, col: t.col };
        }
        return { kind: 'NaLiteral', line: t.line, col: t.col };
      }
    }

    if (t.type === 'IDENT') {
      this.advance();
      return { kind: 'Ident', nodeId: this.allocId(), name: t.value, line: t.line, col: t.col };
    }

    if (this.match('LPAREN')) {
      const inner = this.parseExpression();
      this.expect('RPAREN');
      return inner;
    }

    // Tuple expression: [a, b, c] (used for returning multiple values from user functions)
    if (this.match('LBRACKET')) {
      const elements: ExprNode[] = [];
      while (!this.check('RBRACKET') && !this.check('EOF')) {
        elements.push(this.parseExpression());
        if (!this.match('COMMA')) break;
      }
      this.expect('RBRACKET');
      return { kind: 'TupleExpr', elements, line: t.line, col: t.col };
    }

    throw new PineCompileError(
      `Unexpected token '${t.value || t.type}'`,
      t.line,
      t.col,
      'parser'
    );
  }
}

export function parsePineScript(source: string): ProgramNode {
  const { version, tokens } = tokenizePine(source);
  const parser = new PineParser(tokens);
  return parser.parseProgram(version);
}
