import { PineCompileError, PineVersion, Token } from './types';

const KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'to',
  'by',
  'while',
  'switch',
  'var',
  'varip',
  'true',
  'false',
  'na',
  'and',
  'or',
  'not',
  'break',
  'continue',
  'const',
  'simple',
  'series',
  'export',
  'import',
]);

const CONTINUATION_ENDING_OPS = new Set([
  '+',
  '-',
  '*',
  '/',
  '%',
  '=',
  ':=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '==',
  '!=',
  '<',
  '>',
  '<=',
  '>=',
  '?',
  ':',
  'and',
  'or',
]);

const CONTINUATION_STARTING_OPS = new Set([
  '?',
  ':',
  'and',
  'or',
  '+',
  '-',
  '*',
  '/',
  '%',
  '==',
  '!=',
  '<',
  '>',
  '<=',
  '>=',
]);

export interface LexResult {
  version: PineVersion;
  tokens: Token[];
}

function isIdentStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isHexDigit(ch: string): boolean {
  return (
    isDigit(ch) ||
    (ch >= 'a' && ch <= 'f') ||
    (ch >= 'A' && ch <= 'F')
  );
}

export function tokenizePine(source: string): LexResult {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  let version: PineVersion = 6;
  for (const raw of lines) {
    const m = raw.match(/^\s*\/\/\s*@version\s*=\s*(\d+)/);
    if (m) {
      const v = parseInt(m[1], 10);
      version = v <= 5 ? 5 : 6;
      break;
    }
  }

  const tokens: Token[] = [];
  const indentStack: number[] = [0];
  let parenDepth = 0;
  let bracketDepth = 0;

  const lastMeaningfulToken = (): Token | undefined => {
    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (t.type !== 'NEWLINE' && t.type !== 'INDENT' && t.type !== 'DEDENT') {
        return t;
      }
    }
    return undefined;
  };

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineNum = lineIdx + 1;
    const rawLine = lines[lineIdx];

    // Measure leading indentation (tabs count as 4 spaces)
    let pos = 0;
    let indent = 0;
    while (pos < rawLine.length) {
      const ch = rawLine[pos];
      if (ch === ' ') {
        indent += 1;
        pos += 1;
      } else if (ch === '\t') {
        indent += 4;
        pos += 1;
      } else {
        break;
      }
    }

    // Skip empty or comment-only lines
    if (pos >= rawLine.length) continue;
    if (rawLine[pos] === '/' && rawLine[pos + 1] === '/') continue;

    // Peek first token on this line to detect continuation lines (e.g. starting with `?` or `:` or `and`)
    let startsWithContinuation = false;
    const chFirst = rawLine[pos];
    if (chFirst === '?' || chFirst === ':' || chFirst === '.') {
      startsWithContinuation = true;
    } else if (rawLine.startsWith('and', pos) && !isIdentPart(rawLine[pos + 3] ?? '')) {
      startsWithContinuation = true;
    } else if (rawLine.startsWith('or', pos) && !isIdentPart(rawLine[pos + 2] ?? '')) {
      startsWithContinuation = true;
    }

    const prevTok = lastMeaningfulToken();
    const prevForcesContinuation =
      prevTok !== undefined &&
      (prevTok.type === 'COMMA' ||
        prevTok.type === 'QUESTION' ||
        prevTok.type === 'COLON' ||
        (prevTok.type === 'OP' && CONTINUATION_ENDING_OPS.has(prevTok.value)) ||
        (prevTok.type === 'KEYWORD' && CONTINUATION_ENDING_OPS.has(prevTok.value)));

    const insideDelims = parenDepth > 0 || bracketDepth > 0;

    // Handle indentation changes only at top of logical statements
    if (!insideDelims && !prevForcesContinuation && !startsWithContinuation) {
      // Emit NEWLINE before indent/dedent if we already have tokens on a prior line
      if (
        tokens.length > 0 &&
        tokens[tokens.length - 1].type !== 'NEWLINE' &&
        tokens[tokens.length - 1].type !== 'INDENT' &&
        tokens[tokens.length - 1].type !== 'DEDENT'
      ) {
        tokens.push({ type: 'NEWLINE', value: '\n', line: lineNum, col: 1 });
      }

      const currentIndent = indentStack[indentStack.length - 1];
      if (indent > currentIndent) {
        // Pine Script line-continuation rule:
        // If previous line did NOT open a block (`=>`, `else`, `if`, `for`, `while`, `switch`)
        // and indent delta is not a multiple of 4 (e.g., 1, 2, 3 spaces), treat as continuation.
        const prevEndsBlockHeader =
          prevTok !== undefined &&
          (prevTok.type === 'ARROW' ||
            (prevTok.type === 'KEYWORD' &&
              (prevTok.value === 'else' || prevTok.value === 'switch')) ||
            // Heuristic: if line had an `if`, `for`, `while`, `switch` header, it starts a block
            lineHadBlockHeader(tokens));

        if (prevEndsBlockHeader) {
          indentStack.push(indent);
          tokens.push({ type: 'INDENT', value: '', line: lineNum, col: 1 });
        } else {
          // Treat as expression continuation: pop the NEWLINE we just pushed
          if (tokens.length > 0 && tokens[tokens.length - 1].type === 'NEWLINE') {
            tokens.pop();
          }
        }
      } else if (indent < currentIndent) {
        while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          tokens.push({ type: 'DEDENT', value: '', line: lineNum, col: 1 });
        }
      }
    } else if (!insideDelims && startsWithContinuation) {
      // Continuation line: remove trailing NEWLINE if present
      if (tokens.length > 0 && tokens[tokens.length - 1].type === 'NEWLINE') {
        tokens.pop();
      }
    }

    // Tokenize the line contents
    while (pos < rawLine.length) {
      const ch = rawLine[pos];
      const col = pos + 1;

      if (ch === ' ' || ch === '\t') {
        pos++;
        continue;
      }

      // Line comment
      if (ch === '/' && rawLine[pos + 1] === '/') {
        break;
      }

      // Hex color literal: #RGB, #RRGGBB, #RRGGBBAA
      if (ch === '#') {
        let end = pos + 1;
        while (end < rawLine.length && isHexDigit(rawLine[end])) {
          end++;
        }
        const hex = rawLine.slice(pos, end);
        if (hex.length === 4 || hex.length === 7 || hex.length === 9) {
          tokens.push({ type: 'COLOR', value: hex, line: lineNum, col });
          pos = end;
          continue;
        }
        throw new PineCompileError(`Invalid color literal '${hex}'`, lineNum, col, 'lexer');
      }

      // Strings
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let end = pos + 1;
        let out = '';
        let closed = false;
        while (end < rawLine.length) {
          const c = rawLine[end];
          if (c === '\\' && end + 1 < rawLine.length) {
            const nxt = rawLine[end + 1];
            if (nxt === 'n') out += '\n';
            else if (nxt === 't') out += '\t';
            else if (nxt === 'r') out += '\r';
            else out += nxt;
            end += 2;
            continue;
          }
          if (c === quote) {
            closed = true;
            end++;
            break;
          }
          out += c;
          end++;
        }
        if (!closed) {
          throw new PineCompileError('Unterminated string literal', lineNum, col, 'lexer');
        }
        tokens.push({ type: 'STRING', value: out, line: lineNum, col });
        pos = end;
        continue;
      }

      // Numbers (including .5, 1.25, 1e-4)
      if (isDigit(ch) || (ch === '.' && isDigit(rawLine[pos + 1] ?? ''))) {
        let end = pos;
        let hasDot = false;
        let hasExp = false;
        while (end < rawLine.length) {
          const c = rawLine[end];
          if (isDigit(c)) {
            end++;
          } else if (c === '.' && !hasDot && !hasExp) {
            hasDot = true;
            end++;
          } else if ((c === 'e' || c === 'E') && !hasExp) {
            hasExp = true;
            end++;
            if (rawLine[end] === '+' || rawLine[end] === '-') end++;
          } else {
            break;
          }
        }
        const text = rawLine.slice(pos, end);
        tokens.push({
          type: 'NUMBER',
          value: text,
          line: lineNum,
          col,
          isIntLiteral: !hasDot && !hasExp,
        });
        pos = end;
        continue;
      }

      // Identifiers & Keywords
      if (isIdentStart(ch)) {
        let end = pos + 1;
        while (end < rawLine.length && isIdentPart(rawLine[end])) {
          end++;
        }
        const word = rawLine.slice(pos, end);
        if (KEYWORDS.has(word)) {
          tokens.push({ type: 'KEYWORD', value: word, line: lineNum, col });
        } else {
          tokens.push({ type: 'IDENT', value: word, line: lineNum, col });
        }
        pos = end;
        continue;
      }

      // Two-character operators
      const two = rawLine.slice(pos, pos + 2);
      if (two === '=>') {
        tokens.push({ type: 'ARROW', value: '=>', line: lineNum, col });
        pos += 2;
        continue;
      }
      if (
        two === ':=' ||
        two === '==' ||
        two === '!=' ||
        two === '<=' ||
        two === '>=' ||
        two === '+=' ||
        two === '-=' ||
        two === '*=' ||
        two === '/=' ||
        two === '%='
      ) {
        tokens.push({ type: 'OP', value: two, line: lineNum, col });
        pos += 2;
        continue;
      }

      // Single-character delimiters & operators
      if (ch === '(') {
        parenDepth++;
        tokens.push({ type: 'LPAREN', value: '(', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'RPAREN', value: ')', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === '[') {
        bracketDepth++;
        tokens.push({ type: 'LBRACKET', value: '[', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === ']') {
        bracketDepth = Math.max(0, bracketDepth - 1);
        tokens.push({ type: 'RBRACKET', value: ']', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'COMMA', value: ',', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === '.') {
        tokens.push({ type: 'DOT', value: '.', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === '?') {
        tokens.push({ type: 'QUESTION', value: '?', line: lineNum, col });
        pos++;
        continue;
      }
      if (ch === ':') {
        tokens.push({ type: 'COLON', value: ':', line: lineNum, col });
        pos++;
        continue;
      }
      if (
        ch === '+' ||
        ch === '-' ||
        ch === '*' ||
        ch === '/' ||
        ch === '%' ||
        ch === '=' ||
        ch === '<' ||
        ch === '>'
      ) {
        tokens.push({ type: 'OP', value: ch, line: lineNum, col });
        pos++;
        continue;
      }

      throw new PineCompileError(`Unexpected character '${ch}'`, lineNum, col, 'lexer');
    }
  }

  // Emit final NEWLINE and close any remaining INDENT blocks
  const lastLine = lines.length;
  if (
    tokens.length > 0 &&
    tokens[tokens.length - 1].type !== 'NEWLINE' &&
    tokens[tokens.length - 1].type !== 'DEDENT'
  ) {
    tokens.push({ type: 'NEWLINE', value: '\n', line: lastLine, col: 1 });
  }
  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', value: '', line: lastLine, col: 1 });
  }
  tokens.push({ type: 'EOF', value: '', line: lastLine, col: 1 });

  return { version, tokens };
}

/**
 * Checks whether the immediately preceding logical line started or contained a block header
 * (if, else, for, while, switch, or function/case arrow =>).
 */
function lineHadBlockHeader(tokens: Token[]): boolean {
  // Walk back past trailing NEWLINE
  let i = tokens.length - 1;
  while (i >= 0 && tokens[i].type === 'NEWLINE') i--;
  if (i < 0) return false;

  // Walk back to start of that line
  let foundHeader = false;
  while (i >= 0 && tokens[i].type !== 'NEWLINE' && tokens[i].type !== 'INDENT' && tokens[i].type !== 'DEDENT') {
    const t = tokens[i];
    if (
      t.type === 'ARROW' ||
      (t.type === 'KEYWORD' &&
        (t.value === 'if' ||
          t.value === 'else' ||
          t.value === 'for' ||
          t.value === 'while' ||
          t.value === 'switch'))
    ) {
      foundHeader = true;
      break;
    }
    i--;
  }
  return foundHeader;
}

// Keep CONTINUATION_STARTING_OPS exported for potential diagnostics/tests
export { CONTINUATION_STARTING_OPS };
