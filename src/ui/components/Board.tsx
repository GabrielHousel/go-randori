import { useRef } from 'react';
import type { GameState, ScoreResult } from '../../engine/types.js';
import { MARGIN, PLACEMENT_OFFSET_PX, SGF_COLUMN_LETTERS, VB } from '../../constants.js';
import { useBoardGestures } from '../hooks/useBoardGestures.js';

function starPoints(n: number): Array<[number, number]> {
  if (n === 9)
    return [
      [2, 2],
      [2, 6],
      [6, 2],
      [6, 6],
      [4, 4],
    ];
  if (n === 13)
    return [
      [3, 3],
      [3, 9],
      [9, 3],
      [9, 9],
      [3, 6],
      [9, 6],
      [6, 3],
      [6, 9],
      [6, 6],
    ];
  if (n === 19)
    return [
      [3, 3],
      [3, 9],
      [3, 15],
      [9, 3],
      [9, 9],
      [9, 15],
      [15, 3],
      [15, 9],
      [15, 15],
    ];
  return [];
}

function coord(v: number, n: number): number {
  return MARGIN + v * ((VB - 2 * MARGIN) / (n - 1));
}

function columnLetter(x: number): string {
  return SGF_COLUMN_LETTERS[x];
}
function rowNumber(y: number, n: number): string {
  return String(n - y);
}

interface BoardProps {
  state: GameState;
  score?: ScoreResult | null;
  onPlace: (x: number, y: number) => void;
  onToggleDead: (x: number, y: number) => void;
  disabled?: boolean;
}

