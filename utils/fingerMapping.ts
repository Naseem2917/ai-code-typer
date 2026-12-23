/**
 * Unified Keyboard Geometry & Finger Mapping System
 *
 * Single source of truth for:
 *  - CSS Grid Keyboard layout (60 sub-units wide x 5 rows = 15u standard ANSI QWERTY)
 *  - Articulated SVG Virtual Hands viewBox (1000 x 340) exact key centers
 *  - Opposite-hand Shift mapping for uppercase letters & coding symbols
 *  - Mobile FingerHintPill descriptions
 */

export type Hand = 'left' | 'right';
export type Finger = 'pinky' | 'ring' | 'middle' | 'index' | 'thumb';
export type FingerId = `${Hand}-${Finger}`;

export interface KeyDef {
  /** Canonical unshifted key ID matching DOM/SVG coordinate lookup */
  id: string;
  /** Primary bottom-left / center label */
  label: string;
  /** Optional shifted top-left label for dual-legend keys */
  shiftLabel?: string;
  /** Row index (0 = number row, 1 = top, 2 = home, 3 = bottom, 4 = space) */
  row: 0 | 1 | 2 | 3 | 4;
  /** 1-indexed CSS Grid start column (out of 60 total sub-columns) */
  colStart: number;
  /** CSS Grid column span (1u = 4 sub-columns) */
  colSpan: number;
  /** Normalized SVG center X inside viewBox 0..1000 */
  cx: number;
  /** Normalized SVG center Y inside viewBox 0..340 */
  cy: number;
  /** Primary finger responsible for pressing this key */
  fingerId: FingerId;
  /** Home-row tactile bump indicator (f / j) */
  bump?: boolean;
}

export interface KeyTarget {
  /** Canonical unshifted key ID (matches KeyDef.id) */
  keyId: string;
  /** Exact key center in SVG viewBox coordinates */
  cx: number;
  cy: number;
  /** Finger pressing the main key */
  fingerId: FingerId;
  /** Human-readable finger name */
  fingerLabel: string;
  /** Opposite-hand Shift pinky finger (null when unshifted) */
  shiftFingerId: 'left-pinky' | 'right-pinky' | null;
  /** Canonical Shift key ID ('ShiftLeft' | 'ShiftRight' | null) */
  shiftKeyId: 'ShiftLeft' | 'ShiftRight' | null;
  /** Shift key center in SVG viewBox coordinates */
  shiftCoords: { cx: number; cy: number } | null;
  /** True for uppercase letters and shifted coding symbols */
  needsShift: boolean;
  /** Display label for the character (e.g. 'Enter', 'Tab', 'Space', '{') */
  displayChar: string;
  row: 0 | 1 | 2 | 3 | 4;
}

// Shared SVG & Grid coordinate constants
export const KB_VIEWBOX_W = 1000;
export const KB_VIEWBOX_H = 340;
export const KB_GRID_COLS = 60; // 15 key units * 4 sub-units
export const KB_PAD_X = 14;
export const KB_PAD_Y = 12;
export const KB_ROW_GAP = 6;
export const KB_KEY_AREA_W = KB_VIEWBOX_W - KB_PAD_X * 2;
export const KB_KEY_AREA_H = KB_VIEWBOX_H - KB_PAD_Y * 2;
export const KB_ROW_H = (KB_KEY_AREA_H - KB_ROW_GAP * 4) / 5;

const FINGER_LABELS: Record<FingerId, string> = {
  'left-pinky': 'Left pinky',
  'left-ring': 'Left ring',
  'left-middle': 'Left middle',
  'left-index': 'Left index',
  'left-thumb': 'Left thumb',
  'right-thumb': 'Right thumb',
  'right-index': 'Right index',
  'right-middle': 'Right middle',
  'right-ring': 'Right ring',
  'right-pinky': 'Right pinky',
};

type RawKey = [
  id: string,
  label: string,
  shiftLabel: string | undefined,
  colUnits: number,
  fingerId: FingerId,
  bump?: boolean
];

