export type Sprite = {
  rows: readonly string[];
  width: number;
  height: number;
};

function sprite(rows: readonly string[]): Sprite {
  const width = rows[0]?.length ?? 0;
  if (width === 0 || rows.some((row) => row.length !== width)) {
    throw new Error(`Uneven sprite rows: ${rows.map((row) => row.length).join(",")}`);
  }
  return { rows, width, height: rows.length };
}

export const PLAYER = sprite([
  "      ^      ",
  "     /|\\     ",
  "    / | \\    ",
  "   |  |  |   ",
  "  /|__|__|\\  ",
  " / |__|__| \\ ",
  "|__|  |  |__|",
  "    | | |    ",
  "   /|_|_|\\   ",
]);

export const FLAMES_A = sprite(["   v  v  v   ", "    ' ' '    "]);

export const FLAMES_B = sprite(["    v v v    ", "   '  '  '   "]);

export const SCOUT = sprite([
  "   \\^/   ",
  "  /| |\\  ",
  " | | | | ",
  "  \\_-_/  ",
  "   | |   ",
]);

export const RAIDER = sprite([
  "   /^^^\\   ",
  "  /|   |\\  ",
  " | |o o| | ",
  "  \\|___|/  ",
  "   | | |   ",
  "  /|_|_|\\  ",
]);

export const CRUISER = sprite([
  "    /^^^^^\\    ",
  "   /|     |\\   ",
  "  | | === | |  ",
  "  | |o| |o| |  ",
  "   \\|_____|/   ",
  "    | | | |    ",
  "   /|_|_|_|\\   ",
]);

export const ASTEROID = sprite([
  "  .--.  ",
  " /    \\ ",
  "|  ..  |",
  " \\.__./ ",
]);

export const MISSILE = sprite([" ^ ", "|||", "|||", " : "]);

export const BOLT = sprite([" : ", "| |", "| |", " v "]);

export const EXPLOSIONS = [
  sprite([
    "         ",
    "    *    ",
    "   *+*   ",
    "    *    ",
    "         ",
  ]),
  sprite([
    "    |    ",
    "  \\ * /  ",
    " -- * -- ",
    "  / * \\  ",
    "    |    ",
  ]),
  sprite([
    "* \\ | / *",
    " \\ \\ / / ",
    " -- * -- ",
    " / / \\ \\ ",
    "* / | \\ *",
  ]),
  sprite([
    ".       .",
    "   . .   ",
    " .     . ",
    "   . .   ",
    ".       .",
  ]),
];

const GLYPHS: Record<string, readonly string[]> = {
  S: [" ### ", "#    ", " ### ", "    #", " ### "],
  P: ["###  ", "#  # ", "###  ", "#    ", "#    "],
  A: [" ### ", "#   #", "#####", "#   #", "#   #"],
  C: [" ### ", "#    ", "#    ", "#    ", " ### "],
  E: ["#####", "#    ", "###  ", "#    ", "#####"],
  X: ["#   #", " # # ", "  #  ", " # # ", "#   #"],
  G: [" ### ", "#    ", "# ## ", "#   #", " ### "],
  M: ["#   #", "## ##", "# # #", "#   #", "#   #"],
  O: [" ### ", "#   #", "#   #", "#   #", " ### "],
  V: ["#   #", "#   #", "#   #", " # # ", "  #  "],
  R: ["###  ", "#  # ", "###  ", "# #  ", "#  # "],
};

function banner(text: string): string[] {
  const rows = ["", "", "", "", ""];
  let gap = false;
  for (const ch of text) {
    if (ch === " ") {
      for (let r = 0; r < rows.length; r++) rows[r] += "  ";
      gap = false;
      continue;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error(`Missing banner glyph: ${ch}`);
    if (gap) {
      for (let r = 0; r < rows.length; r++) rows[r] += " ";
    }
    for (let r = 0; r < rows.length; r++) rows[r] += glyph[r];
    gap = true;
  }
  return rows;
}

export const TITLE = banner("SPACEEX");
export const GAME_OVER = banner("GAME OVER");

export const HINT = "ARROWS / DRAG TO FLY    SPACE / HOLD TO FIRE";
export const RESTART_HINT = "PRESS SPACE";

if (TITLE.some((row) => row.length !== 41)) {
  throw new Error(`SPACEEX banner must be 41 columns, got ${TITLE[0]?.length}`);
}

if (GAME_OVER.some((row) => row.length !== 48)) {
  throw new Error(`GAME OVER banner must be 48 columns, got ${GAME_OVER[0]?.length}`);
}

export function playerRows(tick: number): readonly string[] {
  const flames = tick % 2 === 0 ? FLAMES_A.rows : FLAMES_B.rows;
  return [...PLAYER.rows, ...flames];
}

export function withDamage(
  rows: readonly string[],
  marks: readonly (readonly [number, number])[],
  hp: number,
  maxHp: number,
): string[] {
  const lost = maxHp - hp;
  if (lost <= 0) return [...rows];
  const chars = rows.map((row) => row.split(""));
  for (let i = 0; i < lost && i < marks.length; i++) {
    const [r, c] = marks[i];
    const cell = chars[r]?.[c];
    if (!cell || cell === " ") continue;
    chars[r][c] = lost - i >= 2 ? "#" : "x";
  }
  return chars.map((row) => row.join(""));
}