export function Board({ state, score, onPlace, onToggleDead, disabled }: BoardProps) {
  const n = state.size;
  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const commitAt = (gx: number, gy: number) => {
    if (disabled) return;
    if (state.phase === 'play') onPlace(gx, gy);
    else onToggleDead(gx, gy);
  };

  const { zoom, panX, panY, preview } = useBoardGestures(
    viewportRef,
    svgRef,
    n,
    commitAt,
    disabled,
  );

  const step = (VB - 2 * MARGIN) / (n - 1);

  function previewDrawPosition(gx: number, gy: number, pointerType: string) {
    const targetX = coord(gx, n);
    const targetY = coord(gy, n);
    if (pointerType === 'mouse') return { drawX: targetX, drawY: targetY, offset: 0 };
    const rect = svgRef.current?.getBoundingClientRect();
    const pxPerUnit = rect && rect.width > 0 ? rect.width / VB : 1;
    const desiredOffset = PLACEMENT_OFFSET_PX / pxPerUnit;
    const offset = Math.min(desiredOffset, Math.max(0, targetY - 20));
    return { drawX: targetX, drawY: targetY, offset };
  }

  return (
    <div className="board-wrap">
      <div className="board-viewport" ref={viewportRef} id="boardViewport">
        <svg
          ref={svgRef}
          id="board"
          viewBox={`0 0 ${VB} ${VB}`}
          xmlns="http://www.w3.org/2000/svg"
          style={{ transform: `translate(${panX}px, ${panY}px) scale(${zoom})` }}
          role="grid"
          tabIndex={0}
          aria-label={`${n} by ${n} Go board, ${state.turn === 1 ? 'Black' : 'White'} to move. Use arrow keys to move the cursor and Enter or Space to play.`}
        >
          <defs>
            <radialGradient id="woodGrad" cx="35%" cy="20%" r="90%">
              <stop offset="0%" stopColor="#e6bd77" />
              <stop offset="100%" stopColor="#c99752" />
            </radialGradient>
            <radialGradient id="blackGrad" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#4a4a4a" />
              <stop offset="100%" stopColor="#0a0a0a" />
            </radialGradient>
            <radialGradient id="whiteGrad" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#d9d2c2" />
            </radialGradient>
          </defs>

          <rect x={0} y={0} width={VB} height={VB} rx={10} fill="url(#woodGrad)" />

          {/* Grid lines */}
          {Array.from({ length: n }, (_, i) => (
            <g key={`lines-${i}`}>
              <line
                x1={coord(i, n)}
                y1={coord(0, n)}
                x2={coord(i, n)}
                y2={coord(n - 1, n)}
                stroke="#6b4423"
                strokeWidth={i === 0 || i === n - 1 ? 1.6 : 1}
                opacity={0.75}
              />
              <line
                x1={coord(0, n)}
                y1={coord(i, n)}
                x2={coord(n - 1, n)}
                y2={coord(i, n)}
                stroke="#6b4423"
                strokeWidth={i === 0 || i === n - 1 ? 1.6 : 1}
                opacity={0.75}
              />
            </g>
          ))}

          {starPoints(n).map(([sx, sy]) => (
            <circle
              key={`star-${sx}-${sy}`}
              cx={coord(sx, n)}
              cy={coord(sy, n)}
              r={3.6}
              fill="#6b4423"
            />
          ))}

          {/* Coordinate labels */}
          {Array.from({ length: n }, (_, x) => (
            <g key={`collabel-${x}`}>
              <text
                x={coord(x, n)}
                y={MARGIN * 0.58}
                textAnchor="middle"
                fontSize={13}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={600}
                fill="#8a6239"
              >
                {columnLetter(x)}
              </text>
              <text
                x={coord(x, n)}
                y={VB - MARGIN * 0.58 + 4}
                textAnchor="middle"
                fontSize={13}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={600}
                fill="#8a6239"
              >
                {columnLetter(x)}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, y) => (
            <g key={`rowlabel-${y}`}>
              <text
                x={MARGIN * 0.52}
                y={coord(y, n) + 4}
                textAnchor="middle"
                fontSize={13}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={600}
                fill="#8a6239"
              >
                {rowNumber(y, n)}
              </text>
              <text
                x={VB - MARGIN * 0.52}
                y={coord(y, n) + 4}
                textAnchor="middle"
                fontSize={13}
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={600}
                fill="#8a6239"
              >
                {rowNumber(y, n)}
              </text>
            </g>
          ))}

          {Array.from({ length: n * n }, (_, i) => {
            const x = i % n;
            const y = Math.floor(i / n);
            const cx = coord(x, n);
            const cy = coord(y, n);
            const stoneColor = state.board[i];
            const isDead = state.deadStones.has(i);
            const isLastMove = state.lastMove?.x === x && state.lastMove?.y === y;
            const r = (step / 2) * 0.92;
            return (
              <g key={`cell-${i}`}>
                <rect
                  x={cx - step / 2}
                  y={cy - step / 2}
                  width={step}
                  height={step}
                  fill="transparent"
                  style={{
                    cursor: disabled ? 'default' : 'pointer',
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  role="gridcell"
                  aria-label={`${columnLetter(x)}${rowNumber(y, n)}${stoneColor ? `, ${stoneColor === 1 ? 'Black' : 'White'} stone` : ', empty'}`}
                />
                {stoneColor !== 0 && (
                  <>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={stoneColor === 1 ? 'url(#blackGrad)' : 'url(#whiteGrad)'}
                      className={isLastMove ? 'stone stone-drop' : 'stone'}
                      opacity={isDead ? 0.35 : 1}
                      stroke={stoneColor === 2 ? 'rgba(0,0,0,.18)' : undefined}
                      strokeWidth={stoneColor === 2 ? 1 : undefined}
                    />
                    {isLastMove && state.phase === 'play' && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r * 0.32}
                        fill="none"
                        stroke={stoneColor === 1 ? '#d9a355' : '#b8752e'}
                        strokeWidth={1.5}
                      />
                    )}
                    {isDead && (
                      <>
                        <line
                          x1={cx - r * 0.5}
                          y1={cy - r * 0.5}
                          x2={cx + r * 0.5}
                          y2={cy + r * 0.5}
                          className="dead-mark"
                        />
                        <line
                          x1={cx + r * 0.5}
                          y1={cy - r * 0.5}
                          x2={cx - r * 0.5}
                          y2={cy + r * 0.5}
                          className="dead-mark"
                        />
                      </>
                    )}
                  </>
                )}
              </g>
            );
          })}

          {score?.territoryOwner.map((owner, i) =>
            owner === 0 ? null : (
              <circle
                key={`territory-${i}`}
                cx={coord(i % n, n)}
                cy={coord(Math.floor(i / n), n)}
                r={step * 0.14}
                fill={owner === 1 ? 'rgba(15,15,15,.55)' : 'rgba(255,255,255,.85)'}
              />
            ),
          )}

          {preview &&
            (() => {
              const targetX = coord(preview.gx, n);
              const targetY = coord(preview.gy, n);
              const { drawX, drawY, offset } = previewDrawPosition(
                preview.gx,
                preview.gy,
                preview.pointerType,
              );
              const rPreview = (step / 2) * 0.92;
              const ringR = step * 0.16;
              return (
                <g data-testid="placement-preview" data-gx={preview.gx} data-gy={preview.gy}>
                  <circle
                    cx={targetX}
                    cy={targetY}
                    r={ringR}
                    fill="none"
                    stroke="var(--gold-bright, #d9a355)"
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                    opacity={0.85}
                  />
                  {offset > 2 && (
                    <line
                      x1={drawX}
                      y1={drawY + rPreview}
                      x2={targetX}
                      y2={targetY - ringR}
                      stroke="var(--gold-bright, #d9a355)"
                      strokeWidth={1.2}
                      strokeDasharray="2 2"
                      opacity={0.7}
                    />
                  )}
                  {state.phase === 'play' ? (
                    <circle
                      cx={drawX}
                      cy={drawY}
                      r={rPreview}
                      fill={state.turn === 1 ? 'url(#blackGrad)' : 'url(#whiteGrad)'}
                      opacity={0.55}
                    />
                  ) : (
                    <circle
                      cx={drawX}
                      cy={drawY}
                      r={rPreview * 0.5}
                      fill="none"
                      stroke="#e04c4c"
                      strokeWidth={2.5}
                      opacity={0.85}
                    />
                  )}
                </g>
              );
            })()}
        </svg>
      </div>

    </div>
    
  );
}