// Standard 15.0u ANSI QWERTY rows (each row sums to exactly 15.0 units = 60 sub-columns)
const RAW_ROWS: RawKey[][] = [
  // Row 0: Number row (sum = 15.0u)
  [
    ['`', '`', '~', 1, 'left-pinky'],
    ['1', '1', '!', 1, 'left-pinky'],
    ['2', '2', '@', 1, 'left-ring'],
    ['3', '3', '#', 1, 'left-middle'],
    ['4', '4', '$', 1, 'left-index'],
    ['5', '5', '%', 1, 'left-index'],
    ['6', '6', '^', 1, 'right-index'],
    ['7', '7', '&', 1, 'right-index'],
    ['8', '8', '*', 1, 'right-middle'],
    ['9', '9', '(', 1, 'right-ring'],
    ['0', '0', ')', 1, 'right-pinky'],
    ['-', '-', '_', 1, 'right-pinky'],
    ['=', '=', '+', 1, 'right-pinky'],
    ['Backspace', '⌫', undefined, 2, 'right-pinky'],
  ],
  // Row 1: Top alpha row (sum = 15.0u)
  [
    ['Tab', 'Tab', undefined, 1.5, 'left-pinky'],
    ['q', 'q', undefined, 1, 'left-pinky'],
    ['w', 'w', undefined, 1, 'left-ring'],
    ['e', 'e', undefined, 1, 'left-middle'],
    ['r', 'r', undefined, 1, 'left-index'],
    ['t', 't', undefined, 1, 'left-index'],
    ['y', 'y', undefined, 1, 'right-index'],
    ['u', 'u', undefined, 1, 'right-index'],
    ['i', 'i', undefined, 1, 'right-middle'],
    ['o', 'o', undefined, 1, 'right-ring'],
    ['p', 'p', undefined, 1, 'right-pinky'],
    ['[', '[', '{', 1, 'right-pinky'],
    [']', ']', '}', 1, 'right-pinky'],
    ['\\', '\\', '|', 1.5, 'right-pinky'],
  ],
  // Row 2: Home row (sum = 15.0u)
  [
    ['CapsLock', 'Caps', undefined, 1.75, 'left-pinky'],
    ['a', 'a', undefined, 1, 'left-pinky'],
    ['s', 's', undefined, 1, 'left-ring'],
    ['d', 'd', undefined, 1, 'left-middle'],
    ['f', 'f', undefined, 1, 'left-index', true],
    ['g', 'g', undefined, 1, 'left-index'],
    ['h', 'h', undefined, 1, 'right-index'],
    ['j', 'j', undefined, 1, 'right-index', true],
    ['k', 'k', undefined, 1, 'right-middle'],
    ['l', 'l', undefined, 1, 'right-ring'],
    [';', ';', ':', 1, 'right-pinky'],
    ["'", "'", '"', 1, 'right-pinky'],
    ['Enter', '↵', undefined, 2.25, 'right-pinky'],
  ],
  // Row 3: Bottom alpha row (sum = 15.0u)
  [
    ['ShiftLeft', 'Shift', undefined, 2.25, 'left-pinky'],
    ['z', 'z', undefined, 1, 'left-pinky'],
    ['x', 'x', undefined, 1, 'left-ring'],
    ['c', 'c', undefined, 1, 'left-middle'],
    ['v', 'v', undefined, 1, 'left-index'],
    ['b', 'b', undefined, 1, 'left-index'],
    ['n', 'n', undefined, 1, 'right-index'],
    ['m', 'm', undefined, 1, 'right-index'],
    [',', ',', '<', 1, 'right-middle'],
    ['.', '.', '>', 1, 'right-ring'],
    ['/', '/', '?', 1, 'right-pinky'],
    ['ShiftRight', 'Shift', undefined, 2.75, 'right-pinky'],
  ],
  // Row 4: Spacebar row (sum = 15.0u)
  [
    ['CtrlLeft', 'Ctrl', undefined, 1.25, 'left-pinky'],
    ['AltLeft', 'Alt', undefined, 1.25, 'left-thumb'],
    [' ', 'space', undefined, 10, 'right-thumb'],
    ['AltRight', 'Alt', undefined, 1.25, 'right-thumb'],
    ['CtrlRight', 'Ctrl', undefined, 1.25, 'right-pinky'],
  ],
];

// Build exact geometry lookup table once
export const KEYBOARD_ROWS: KeyDef[][] = [];
export const KEY_BY_ID: Record<string, KeyDef> = {};
const SHIFT_CHAR_TO_KEY_ID: Record<string, string> = {};

RAW_ROWS.forEach((rawRow, rowIdx) => {
  let cursorUnits = 0;
  const rowDefs: KeyDef[] = [];

  for (const [id, label, shiftLabel, colUnits, fingerId, bump] of rawRow) {
    const colStart = Math.round(cursorUnits * 4) + 1;
    const colSpan = Math.round(colUnits * 4);
    const cx = KB_PAD_X + ((cursorUnits + colUnits / 2) / 15) * KB_KEY_AREA_W;
    const cy = KB_PAD_Y + rowIdx * (KB_ROW_H + KB_ROW_GAP) + KB_ROW_H / 2;

    const def: KeyDef = {
      id,
      label,
      shiftLabel,
      row: rowIdx as 0 | 1 | 2 | 3 | 4,
      colStart,
      colSpan,
      cx: Number(cx.toFixed(2)),
      cy: Number(cy.toFixed(2)),
      fingerId,
      bump,
    };

    rowDefs.push(def);
    KEY_BY_ID[id] = def;
    if (shiftLabel) {
      SHIFT_CHAR_TO_KEY_ID[shiftLabel] = id;
    }
    cursorUnits += colUnits;
  }

  KEYBOARD_ROWS.push(rowDefs);
});

