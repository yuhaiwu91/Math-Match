import { useEffect, useMemo, useReducer } from "react";

const ROWS = 12;
const COLS = 8;
const INITIAL_FILLED_ROWS = 4;
const ROUND_DURATION = 20;
const TARGET_PICK_MIN = 2;
const TARGET_PICK_MAX = 4;
const BEST_SCORE_KEY = "bela_math_match_best_scores_v1";

const MODE_META = {
  classic: {
    title: "Classic Mode",
    subtitle: "Every successful match adds one new row."
  },
  time: {
    title: "Time Mode",
    subtitle: "Beat the countdown. Timeout adds one row and awards no points."
  }
};

const TILE_TONES = [
  "from-rose-200 to-rose-300 border-rose-400 text-rose-900",
  "from-orange-200 to-orange-300 border-orange-400 text-orange-900",
  "from-amber-200 to-amber-300 border-amber-400 text-amber-900",
  "from-lime-200 to-lime-300 border-lime-400 text-lime-900",
  "from-emerald-200 to-emerald-300 border-emerald-400 text-emerald-900",
  "from-teal-200 to-teal-300 border-teal-400 text-teal-900",
  "from-sky-200 to-sky-300 border-sky-400 text-sky-900",
  "from-indigo-200 to-indigo-300 border-indigo-400 text-indigo-900",
  "from-violet-200 to-violet-300 border-violet-400 text-violet-900"
];

function readBestScores() {
  if (typeof window === "undefined") {
    return { classic: 0, time: 0 };
  }

  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    if (!raw) {
      return { classic: 0, time: 0 };
    }

    const parsed = JSON.parse(raw);
    return {
      classic: Number.isFinite(parsed?.classic) ? Math.max(0, parsed.classic) : 0,
      time: Number.isFinite(parsed?.time) ? Math.max(0, parsed.time) : 0
    };
  } catch {
    return { classic: 0, time: 0 };
  }
}

function writeBestScores(bestScores) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(BEST_SCORE_KEY, JSON.stringify(bestScores));
}

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomValue() {
  return 1 + Math.floor(Math.random() * 9);
}

function generateRow(nextId) {
  let id = nextId;
  const row = Array.from({ length: COLS }, () => {
    const block = { id: `n${id}`, value: randomValue() };
    id += 1;
    return block;
  });

  return { row, nextId: id };
}

function seedBoard(nextId) {
  const board = createEmptyBoard();
  let id = nextId;

  for (let row = ROWS - INITIAL_FILLED_ROWS; row < ROWS; row += 1) {
    const generated = generateRow(id);
    board[row] = generated.row;
    id = generated.nextId;
  }

  return { board, nextId: id };
}

function flattenBlocks(board) {
  return board.flat().filter(Boolean);
}

function getSelectedSum(board, selectedIds) {
  if (!selectedIds.length) {
    return 0;
  }

  const selectedSet = new Set(selectedIds);
  let sum = 0;

  for (const row of board) {
    for (const cell of row) {
      if (cell && selectedSet.has(cell.id)) {
        sum += cell.value;
      }
    }
  }

  return sum;
}

function clearAndApplyGravity(board, selectedIds) {
  const selectedSet = new Set(selectedIds);
  const trimmed = board.map((row) =>
    row.map((cell) => (cell && selectedSet.has(cell.id) ? null : cell))
  );

  const settled = createEmptyBoard();

  for (let col = 0; col < COLS; col += 1) {
    const stack = [];
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const cell = trimmed[row][col];
      if (cell) {
        stack.push(cell);
      }
    }

    for (let row = ROWS - 1, idx = 0; row >= 0; row -= 1, idx += 1) {
      settled[row][col] = stack[idx] ?? null;
    }
  }

  return settled;
}

function canPushRow(board) {
  return board[0].every((cell) => !cell);
}

function pushRow(board, nextId) {
  if (!canPushRow(board)) {
    return { board, nextId, overflow: true };
  }

  const generated = generateRow(nextId);
  return {
    board: [...board.slice(1), generated.row],
    nextId: generated.nextId,
    overflow: false
  };
}

function pickTarget(board) {
  const blocks = flattenBlocks(board);
  if (!blocks.length) {
    return null;
  }

  const minPick = blocks.length === 1 ? 1 : TARGET_PICK_MIN;
  const maxPick = Math.min(TARGET_PICK_MAX, blocks.length);
  const pickCount = minPick + Math.floor(Math.random() * (maxPick - minPick + 1));

  const shuffled = [...blocks];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, pickCount).reduce((sum, block) => sum + block.value, 0);
}

function ensureTarget(board, nextId) {
  let workingBoard = board;
  let workingId = nextId;
  let target = pickTarget(workingBoard);

  if (target !== null) {
    return { board: workingBoard, nextId: workingId, target, overflow: false };
  }

  const pushed = pushRow(workingBoard, workingId);
  if (pushed.overflow) {
    return { board: workingBoard, nextId: workingId, target: 0, overflow: true };
  }

  workingBoard = pushed.board;
  workingId = pushed.nextId;
  target = pickTarget(workingBoard) ?? 0;

  return { board: workingBoard, nextId: workingId, target, overflow: false };
}

