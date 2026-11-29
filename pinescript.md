# OpenTrade Pine Script v5 / v6 Compiler & Runtime Plan

## 1. Goal & Product Vision

Enable TradingView users to bring their own custom indicators and strategies straight into **OpenTrade** with **Pine Script v5 & v6 compatibility** (branded in-app as **OpenScript — Pine v5/v6 Compatible**).

Rather than porting TradingView's entire community library, OpenTrade provides:
1. A fast, zero-dependency, sandboxed **Pine Script v5/v6 compiler & bar-by-bar execution engine** written in TypeScript.
2. First-class integration into **Main Chart overlays**, **Sub-Panes**, **Strategy Tester backtesting**, **Auto-generated Indicator Settings**, and a persistent **My Scripts** library.

---

## 2. Compiler & Runtime Architecture

```
Pine Script Source (//@version=5 | //@version=6)
        │
        ▼
┌───────────────────┐
│  1. Lexer         │  Indentation (INDENT/DEDENT), line continuations,
│  (lexer.ts)       │  comments, //@version, hex colors, operators (:=, =>, ?:)
└─────────┬─────────┘
          ▼
┌───────────────────┐
│  2. Parser → AST  │  Recursive descent + Pratt expression parser:
│  (parser.ts)      │  indicator/strategy, var/varip, tuple destructuring,
│                   │  named args, if/else, for, while, switch, functions, x[n]
└─────────┬─────────┘
          ▼
┌───────────────────┐
│  3. Evaluator /   │  Bar-by-bar execution kernel across Candle[]:
│  Runtime Engine   │  - Series buffers (history referencing x[n])
│  (runtime.ts)     │  - na propagation & nz()
│                   │  - v5 vs v6 semantics (float division, lazy and/or)
│                   │  - Instruction/loop budget guard (prevents freezes)
└─────────┬─────────┘
          ▼
┌───────────────────┐
│  4. Stdlib        │  ta.* (30+ indicators & helpers), math.*, color.*,
│  (stdlib.ts)      │  str.*, input.*, plot / hline / fill / plotshape /
│                   │  bgcolor / barcolor / strategy.*
└─────────┬─────────┘
          ▼
┌───────────────────┐
│  5. Chart &       │  Maps compiled outputs to lightweight-charts series,
│  Backtest Bridge  │  sub-panes, markers, hlines, Settings inputs, and
│                   │  BacktestResult (equity curve, Sharpe/Sortino, trades)
└───────────────────┘
```

### Pine Script v5 vs v6 Semantic Differences Handled
| Feature | Pine Script v5 | Pine Script v6 |
|---|---|---|
| Directive | `//@version=5` | `//@version=6` (default when omitted) |
| Division (`5 / 2`) | Integer truncation (`2`) when both operands are `int` literals/ints; float otherwise | Always float division (`2.5`) |
| Boolean logic (`and`/`or`) | Eager / `na`-tolerant | Lazy short-circuiting (`not na(x) and x > 0` safe) |
| Booleans & `na` | `na` coerces to falsy | Strict boolean (`true`/`false`), `na` coerces cleanly |
| `force_overlay` | Ignored | Supported on `plot` / `plotshape` / `hline` |

---

## 3. Phased Implementation Roadmap

### Phase 1 — Core Pine v5/v6 Compiler, Runtime & Chart Integration *(Implementing Now)*

#### 1.1 Compiler Modules (`opentradewebapp/src/lib/pinescript/`)
* **`types.ts`** — Token types, AST node definitions, `PineCompileError` (with line & column), `PineInputDef`, `PinePlotOutput`, `PineHlineOutput`, `PineFillOutput`, `PineMarkerOutput`, `PineExecutionResult`, and `SavedPineScript`.
* **`lexer.ts`** — Full tokenizer handling:
  - `//@version=5` and `//@version=6`
  - Python-style indentation (`INDENT`, `DEDENT`, `NEWLINE`) with bracket/parenthesis continuation suppression
  - Line-continuation rules (lines indented by non-multiples of 4 or continuing after operators)
  - Numbers (ints, floats, scientific notation), strings (`"..."`, `'...'`), `#RRGGBB` / `#RRGGBBAA` hex color literals
  - Keywords (`if`, `else`, `for`, `to`, `by`, `while`, `switch`, `var`, `varip`, `true`, `false`, `na`, `and`, `or`, `not`, `import`, `export`, `const`, `simple`, `series`, `int`, `float`, `bool`, `string`, `color`)
  - Operators (`=`, `:=`, `+=`, `-=`, `*=`, `/=`, `%=`, `=>`, `==`, `!=`, `<=`, `>=`, `<`, `>`, `?`, `:`, `+`, `-`, `*`, `/`, `%`)