// Resting home-row key positions for each finger (used by articulated SVG hand rig)
export const HOME_KEY_BY_FINGER: Record<FingerId, string> = {
  'left-pinky': 'a',
  'left-ring': 's',
  'left-middle': 'd',
  'left-index': 'f',
  'left-thumb': ' ',
  'right-thumb': ' ',
  'right-index': 'j',
  'right-middle': 'k',
  'right-ring': 'l',
  'right-pinky': ';',
};

export function getFingerLabel(fingerId: FingerId): string {
  return FINGER_LABELS[fingerId];
}

/**
 * Resolve ANY printable character or special typing key to exact
 * keyboard coordinates, primary finger, and opposite-hand Shift finger.
 */
export function resolveKeyTarget(rawChar: string): KeyTarget | null {
  if (!rawChar) return null;

  // Normalize special characters first (exact check before lowercasing)
  let normalizedId = rawChar;
  let needsShift = false;
  let displayChar = rawChar;

  if (rawChar === '\n' || rawChar === 'Enter') {
    normalizedId = 'Enter';
    displayChar = 'Enter';
  } else if (rawChar === '\t' || rawChar === 'Tab') {
    normalizedId = 'Tab';
    displayChar = 'Tab';
  } else if (rawChar === 'Backspace') {
    normalizedId = 'Backspace';
    displayChar = 'Backspace';
  } else if (rawChar === ' ') {
    normalizedId = ' ';
    displayChar = 'Space';
  } else if (rawChar in SHIFT_CHAR_TO_KEY_ID) {
    normalizedId = SHIFT_CHAR_TO_KEY_ID[rawChar];
    needsShift = true;
    displayChar = rawChar;
  } else if (/^[A-Z]$/.test(rawChar)) {
    normalizedId = rawChar.toLowerCase();
    needsShift = true;
    displayChar = rawChar;
  } else if (!(rawChar in KEY_BY_ID)) {
    const lower = rawChar.toLowerCase();
    if (lower in KEY_BY_ID) {
      normalizedId = lower;
    } else {
      return null;
    }
  }

  const keyDef = KEY_BY_ID[normalizedId];
  if (!keyDef) return null;

  // Opposite-hand Shift rule:
  // If primary key is pressed by the LEFT hand, hold Shift with RIGHT pinky (ShiftRight).
  // If primary key is pressed by the RIGHT hand, hold Shift with LEFT pinky (ShiftLeft).
  const isLeftHandKey = keyDef.fingerId.startsWith('left-');
  const shiftKeyId: 'ShiftLeft' | 'ShiftRight' | null = needsShift
    ? isLeftHandKey
      ? 'ShiftRight'
      : 'ShiftLeft'
    : null;
  const shiftFingerId: 'left-pinky' | 'right-pinky' | null = needsShift
    ? isLeftHandKey
      ? 'right-pinky'
      : 'left-pinky'
    : null;
  const shiftDef = shiftKeyId ? KEY_BY_ID[shiftKeyId] : null;

  return {
    keyId: keyDef.id,
    cx: keyDef.cx,
    cy: keyDef.cy,
    fingerId: keyDef.fingerId,
    fingerLabel: FINGER_LABELS[keyDef.fingerId],
    shiftFingerId,
    shiftKeyId,
    shiftCoords: shiftDef ? { cx: shiftDef.cx, cy: shiftDef.cy } : null,
    needsShift,
    displayChar,
    row: keyDef.row,
  };
}

/**
 * Legacy helper kept for backward compatibility with any callers.
 */
export interface FingerInfo {
  hand: Hand;
  finger: Finger;
  color: string;
  row: number;
}

const LEGACY_FINGER_COLORS: Record<Finger, string> = {
  pinky: '#ef4444',
  ring: '#f97316',
  middle: '#eab308',
  index: '#22c55e',
  thumb: '#8b5cf6',
};

export function getFingerInfo(char: string): FingerInfo | null {
  const target = resolveKeyTarget(char);
  if (!target) return null;
  const [hand, finger] = target.fingerId.split('-') as [Hand, Finger];
  return {
    hand,
    finger,
    color: LEGACY_FINGER_COLORS[finger],
    row: target.row,
  };
}

export function getFingerColors() {
  return LEGACY_FINGER_COLORS;
}