function updateBestScores(bestScores, mode, score) {
  if (score <= bestScores[mode]) {
    return bestScores;
  }

  return {
    ...bestScores,
    [mode]: score
  };
}

function createRun(mode, bestScores) {
  const seeded = seedBoard(1);
  const ensured = ensureTarget(seeded.board, seeded.nextId);

  return {
    mode,
    board: ensured.board,
    nextId: ensured.nextId,
    target: ensured.target,
    selectedIds: [],
    score: 0,
    bestScores,
    gameOver: ensured.overflow,
    roundTimeLeft: ROUND_DURATION,
    lastEvent:
      mode === "classic"
        ? "Pick any tiles. Hit the target sum. Each success adds a new row."
        : "Beat the timer. Timeout adds a row and gives no points."
  };
}

function resolveSuccess(state) {
  let board = clearAndApplyGravity(state.board, state.selectedIds);
  let nextId = state.nextId;
  let target = state.target;
  let gameOver = false;

  const points = state.target * state.selectedIds.length;
  const score = state.score + points;
  const bestScores = updateBestScores(state.bestScores, state.mode, score);

  if (state.mode === "classic") {
    const pushed = pushRow(board, nextId);
    if (pushed.overflow) {
      gameOver = true;
    } else {
      board = pushed.board;
      nextId = pushed.nextId;
    }
  }

  if (!gameOver) {
    const ensured = ensureTarget(board, nextId);
    if (ensured.overflow) {
      gameOver = true;
    } else {
      board = ensured.board;
      nextId = ensured.nextId;
      target = ensured.target;
    }
  }

  return {
    ...state,
    board,
    nextId,
    target,
    selectedIds: [],
    score,
    bestScores,
    gameOver,
    roundTimeLeft: state.mode === "time" ? ROUND_DURATION : state.roundTimeLeft,
    lastEvent: gameOver ? "Blocks reached the top. Game over." : `Perfect match! +${points} points`
  };
}

function resolveTimeout(state) {
  let board = state.board;
  let nextId = state.nextId;
  let target = state.target;
  let gameOver = false;

  const pushed = pushRow(board, nextId);
  if (pushed.overflow) {
    gameOver = true;
  } else {
    board = pushed.board;
    nextId = pushed.nextId;
  }

  if (!gameOver) {
    const ensured = ensureTarget(board, nextId);
    if (ensured.overflow) {
      gameOver = true;
    } else {
      board = ensured.board;
      nextId = ensured.nextId;
      target = ensured.target;
    }
  }

  return {
    ...state,
    board,
    nextId,
    target,
    selectedIds: [],
    gameOver,
    roundTimeLeft: ROUND_DURATION,
    lastEvent: gameOver ? "Blocks reached the top. Game over." : "Time up. New row added, no points."
  };
}

function gameReducer(state, action) {
  switch (action.type) {
    case "TOGGLE_TILE": {
      if (state.gameOver) {
        return state;
      }

      const selectedSet = new Set(state.selectedIds);
      if (selectedSet.has(action.id)) {
        selectedSet.delete(action.id);
      } else {
        selectedSet.add(action.id);
      }

      const selectedIds = [...selectedSet];
      const sum = getSelectedSum(state.board, selectedIds);

      if (sum === state.target && selectedIds.length > 0) {
        return resolveSuccess({ ...state, selectedIds });
      }

      return {
        ...state,
        selectedIds,
        lastEvent:
          sum > state.target
            ? "Sum exceeded target. Deselect one or more tiles."
            : state.lastEvent
      };
    }

    case "CLEAR_SELECTION":
      return {
        ...state,
        selectedIds: []
      };

    case "TICK":
      if (state.mode !== "time" || state.gameOver) {
        return state;
      }

      if (state.roundTimeLeft <= 1) {
        return resolveTimeout(state);
      }

      return {
        ...state,
        roundTimeLeft: state.roundTimeLeft - 1
      };

    case "RESTART": {
      const bestScores = updateBestScores(state.bestScores, state.mode, state.score);
      return createRun(state.mode, bestScores);
    }

    case "SET_MODE": {
      if (action.mode === state.mode) {
        return state;
      }

      const bestScores = updateBestScores(state.bestScores, state.mode, state.score);
      return createRun(action.mode, bestScores);
    }

    default:
      return state;
  }
}

function initState() {
  return createRun("classic", readBestScores());
}

function valueTone(value) {
  return TILE_TONES[(value - 1) % TILE_TONES.length];
}

