import React, { useState, useRef } from 'react';
import { Chess, Square } from 'chess.js';
import { LichessPieceSvg, PieceColor, PieceType } from './LichessPieceSvg';

interface MinimalChessBoardProps {
  fen: string;
  orientation: 'w' | 'b';
  interactive: boolean;
  lastMove?: { from: string; to: string } | null;
  onAttemptMove: (from: string, to: string, promotion?: string) => boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const MinimalChessBoard: React.FC<MinimalChessBoardProps> = ({
  fen,
  orientation,
  interactive,
  lastMove,
  onAttemptMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [dragging, setDragging] = useState<{
    from: string;
    type: PieceType;
    color: PieceColor;
    x: number;
    y: number;
    moved: boolean;
    deselectOnTap: boolean;
  } | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const skipNextClickRef = useRef<boolean>(false);
  const chess = new Chess(fen);
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  let checkKingSquare: string | null = null;
  if (inCheck) {
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          checkKingSquare = `${FILES[c]}${8 - r}`;
        }
      }
    }
  }

  const legalTargets = new Map<string, { capture: boolean; promotion: boolean }>();
  if (selectedSquare && interactive) {
    const moves = chess.moves({
      square: selectedSquare as Square,
      verbose: true,
    });
    for (const m of moves) {
      const prev = legalTargets.get(m.to);
      legalTargets.set(m.to, {
        capture: Boolean(m.captured) || Boolean(prev?.capture),
        promotion: Boolean(m.promotion) || Boolean(prev?.promotion),
      });
    }
  }

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${displayFiles[col]}${displayRanks[row]}`;
  };

  const tryMoveOrPromptPromotion = (from: string, to: string): boolean => {
    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    if (matching.some((m) => m.promotion)) {
      const piece = chess.get(from as Square);
      setPendingPromotion({
        from,
        to,
        color: (piece?.color || turn) as PieceColor,
      });
      setSelectedSquare(null);
      return true;
    }

    const ok = onAttemptMove(from, to);
    if (ok) setSelectedSquare(null);
    return ok;
  };

  const handleSquareClick = (sq: string) => {
    if (skipNextClickRef.current) {
      skipNextClickRef.current = false;
      return;
    }
    if (!interactive || pendingPromotion) return;

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (tryMoveOrPromptPromotion(selectedSquare, sq)) {
        return;
      }
    }

    const piece = chess.get(sq as Square);
    if (piece && piece.color === turn) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerDown = (
    e: React.PointerEvent,
    sq: string,
    piece: { type: PieceType; color: PieceColor } | null
  ) => {
    if (!interactive || pendingPromotion || !piece || piece.color !== turn) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const alreadySelected = selectedSquare === sq;
    skipNextClickRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
    if (!alreadySelected) {
      setSelectedSquare(sq);
    }
    setDragging({
      from: sq,
      type: piece.type,
      color: piece.color,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      deselectOnTap: alreadySelected,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    const hasMoved = dragging.moved || Math.hypot(dx, dy) > 4;
    setDragging((prev) =>
      prev
        ? {
            ...prev,
            x: e.clientX,
            y: e.clientY,
            moved: hasMoved,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragging) return;
    const targetSq = getSquareFromPoint(e.clientX, e.clientY);
    const fromSq = dragging.from;
    const wasMoved = dragging.moved;
    const deselectOnTap = dragging.deselectOnTap;
    setDragging(null);

    if (wasMoved && targetSq && targetSq !== fromSq) {
      if (!tryMoveOrPromptPromotion(fromSq, targetSq)) {
        setSelectedSquare(null);
      }
    } else if (!wasMoved && deselectOnTap) {
      setSelectedSquare(null);
    }
  };

  return (
    <div className="relative select-none touch-none">
      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragging(null)}
        className="grid grid-cols-8 grid-rows-8 w-full aspect-square rounded-xl overflow-hidden border-[3px] border-[#161616]/85 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.34)]"
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}`;
            const isLight = (rIdx + fIdx) % 2 === 0;
            const piece = chess.get(sq as Square);
            const isSelected = selectedSquare === sq;
            const isLastMove =
              lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isCheckSquare = checkKingSquare === sq;
            const targetInfo = legalTargets.get(sq);
            const isBeingDragged = dragging?.moved && dragging.from === sq;

            let bgStyle = isLight ? '#F0D9B5' : '#B58863';
            if (isLastMove) {
              bgStyle = isLight ? '#CDD26A' : '#AAA23A';
            }
            if (isSelected) {
              bgStyle = isLight ? '#A5B869' : '#648155';
            }

            return (
              <div
                key={sq}
                style={{ backgroundColor: bgStyle }}
                onClick={() => handleSquareClick(sq)}
                onPointerDown={(e) =>
                  handlePointerDown(
                    e,
                    sq,
                    piece
                      ? {
                          type: piece.type as PieceType,
                          color: piece.color as PieceColor,
                        }
                      : null
                  )
                }
                className={`relative flex items-center justify-center ${
                  interactive ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {isCheckSquare && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,0,0,0.8) 0%, rgba(231,0,0,0.45) 42%, rgba(169,0,0,0) 78%)',
                    }}
                  />
                )}

                {fIdx === 0 && (
                  <span
                    style={{
                      color: isLight ? '#B58863' : '#F0D9B5',
                    }}
                    className="pointer-events-none absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-mono-tabular font-bold leading-none select-none"
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    style={{
                      color: isLight ? '#B58863' : '#F0D9B5',
                    }}
                    className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-mono-tabular font-bold leading-none select-none"
                  >
                    {file}
                  </span>
                )}

                {piece && !isBeingDragged && (
                  <div className="w-[90%] h-[90%] relative z-10 transition-transform duration-100">
                    <LichessPieceSvg
                      type={piece.type as PieceType}
                      color={piece.color as PieceColor}
                    />
                  </div>
                )}

                {targetInfo && !targetInfo.capture && (
                  <span className="pointer-events-none absolute z-20 w-[26%] h-[26%] rounded-full bg-[#14551E]/40" />
                )}
                {targetInfo && targetInfo.capture && (
                  <span className="pointer-events-none absolute inset-[4%] z-20 rounded-full border-[4px] border-[#14551E]/45" />
                )}
              </div>
            );
          })
        )}
      </div>

      {dragging?.moved && (
        <div
          className="fixed z-50 pointer-events-none w-16 h-16 -translate-x-1/2 -translate-y-1/2 drop-shadow-xl"
          style={{ left: dragging.x, top: dragging.y }}
        >
          <LichessPieceSvg type={dragging.type} color={dragging.color} />
        </div>
      )}

      {pendingPromotion && (
        <div className="absolute inset-0 z-30 bg-[#161616]/40 backdrop-blur-xs rounded-xl flex items-center justify-center p-4">
          <div className="bg-[#F4F0E6] border border-[#161616]/20 rounded-2xl p-3.5 shadow-2xl flex items-center gap-2">
            {(['q', 'r', 'b', 'n'] as PieceType[]).map((pType) => (
              <button
                key={pType}
                type="button"
                onClick={() => {
                  const { from, to } = pendingPromotion;
                  setPendingPromotion(null);
                  onAttemptMove(from, to, pType);
                }}
                className="w-14 h-14 p-1.5 rounded-xl bg-[#F0D9B5] hover:bg-[#CDD26A] border border-[#161616]/15 transition-colors cursor-pointer"
              >
                <LichessPieceSvg type={pType} color={pendingPromotion.color} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