* **`parser.ts`** — Full recursive-descent + operator-precedence parser supporting:
  - `indicator(...)` and `strategy(...)` header declarations
  - Typed & untyped variable declarations (`x = ...`, `float x = ...`, `var int count = 0`, `varip ...`)
  - Reassignment & compound assignment (`x := ...`, `x += 1`)
  - Tuple destructuring (`[macdLine, signalLine, histLine] = ta.macd(...)`)
  - Expression-valued `if / else if / else` and `switch` blocks
  - `for i = start to end [by step]` and `while cond` loops (with safety iteration caps)
  - Single-line and multi-line user-defined functions (`myFunc(src, len) => ...`)
  - Positional & keyword/named function arguments (`plot(ema, title="Fast", color=#2962FF, linewidth=2)`)
  - Member access (`ta.ema`, `color.blue`, `plot.style_histogram`) and history indexing (`close[1]`, `(high - low)[2]`)
* **`stdlib.ts`** — Comprehensive standard library:
  - **Built-in bar series:** `open`, `high`, `low`, `close`, `volume`, `hl2`, `hlc3`, `ohlc4`, `hlcc4`, `time`, `bar_index`, `last_bar_index`, `na`
  - **Core helpers:** `nz(x, rep)`, `na(x)`, `fixnan(x)`, `int(x)`, `float(x)`, `bool(x)`, `string(x)`
  - **`input.*`:** `input()`, `input.int()`, `input.float()`, `input.bool()`, `input.source()`, `input.string()`, `input.color()` — extracts metadata (`title`, `defval`, `minval`, `maxval`, `step`, `options`) and reads runtime overrides from Indicator Settings
  - **`ta.*` (30+ functions):** `sma`, `ema`, `rma`, `wma`, `vwma`, `hma`, `swma`, `linreg`, `rsi`, `macd`, `bb`, `bbw`, `atr`, `tr`, `supertrend`, `stoch`, `cci`, `dmi`, `vwap`, `sar`, `kc`, `mom`, `roc`, `cmo`, `mfi`, `obv`, `stdev`, `variance`, `dev`, `highest`, `lowest`, `highestbars`, `lowestbars`, `pivothigh`, `pivotlow`, `change`, `crossover`, `crossunder`, `cross`, `rising`, `falling`, `cum`, `barssince`, `valuewhen`, `median`, `percentrank`
  - **`math.*`:** `abs`, `max`, `min`, `avg`, `sum`, `round`, `floor`, `ceil`, `sqrt`, `pow`, `log`, `log10`, `exp`, `sign`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `todegrees`, `toradians`, `pi`, `e`, `phi`, `rphi`
  - **`color.*`:** Named colors (`red`, `green`, `blue`, `orange`, `yellow`, `purple`, `aqua`, `teal`, `lime`, `maroon`, `navy`, `olive`, `fuchsia`, `silver`, `gray`, `white`, `black`), `color.new(col, transp)`, `color.rgb(r, g, b, transp)`, `color.from_gradient(...)`
  - **`str.*`:** `tostring`, `format`, `length`, `contains`, `lower`, `upper`, `replace`, `replace_all`
  - **Chart outputs:** `plot()`, `hline()`, `fill()`, `plotshape()`, `plotchar()`, `bgcolor()`, `barcolor()`
  - **Strategy engine:** `strategy.entry()`, `strategy.close()`, `strategy.close_all()`, `strategy.exit()`, `strategy.position_size`, `strategy.position_avg_price`, `strategy.equity`, `strategy.netprofit`, `strategy.closedtrades`
* **`runtime.ts` & `index.ts`** — Bar-by-bar execution engine, per-callsite persistent series state (crucial so multiple `ta.ema(...)` calls or `ta.ema` inside functions keep independent state!), input override resolution, strategy backtest metric aggregation (Net Profit, Win Rate, Profit Factor, Max Drawdown, Sharpe, Sortino, Equity Curve, Trade List, Chart Markers), and clean public API (`compilePineScript`, `executePineScript`, `inspectPineScript`).