export default function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, initState);

  useEffect(() => {
    writeBestScores(state.bestScores);
  }, [state.bestScores]);

  useEffect(() => {
    if (state.mode !== "time" || state.gameOver) {
      return undefined;
    }

    const timer = setInterval(() => {
      dispatch({ type: "TICK" });
    }, 1000);

    return () => clearInterval(timer);
  }, [state.mode, state.gameOver]);

  const selectedIdsSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds]);
  const selectedSum = useMemo(
    () => getSelectedSum(state.board, state.selectedIds),
    [state.board, state.selectedIds]
  );
  const selectedTooHigh = selectedSum > state.target;
  const timerPercent = Math.max(0, (state.roundTimeLeft / ROUND_DURATION) * 100);
  const timerTone =
    timerPercent > 60 ? "bg-emerald-400" : timerPercent > 30 ? "bg-amber-400" : "bg-rose-500";

  return (
    <main className="relative min-h-screen overflow-hidden p-4 text-ink md:p-8">
      <div className="pointer-events-none absolute -left-12 top-6 h-64 w-64 rounded-full bg-[#ffd39d]/35 blur-3xl" />
      <div className="pointer-events-none absolute -right-8 top-24 h-72 w-72 rounded-full bg-[#7fd4c4]/30 blur-3xl" />

      <div className="relative mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-3xl border border-white/70 bg-white/80 p-4 shadow-board backdrop-blur md:p-6">
          <header className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Puzzle Arcade
            </p>
            <h1 className="text-2xl font-bold leading-tight text-slate-900 md:text-4xl">
              {"Bela's Math Match (\u6570\u5b57\u6d88\u9664)"}
            </h1>
            <p className="text-sm text-slate-700 md:text-base">{MODE_META[state.mode].subtitle}</p>
          </header>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Target</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">{state.target}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Selected Sum</p>
              <p
                className={`mt-1 text-3xl font-bold ${
                  selectedTooHigh ? "text-rose-600" : "text-cyan-700"
                }`}
              >
                {selectedSum}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Selected Tiles</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">{state.selectedIds.length}</p>
            </div>
          </div>

          <div className="relative mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/85 p-2 shadow-inner md:p-3">
            <div
              className="grid gap-1.5 sm:gap-2"
              style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
            >
              {state.board.map((row, rowIndex) =>
                row.map((cell, colIndex) => {
                  const cellKey = `${rowIndex}-${colIndex}`;
                  if (!cell) {
                    return (
                      <div
                        key={cellKey}
                        className="aspect-square rounded-lg border border-dashed border-slate-300/80 bg-white/55"
                      />
                    );
                  }

                  const isSelected = selectedIdsSet.has(cell.id);
                  const selectedStyle = selectedTooHigh
                    ? "border-rose-500 bg-gradient-to-br from-rose-300 to-rose-400 text-rose-950 ring-2 ring-rose-300"
                    : "border-cyan-500 bg-gradient-to-br from-cyan-200 to-cyan-300 text-cyan-900 ring-2 ring-cyan-300";
                  const idleStyle = `bg-gradient-to-br ${valueTone(
                    cell.value
                  )} hover:-translate-y-0.5 hover:brightness-105`;

                  return (
                    <button
                      key={cellKey}
                      type="button"
                      onClick={() => dispatch({ type: "TOGGLE_TILE", id: cell.id })}
                      className={`aspect-square rounded-xl border text-lg font-bold shadow-tile transition active:scale-95 md:text-xl ${
                        isSelected ? selectedStyle : idleStyle
                      }`}
                      aria-label={`Select number ${cell.value}`}
                    >
                      {cell.value}
                    </button>
                  );
                })
              )}
            </div>

            {state.gameOver && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-slate-950/82 p-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
                  Game Over
                </p>
                <h2 className="mt-2 text-3xl font-bold text-white">Final Score: {state.score}</h2>
                <button
                  type="button"
                  onClick={() => dispatch({ type: "RESTART" })}
                  className="mt-5 rounded-xl bg-signal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => dispatch({ type: "CLEAR_SELECTION" })}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: "RESTART" })}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Restart
            </button>
            <p className="self-center text-sm text-slate-600">{state.lastEvent}</p>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-3xl border border-white/70 bg-white/80 p-4 shadow-board backdrop-blur md:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Mode</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {Object.entries(MODE_META).map(([modeKey, modeData]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => dispatch({ type: "SET_MODE", mode: modeKey })}
                  className={`rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                    state.mode === modeKey
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <span className="block">{modeData.title}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/70 bg-white/80 p-4 shadow-board backdrop-blur md:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Scoreboard</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase text-slate-500">Score</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{state.score}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase text-slate-500">Best</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{state.bestScores[state.mode]}</p>
              </div>
            </div>
          </div>

          {state.mode === "time" && (
            <div className="rounded-3xl border border-white/70 bg-white/80 p-4 shadow-board backdrop-blur md:p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Countdown
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{state.roundTimeLeft}s</p>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${timerTone}`}
                  style={{ width: `${timerPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-white/70 bg-white/80 p-4 shadow-board backdrop-blur md:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Rules</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li>Click any numbers in the grid. Adjacency is not required.</li>
              <li>When selected sum equals target, those tiles are removed.</li>
              <li>If blocks touch the top row when a new row is needed, game over.</li>
              <li>Classic: each successful round adds one new row from the bottom.</li>
              <li>Time: beat the timer, or lose the round and gain a new row.</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
