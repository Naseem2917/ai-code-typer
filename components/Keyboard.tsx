import React, { useMemo, useContext } from 'react';
import { AppContext } from '../context/AppContext';
import {
  KEYBOARD_ROWS,
  KB_GRID_COLS,
  KB_VIEWBOX_W,
  KB_VIEWBOX_H,
  KB_PAD_X,
  KB_PAD_Y,
  KB_ROW_GAP,
  resolveKeyTarget,
  getFingerLabel,
  KeyDef,
  Finger,
} from '../utils/fingerMapping';

interface KeyboardProps {
  nextKey?: string;
  activeKey?: string;
  pressedKeyId?: string | null;
  wrongKeyId?: string | null;
  isShiftActive?: boolean;
  isShiftPressed?: boolean;
  isCapsLockOn?: boolean;
  showHandGuide?: boolean;
  isError?: boolean;
  isPaused?: boolean;
  isFinished?: boolean;
}

const getFingerType = (fingerId: string): Finger => {
  const part = fingerId.split('-')[1] as Finger | undefined;
  return part || 'index';
};

const ZONE_STYLE: Record<Finger, React.CSSProperties> = {
  pinky: {
    backgroundColor: 'var(--zone-pinky-bg)',
    borderColor: 'var(--zone-pinky-border)',
    borderBottomColor: 'var(--zone-pinky-dot)',
  },
  ring: {
    backgroundColor: 'var(--zone-ring-bg)',
    borderColor: 'var(--zone-ring-border)',
    borderBottomColor: 'var(--zone-ring-dot)',
  },
  middle: {
    backgroundColor: 'var(--zone-middle-bg)',
    borderColor: 'var(--zone-middle-border)',
    borderBottomColor: 'var(--zone-middle-dot)',
  },
  index: {
    backgroundColor: 'var(--zone-index-bg)',
    borderColor: 'var(--zone-index-border)',
    borderBottomColor: 'var(--zone-index-dot)',
  },
  thumb: {
    backgroundColor: 'var(--zone-thumb-bg)',
    borderColor: 'var(--zone-thumb-border)',
    borderBottomColor: 'var(--zone-thumb-dot)',
  },
};

const LEGEND_ITEMS: { finger: Finger; label: string; dotVar: string }[] = [
  { finger: 'pinky', label: 'Pinky', dotVar: 'var(--zone-pinky-dot)' },
  { finger: 'ring', label: 'Ring', dotVar: 'var(--zone-ring-dot)' },
  { finger: 'middle', label: 'Middle', dotVar: 'var(--zone-middle-dot)' },
  { finger: 'index', label: 'Index', dotVar: 'var(--zone-index-dot)' },
  { finger: 'thumb', label: 'Thumb', dotVar: 'var(--zone-thumb-dot)' },
];

const isSpecialKey = (def: KeyDef) =>
  [
    'Backspace',
    'Tab',
    'CapsLock',
    'Enter',
    'ShiftLeft',
    'ShiftRight',
    'CtrlLeft',
    'CtrlRight',
    'AltLeft',
    'AltRight',
    ' ',
  ].includes(def.id);

const isLetterKey = (def: KeyDef) => /^[a-z]$/.test(def.id);