#### 1.2 OpenTrade App Integration
* **Types ([trading.ts](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/types/trading.ts)):**
  - Add `'PINE_SCRIPT'` to `IndicatorType`
  - Extend `IndicatorConfig` with optional `pineCode?: string`, `scriptId?: string`, `pineInputs?: Record<string, number | boolean | string>`, `pineVersion?: 5 | 6`
  - Add `SavedPineScript` interface
* **Store ([store.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/lib/store.tsx)):**
  - Persist `savedScripts: SavedPineScript[]` in `localStorage` (pre-seeded with useful v6 indicator & strategy examples)
  - Track `activeScriptId` and live compile diagnostics (`pineCompileError`, `pineScriptMeta`)
  - Actions: `addPineIndicatorFromCode(code, scriptId?)`, `savePineScript(name, code, existingId?)`, `deletePineScript(id)`, `loadPineScriptIntoEditor(script)`, `applyPineScriptToChart()` (auto-detects `indicator()` vs `strategy()`: indicators plot directly on Main Chart or Sub-Pane based on `overlay`, strategies run real compiled backtesting and plot strategy overlays + trade markers!)
  - Update `openIndicatorSourceCode()` so clicking "Source code" on a custom Pine indicator loads its actual editable code (and updates built-in indicator templates to v6).
* **Chart & Sub-Pane Rendering ([TradingChart.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/components/chart/TradingChart.tsx)):**
  - Execute `PINE_SCRIPT` indicators on `paneCandles` (memoized so live ticks stay smooth)
  - Render all `plot()` styles (`line`, `stepline`, `histogram`, `columns`, `area`, `circles`, `cross`, `linebr`), dynamic per-bar colors, `hline()` price lines, `plotshape()`/`plotchar()` markers on the main series, and crosshair legend readouts
  - Support `PINE_SCRIPT` in both **Main Chart** (`overlay=true`) and **SubIndicatorPane** (`overlay=false`)
* **UI Components:**
  - **Pine Editor ([BottomDockPanel.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/components/panels/BottomDockPanel.tsx)):** Upgrade to **OpenScript v6 (Pine v5/v6)** with script selector (built-in templates + saved My Scripts), **New Indicator** / **New Strategy** templates, **Save**, **Add to Chart / Update on Chart**, and live compiler diagnostics console showing exact line/column errors or compiled plot/input summary.
  - **Indicators Modal ([IndicatorsModal.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/components/modals/IndicatorsModal.tsx)):** Add **My Scripts** category showing saved custom Pine indicators & strategies with Add/Edit/Delete actions and a "Create New Pine Script" shortcut.
  - **Indicator Settings Modal ([IndicatorSettingsModal.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/components/modals/IndicatorSettingsModal.tsx)):** Dynamically render auto-discovered `input.int`, `input.float`, `input.bool`, `input.source`, `input.string`, and `input.color` controls for custom Pine indicators — editing them live-recompiles and updates the chart immediately!
  - **About Indicator Modal ([AboutIndicatorModal.tsx](file:///Users/crestlogic/Documents/GitHub/open-trade/opentradewebapp/src/components/modals/AboutIndicatorModal.tsx)):** Handle `PINE_SCRIPT` indicators cleanly with script metadata and "Edit in Pine Editor".

---

### Phase 2 — Collections, Canvas Drawing Objects, UDTs & Alerts *(Future)*
* `array.*`, `matrix.*`, `map.*` collections (including v6 negative indexing)
* User-Defined Types (`type Foo`), methods (`method bar(Foo this) => ...`), enums (`enum`)
* Chart Canvas overlay renderer for `line.new()`, `box.new()`, `label.new()`, `polyline.new()`, and `table.new()`
* `fill()` shaded polygon bands between two plots on canvas overlay
* `alert()` and `alertcondition()` wired into OpenTrade's live alert engine

### Phase 3 — Multi-Timeframe & Pro Editor Experience *(Future)*
* `request.security(symbol, timeframe, expr)` fetching & time-aligning higher/lower timeframe bars from OpenTrade's market data API
* Sandboxed Web Worker execution for zero-jank compilation on 10,000+ bars
* CodeMirror / Monaco editor with Pine Script v5/v6 syntax highlighting, hover docs, and autocomplete
* Import/export `.pine` files and shareable script links
