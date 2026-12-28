import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  Highlighter,
  Layers,
  Minus,
  PenTool,
  Plus,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';

export type WhiteboardTool = 'pen' | 'marker' | 'eraser' | 'line' | 'rect' | 'circle' | 'arrow' | 'text';
export type WhiteboardBg = 'transparent' | 'white' | 'dark' | 'grid';

interface DrawAction {
  tool: WhiteboardTool;
  color: string;
  width: number;
  points?: Array<{ x: number; y: number }>;
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  text?: string;
}

interface PageState {
  actions: DrawAction[];
  redoStack: DrawAction[];
}

interface LiveWhiteboardCanvasProps {
  open: boolean;
  defaultBackground?: WhiteboardBg;
  pdfOverlayUrl?: string | null;
  pdfOverlayTitle?: string | null;
  onClose: () => void;
}

const COLORS = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#FFFFFF', '#111827'];
const WIDTHS = [2, 4, 7, 14];

function drawActionOnContext(ctx: CanvasRenderingContext2D, action: DrawAction) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (action.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = Math.max(14, action.width * 3.5);
  } else if (action.tool === 'marker') {
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = action.color;
    ctx.lineWidth = Math.max(14, action.width * 3.2);
  } else {
    ctx.strokeStyle = action.color;
    ctx.fillStyle = action.color;
    ctx.lineWidth = action.width;
  }

  if ((action.tool === 'pen' || action.tool === 'marker' || action.tool === 'eraser') && action.points && action.points.length > 0) {
    ctx.beginPath();
    ctx.moveTo(action.points[0].x, action.points[0].y);
    for (let i = 1; i < action.points.length; i += 1) {
      ctx.lineTo(action.points[i].x, action.points[i].y);
    }
    if (action.points.length === 1) {
      ctx.lineTo(action.points[0].x + 0.1, action.points[0].y + 0.1);
    }
    ctx.stroke();
  } else if (action.tool === 'line' && action.start && action.end) {
    ctx.beginPath();
    ctx.moveTo(action.start.x, action.start.y);
    ctx.lineTo(action.end.x, action.end.y);
    ctx.stroke();
  } else if (action.tool === 'rect' && action.start && action.end) {
    ctx.strokeRect(
      action.start.x,
      action.start.y,
      action.end.x - action.start.x,
      action.end.y - action.start.y,
    );
  } else if (action.tool === 'circle' && action.start && action.end) {
    const rx = (action.end.x - action.start.x) / 2;
    const ry = (action.end.y - action.start.y) / 2;
    const cx = action.start.x + rx;
    const cy = action.start.y + ry;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (action.tool === 'arrow' && action.start && action.end) {
    const { x: x1, y: y1 } = action.start;
    const { x: x2, y: y2 } = action.end;
    const headLen = Math.max(12, action.width * 3.5);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  } else if (action.tool === 'text' && action.start && action.text) {
    ctx.font = `700 ${Math.max(16, action.width * 4 + 12)}px 'Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(action.text, action.start.x, action.start.y);
  }

  ctx.restore();
}

export const LiveWhiteboardCanvas: React.FC<LiveWhiteboardCanvasProps> = ({
  open,
  defaultBackground = 'transparent',
  pdfOverlayUrl,
  pdfOverlayTitle,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<WhiteboardTool>('pen');
  const [color, setColor] = useState('#F59E0B');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [background, setBackground] = useState<WhiteboardBg>(defaultBackground);
  const [showPdfLayer, setShowPdfLayer] = useState(Boolean(pdfOverlayUrl));
  const [pages, setPages] = useState<PageState[]>([{ actions: [], redoStack: [] }]);
  const [pageIdx, setPageIdx] = useState(0);
  const [draftAction, setDraftAction] = useState<DrawAction | null>(null);
  const [textInputPos, setTextInputPos] = useState<{ x: number; y: number } | null>(null);
  const [textDraft, setTextDraft] = useState('');

  const isDrawingRef = useRef(false);
  const activePage = pages[pageIdx] ?? { actions: [], redoStack: [] };

  const redraw = useCallback(
    (overrideDraft?: DrawAction | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const act of activePage.actions) {
        drawActionOnContext(ctx, act);
      }
      const d = overrideDraft !== undefined ? overrideDraft : draftAction;
      if (d) {
        drawActionOnContext(ctx, d);
      }
    },
    [activePage.actions, draftAction],
  );

  const redrawRef = useRef(redraw);
  redrawRef.current = redraw;

  useEffect(() => {
    if (!open) return;
    const syncSize = () => {
      const canvas = canvasRef.current;
      const parent = containerRef.current;
      if (!canvas || !parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextW = Math.round(rect.width);
        const nextH = Math.round(rect.height);
        if (canvas.width !== nextW || canvas.height !== nextH) {
          canvas.width = nextW;
          canvas.height = nextH;
        }
        redrawRef.current();
      }
    };
    syncSize();
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, [open]);

  useEffect(() => {
    if (open) redraw();
  }, [open, redraw, pageIdx, pages]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const commitAction = (action: DrawAction) => {
    setPages((prev) =>
      prev.map((pg, idx) =>
        idx === pageIdx ? { actions: [...pg.actions, action], redoStack: [] } : pg,
      ),
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(e);
    if (tool === 'text') {
      setTextInputPos(pt);
      setTextDraft('');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const nextDraft: DrawAction =
      tool === 'pen' || tool === 'marker' || tool === 'eraser'
        ? { tool, color, width: strokeWidth, points: [pt] }
        : { tool, color, width: strokeWidth, start: pt, end: pt };
    setDraftAction(nextDraft);
    redraw(nextDraft);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !draftAction) return;
    const pt = getPoint(e);
    const updated: DrawAction =
      draftAction.tool === 'pen' || draftAction.tool === 'marker' || draftAction.tool === 'eraser'
        ? { ...draftAction, points: [...(draftAction.points ?? []), pt] }
        : { ...draftAction, end: pt };
    setDraftAction(updated);
    redraw(updated);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !draftAction) return;
    isDrawingRef.current = false;
    commitAction(draftAction);
    setDraftAction(null);
  };

  const handleCommitText = () => {
    if (textInputPos && textDraft.trim()) {
      commitAction({
        tool: 'text',
        color,
        width: strokeWidth,
        start: textInputPos,
        text: textDraft.trim(),
      });
    }
    setTextInputPos(null);
    setTextDraft('');
  };

  const handleUndo = () => {
    setPages((prev) =>
      prev.map((pg, idx) => {
        if (idx !== pageIdx || pg.actions.length === 0) return pg;
        const last = pg.actions[pg.actions.length - 1];
        return { actions: pg.actions.slice(0, -1), redoStack: [...pg.redoStack, last] };
      }),
    );
  };

  const handleRedo = () => {
    setPages((prev) =>
      prev.map((pg, idx) => {
        if (idx !== pageIdx || pg.redoStack.length === 0) return pg;
        const restored = pg.redoStack[pg.redoStack.length - 1];
        return { actions: [...pg.actions, restored], redoStack: pg.redoStack.slice(0, -1) };
      }),
    );
  };

  const handleClearPage = () => {
    setPages((prev) =>
      prev.map((pg, idx) => (idx === pageIdx ? { actions: [], redoStack: [] } : pg)),
    );
  };

  const handleAddPage = () => {
    setPages((prev) => [...prev, { actions: [], redoStack: [] }]);
    setPageIdx(pages.length);
  };

  if (!open) return null;

  const bgClass =
    background === 'white'
      ? 'bg-white'
      : background === 'dark'
        ? 'bg-[#0F172A]'
        : background === 'grid'
          ? 'bg-white [background-image:linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] [background-size:24px_24px]'
          : 'bg-transparent';

  return (
    <div className={`absolute inset-0 z-30 flex flex-col overflow-hidden rounded-2xl ${bgClass}`}>
      {/* Whiteboard Top Toolbar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/30 bg-[#120A29]/95 px-3 py-2 text-white backdrop-blur-md">
        {/* Drawing Tools */}
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'pen', label: 'Pen', Icon: PenTool },
              { id: 'marker', label: 'Marker', Icon: Highlighter },
              { id: 'eraser', label: 'Eraser', Icon: Eraser },
              { id: 'line', label: 'Line', Icon: Minus },
              { id: 'rect', label: 'Rectangle', Icon: Square },
              { id: 'circle', label: 'Circle', Icon: Circle },
              { id: 'arrow', label: 'Arrow', Icon: ArrowUpRight },
              { id: 'text', label: 'Text', Icon: Type },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              title={label}
              onClick={() => setTool(id)}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition cursor-pointer ${
                tool === id
                  ? 'bg-[#6D28D9] text-white shadow-xs'
                  : 'bg-white/5 text-purple-100 hover:bg-white/15'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Colors + Width */}
        <div className="flex items-center gap-1.5">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              title={`Color ${c}`}
              onClick={() => setColor(c)}
              style={{ backgroundColor: c }}
              className={`h-5 w-5 rounded-full border-2 transition cursor-pointer ${
                color === c ? 'border-white scale-110 ring-2 ring-[#8B5CF6]' : 'border-white/30'
              }`}
            />
          ))}
          <span className="mx-1 h-4 w-px bg-white/15" />
          {WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              title={`Stroke ${w}px`}
              onClick={() => setStrokeWidth(w)}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-[10px] font-bold cursor-pointer ${
                strokeWidth === w
                  ? 'border-[#8B5CF6] bg-[#6D28D9]/40 text-white'
                  : 'border-white/15 bg-white/5 text-purple-200 hover:bg-white/10'
              }`}
            >
              {w}
            </button>
          ))}
        </div>

        {/* Undo/Redo, Background, Page Nav, Close */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={activePage.actions.length === 0}
            title="Undo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-purple-100 hover:bg-white/15 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={activePage.redoStack.length === 0}
            title="Redo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-purple-100 hover:bg-white/15 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClearPage}
            title="Clear current page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <select
            value={background}
            onChange={(e) => setBackground(e.target.value as WhiteboardBg)}
            aria-label="Board background"
            className="h-8 rounded-lg border border-white/15 bg-[#1D123D] px-2 text-[11px] font-bold text-purple-100 outline-none cursor-pointer"
          >
            <option value="transparent">Overlay (Annotate MCQ)</option>
            <option value="white">Whiteboard</option>
            <option value="grid">Grid Board</option>
            <option value="dark">Dark Board</option>
          </select>

          {pdfOverlayUrl && (
            <button
              type="button"
              onClick={() => setShowPdfLayer((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-bold cursor-pointer ${
                showPdfLayer ? 'bg-emerald-600 text-white' : 'bg-white/5 text-purple-100 hover:bg-white/15'
              }`}
              title={pdfOverlayTitle || 'Toggle PDF annotation layer'}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
          )}

          {/* Page Navigation */}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/15 bg-white/5 px-1 py-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              disabled={pageIdx === 0}
              className="p-1 text-purple-200 hover:text-white disabled:opacity-35 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 text-[10.5px]">
              {pageIdx + 1}/{pages.length}
            </span>
            <button
              type="button"
              onClick={() => setPageIdx((p) => Math.min(pages.length - 1, p + 1))}
              disabled={pageIdx >= pages.length - 1}
              className="p-1 text-purple-200 hover:text-white disabled:opacity-35 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleAddPage}
              title="Add new page"
              className="ml-0.5 rounded bg-[#6D28D9] p-1 text-white hover:bg-[#5B21B6] cursor-pointer"
              aria-label="Add whiteboard page"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close whiteboard"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Canvas Stage (Optional PDF Background Layer + Interactive Annotation Canvas) */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden">
        {showPdfLayer && pdfOverlayUrl && (
          <iframe
            src={pdfOverlayUrl}
            title={pdfOverlayTitle || 'Attached PDF'}
            className="pointer-events-none absolute inset-0 h-full w-full border-0 bg-white"
          />
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 h-full w-full touch-none cursor-crosshair"
        />

        {textInputPos && (
          <div
            style={{ left: Math.max(12, Math.min(textInputPos.x, 420)), top: Math.max(12, textInputPos.y) }}
            className="absolute z-20 flex items-center gap-1.5 rounded-xl border border-[#8B5CF6] bg-[#140B2D] p-1.5 shadow-xl"
          >
            <input
              type="text"
              autoFocus
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCommitText();
                if (e.key === 'Escape') {
                  setTextInputPos(null);
                  setTextDraft('');
                }
              }}
              placeholder="Type text..."
              className="h-8 w-44 rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-white outline-none placeholder:text-purple-200/60"
            />
            <button
              type="button"
              onClick={handleCommitText}
              className="h-8 rounded-lg bg-[#6D28D9] px-2.5 text-xs font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
            >
              Add
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