const Keyboard: React.FC<KeyboardProps> = ({
  nextKey = '',
  activeKey,
  pressedKeyId = null,
  wrongKeyId = null,
  isShiftPressed = false,
  isCapsLockOn = false,
  showHandGuide: propShowHandGuide,
  isError = false,
  isPaused = false,
  isFinished = false,
}) => {
  const context = useContext(AppContext);
  const showHandGuide = propShowHandGuide ?? context?.showHandGuide ?? true;

  const targetChar = activeKey ?? nextKey;
  const target = useMemo(
    () => (isFinished || !targetChar ? null : resolveKeyTarget(targetChar)),
    [targetChar, isFinished]
  );

  const uppercaseLetters = isShiftPressed !== isCapsLockOn;
  const shiftSymbolsActive = isShiftPressed;
  const activeFingerType = target && !isPaused && !isFinished ? getFingerType(target.fingerId) : null;

  const padX = `${(KB_PAD_X / KB_VIEWBOX_W) * 100}%`;
  const padY = `${(KB_PAD_Y / KB_VIEWBOX_H) * 100}%`;
  const rowGap = `${(KB_ROW_GAP / KB_VIEWBOX_H) * 100}%`;

  return (
    <div className="w-full max-w-[820px] xl:max-w-[880px] mx-auto select-none" aria-hidden="true">
      {/* Shared-Geometry 60-col CSS Grid Keyboard (no extra height below!) */}
      <div
        className="relative w-full"
        style={{ aspectRatio: `${KB_VIEWBOX_W} / ${KB_VIEWBOX_H}` }}
      >
        <div
          className="w-full h-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] rounded-panel flex flex-col"
          style={{
            paddingLeft: padX,
            paddingRight: padX,
            paddingTop: padY,
            paddingBottom: padY,
            gap: rowGap,
          }}
        >
          {KEYBOARD_ROWS.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="grid flex-1 min-h-0"
              style={{
                gridTemplateColumns: `repeat(${KB_GRID_COLS}, minmax(0, 1fr))`,
                columnGap: '4px',
              }}
            >
              {row.map((keyDef) => {
                const isPrimaryTarget = !isPaused && !isFinished && target?.keyId === keyDef.id;
                const isShiftTarget = !isPaused && !isFinished && target?.shiftKeyId === keyDef.id;
                const isPressed = !!pressedKeyId && pressedKeyId === keyDef.id;
                const isWrongPressed = !!wrongKeyId && wrongKeyId === keyDef.id;
                const isPrimaryError = isPrimaryTarget && isError;
                const special = isSpecialKey(keyDef);
                const isCapsKey = keyDef.id === 'CapsLock';
                const isShiftKey = keyDef.id === 'ShiftLeft' || keyDef.id === 'ShiftRight';
                const fingerType = getFingerType(keyDef.fingerId);
                const applyZoneTint =
                  showHandGuide &&
                  !isWrongPressed &&
                  !isPrimaryTarget &&
                  !isPrimaryError &&
                  !isShiftTarget &&
                  !(isShiftKey && isShiftPressed) &&
                  !(isCapsKey && isCapsLockOn);

                let keyColorClass =
                  'bg-[var(--key-bg)] text-[var(--text-secondary)] border-[var(--key-border)]';

                if (isWrongPressed) {
                  keyColorClass =
                    'bg-[var(--danger)] text-white border-[var(--danger)] font-semibold';
                } else if (isPrimaryError) {
                  keyColorClass =
                    'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]';
                } else if (isPrimaryTarget) {
                  keyColorClass = 'key-highlight';
                } else if (isShiftTarget || (isShiftKey && isShiftPressed)) {
                  keyColorClass =
                    'key-highlight ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-subtle)] font-semibold';
                } else if (isCapsKey && isCapsLockOn) {
                  keyColorClass =
                    'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)] font-semibold';
                } else if (applyZoneTint) {
                  keyColorClass = 'text-[var(--text-primary)]';
                }

                const emphasizeShifted =
                  shiftSymbolsActive || (isPrimaryTarget && !!target?.needsShift);

                return (
                  <div
                    key={keyDef.id}
                    style={{
                      gridColumn: `${keyDef.colStart} / span ${keyDef.colSpan}`,
                      transform: isPressed ? 'translateY(1px)' : 'none',
                      ...(applyZoneTint ? ZONE_STYLE[fingerType] : {}),
                    }}
                    className={`relative h-full w-full flex rounded-[6px] border border-b-[3px] font-mono transition-[background-color,color,border-color,transform] duration-75 overflow-hidden ${keyColorClass} ${
                      special
                        ? 'items-center justify-center text-[10px] sm:text-[11px] font-medium'
                        : 'flex-col justify-between p-[6%] sm:p-[5px]'
                    }`}
                  >
                    {special ? (
                      <span className="truncate px-0.5 leading-none flex items-center gap-1">
                        {isCapsKey && (
                          <span
                            className={`inline-block w-1.5 h-1.5 rounded-full ${
                              isCapsLockOn ? 'bg-[var(--warning)]' : 'bg-[var(--text-muted)] opacity-35'
                            }`}
                          />
                        )}
                        {keyDef.label}
                      </span>
                    ) : keyDef.shiftLabel ? (
                      <>
                        <span
                          className={`text-[8.5px] sm:text-[10px] leading-none self-start ${
                            emphasizeShifted
                              ? 'text-current font-semibold text-[11px] sm:text-[12.5px] opacity-100'
                              : 'opacity-60'
                          }`}
                        >
                          {keyDef.shiftLabel}
                        </span>
                        <span
                          className={`text-[10px] sm:text-[12px] leading-none self-start font-medium ${
                            emphasizeShifted ? 'opacity-45 text-[8.5px] sm:text-[9.5px]' : ''
                          }`}
                        >
                          {keyDef.label}
                        </span>
                      </>
                    ) : (
                      <span className="m-auto text-[11px] sm:text-[13.5px] font-medium leading-none">
                        {isLetterKey(keyDef) && uppercaseLetters
                          ? keyDef.label.toUpperCase()
                          : keyDef.label}
                      </span>
                    )}

                    {keyDef.bump && !isPrimaryTarget && (
                      <span className="absolute bottom-[3px] left-1/2 -translate-x-1/2 w-2.5 h-[1.5px] rounded-full bg-[var(--text-primary)] opacity-45" />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Keyboard;
