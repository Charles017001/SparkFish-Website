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
        className="grid grid-cols-8 grid-rows-8 w-full aspect-square rounded-2xl overflow-hidden shadow-[0_24px_48px_-16px_rgba(24,26,31,0.22)]"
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

            let bgClass = isLight ? 'bg-[#FAF9F6]' : 'bg-[#D6D3CB]';
            if (isLastMove) {
              bgClass = isLight ? 'bg-[#F5E8C7]' : 'bg-[#DCC79A]';
            }
            if (isSelected) {
              bgClass = isLight ? 'bg-[#E9DFC6]' : 'bg-[#CDBF9A]';
            }

            return (
              <div
                key={sq}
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
                className={`relative flex items-center justify-center ${bgClass} ${
                  interactive ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {isCheckSquare && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(217,56,41,0.72) 0%, rgba(217,56,41,0) 72%)',
                    }}
                  />
                )}

                {fIdx === 0 && (
                  <span
                    className={`pointer-events-none absolute top-0.5 left-1 text-[10px] font-mono-tabular font-semibold ${
                      isLight ? 'text-[#78716C]' : 'text-[#57534E]'
                    }`}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-mono-tabular font-semibold ${
                      isLight ? 'text-[#78716C]' : 'text-[#57534E]'
                    }`}
                  >
                    {file}
                  </span>
                )}

                {piece && !isBeingDragged && (
                  <div className="w-[84%] h-[84%] relative z-10 transition-transform duration-100">
                    <LichessPieceSvg
                      type={piece.type as PieceType}
                      color={piece.color as PieceColor}
                    />
                  </div>
                )}

                {targetInfo && !targetInfo.capture && (
                  <span className="pointer-events-none absolute z-20 w-[26%] h-[26%] rounded-full bg-[#181A1F]/25" />
                )}
                {targetInfo && targetInfo.capture && (
                  <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[3px] border-[#181A1F]/30" />
                )}
              </div>
            );
          })
        )}
      </div>

      {dragging?.moved && (
        <div
          className="fixed z-50 pointer-events-none w-14 h-14 -translate-x-1/2 -translate-y-1/2 drop-shadow-xl"
          style={{ left: dragging.x, top: dragging.y }}
        >
          <LichessPieceSvg type={dragging.type} color={dragging.color} />
        </div>
      )}

      {pendingPromotion && (
        <div className="absolute inset-0 z-30 bg-[#181A1F]/40 backdrop-blur-xs rounded-2xl flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] rounded-3xl p-4 shadow-2xl flex items-center gap-2">
            {(['q', 'r', 'b', 'n'] as PieceType[]).map((pType) => (
              <button
                key={pType}
                type="button"
                onClick={() => {
                  const { from, to } = pendingPromotion;
                  setPendingPromotion(null);
                  onAttemptMove(from, to, pType);
                }}
                className="w-14 h-14 p-2 rounded-2xl bg-[#F2F2EF] hover:bg-[#181A1F]/10 transition-colors cursor-pointer"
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
