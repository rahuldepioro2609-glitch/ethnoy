import React, { useEffect, useRef, useState } from 'react';
import { Download, Eraser, PenTool, Trash2, Undo2, X } from 'lucide-react';
import type { LiveMeetWhiteboardStroke } from '../utils/liveMeetRtc';

interface LiveMeetWhiteboardProps {
  strokes: LiveMeetWhiteboardStroke[];
  canClear: boolean;
  onAddStroke: (stroke: { color: string; width: number; points: Array<{ x: number; y: number }> }) => Promise<boolean>;
  onUndo: () => Promise<boolean>;
  onClear: () => Promise<boolean>;
  onClose?: () => void;
}

const PEN_COLORS = [
  { label: 'Blue', value: '#1D4ED8' },
  { label: 'Red', value: '#DC2626' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#D97706' },
  { label: 'Dark', value: '#0F172A' },
];

export const LiveMeetWhiteboard: React.FC<LiveMeetWhiteboardProps> = ({
  strokes,
  canClear,
  onAddStroke,
  onUndo,
  onClear,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const currentPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [penColor, setPenColor] = useState('#1D4ED8');
  const [penWidth, setPenWidth] = useState(3);
  const [isEraser, setIsEraser] = useState(false);

  const activeColor = isEraser ? '#FFFFFF' : penColor;
  const activeWidth = isEraser ? 14 : penWidth;

  const redrawAll = (draftPoints?: Array<{ x: number; y: number }>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Subtle dot grid for clean diagramming
    ctx.fillStyle = '#E2E8F0';
    for (let gx = 24; gx < w; gx += 28) {
      for (let gy = 24; gy < h; gy += 28) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    const drawStroke = (points: Array<{ x: number; y: number }>, color: string, width: number) => {
      if (points.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(points[0].x * w, points[0].y * h);
      for (let i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i].x * w, points[i].y * h);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const st of strokes) {
      drawStroke(st.points, st.color, st.width);
    }
    if (draftPoints && draftPoints.length >= 2) {
      drawStroke(draftPoints, activeColor, activeWidth);
    }
  };

  useEffect(() => {
    redrawAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    currentPointsRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    const pts = currentPointsRef.current;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return;
    pts.push(pt);
    if (pts.length > 480) return;
    redrawAll(pts);
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = currentPointsRef.current;
    currentPointsRef.current = [];
    if (pts.length >= 2) {
      void onAddStroke({ color: activeColor, width: activeWidth, points: pts });
    }
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `eltnoy-whiteboard-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="rounded-2xl bg-white text-[#0B224B] border border-sky-200 shadow-xl overflow-hidden flex flex-col">
      <div className="bg-gradient-to-r from-[#0B2A6B] to-[#13429A] text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PenTool className="w-4 h-4 text-sky-300" />
          <span className="text-xs font-black">Live Interactive Whiteboard</span>
          <span className="text-[10px] bg-white/15 px-2 py-0.5 rounded-full font-bold">
            {strokes.length} strokes synced
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PEN_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => {
                setIsEraser(false);
                setPenColor(c.value);
              }}
              title={c.label}
              aria-label={c.label}
              className={`w-5 h-5 rounded-full border-2 transition ${
                !isEraser && penColor === c.value ? 'border-amber-300 scale-110' : 'border-white/40'
              }`}
              style={{ backgroundColor: c.value }}
            />
          ))}
          <select
            value={penWidth}
            onChange={(e) => {
              setIsEraser(false);
              setPenWidth(Number(e.target.value));
            }}
            className="rounded-md bg-white/15 text-white text-[11px] font-bold px-1.5 py-0.5 border border-white/25"
            aria-label="Stroke width"
          >
            <option value={2} className="text-slate-900">Thin</option>
            <option value={4} className="text-slate-900">Medium</option>
            <option value={8} className="text-slate-900">Bold</option>
          </select>
          <button
            type="button"
            onClick={() => setIsEraser((v) => !v)}
            className={`p-1.5 rounded-lg text-xs transition ${
              isEraser ? 'bg-amber-400 text-[#0B224B]' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
            title="Eraser"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onUndo()}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
            title="Undo last stroke"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          {canClear && (
            <button
              type="button"
              onClick={() => void onClear()}
              className="p-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-600 text-white"
              title="Clear whiteboard"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={downloadPng}
            className="p-1.5 rounded-lg bg-emerald-500/80 hover:bg-emerald-600 text-white"
            title="Download PNG"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
              title="Close Whiteboard"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="relative bg-white w-full aspect-[16/9] max-h-[380px] touch-none select-none">
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full h-full cursor-crosshair block"
        />
      </div>
    </div>
  );
};
