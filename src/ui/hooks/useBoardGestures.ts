import { useCallback, useEffect, useRef, useState } from 'react';
import { MARGIN, MAX_ZOOM, MIN_ZOOM, PLACEMENT_OFFSET_PX, VB } from '../../constants.js';

interface PinchState {
  dist: number;
  center: { x: number; y: number };
  zoom: number;
  panX: number;
  panY: number;
}

export interface PlacementPreview {
  readonly gx: number;
  readonly gy: number;
  readonly pointerType: string;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function midpoint(a: { x: number; y: number }, b: { x: number; y: number }) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function useBoardGestures(
  viewportRef: React.RefObject<HTMLDivElement>,
  svgRef: React.RefObject<SVGSVGElement>,
  boardSize: number,
  onCommit: (gx: number, gy: number) => void,
  disabled = false,
) {
  const [zoom, setZoomState] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [preview, setPreviewState] = useState<PlacementPreview | null>(null);

  const previewRef = useRef<PlacementPreview | null>(null);
  function setPreview(p: PlacementPreview | null) {
    previewRef.current = p;
    setPreviewState(p);
  }

  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const primaryId = useRef<number | null>(null);
  const primaryCancelled = useRef(false);
  const pinchState = useRef<PinchState | null>(null);

  const maxPanFor = useCallback(
    (z: number) => {
      const vp = viewportRef.current;
      const size = vp ? vp.clientWidth : 560;
      return Math.max(0, ((z - 1) * size) / 2);
    },
    [viewportRef],
  );

  const setZoom = useCallback(
    (newZoom: number) => {
      const clamped = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
      const mp = maxPanFor(clamped);
      setPanX((px) => (clamped === MIN_ZOOM ? 0 : clamp(px, -mp, mp)));
      setPanY((py) => (clamped === MIN_ZOOM ? 0 : clamp(py, -mp, mp)));
      setZoomState(clamped);
    },
    [maxPanFor],
  );

  const resetZoom = useCallback(() => {
    setZoomState(1);
    setPanX(0);
    setPanY(0);
  }, []);

  const clientToGrid = useCallback(
    (clientX: number, clientY: number, pointerType: string): { gx: number; gy: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;

      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      // Offset touch input so the placement target
      // matches the visually offset ghost stone.
      const adjustedY = pointerType === 'mouse' ? clientY : clientY - PLACEMENT_OFFSET_PX;

      const relX = (clientX - rect.left) / rect.width;
      const relY = (adjustedY - rect.top) / rect.height;

      if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;

      const vbX = relX * VB;
      const vbY = relY * VB;

      const step = (VB - 2 * MARGIN) / (boardSize - 1);

      const gx = Math.round((vbX - MARGIN) / step);
      const gy = Math.round((vbY - MARGIN) / step);

      if (gx < 0 || gx >= boardSize || gy < 0 || gy >= boardSize) {
        return null;
      }

      return { gx, gy };
    },
    [svgRef, boardSize],
  );

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    function resetGestureTracking() {
      pinchState.current = null;
      primaryId.current = null;
      primaryCancelled.current = false;
    }

    function onPointerDown(e: PointerEvent) {
      if (disabled) return;
      try {
        vp!.setPointerCapture(e.pointerId);
      } catch {
      }
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.current.size === 1) {
        primaryId.current = e.pointerId;
        primaryCancelled.current = false;
        const grid = clientToGrid(e.clientX, e.clientY, e.pointerType);
        setPreview(grid ? { ...grid, pointerType: e.pointerType } : null);
      } else if (activePointers.current.size === 2) {
        // A second finger means this is a pinch or pan rather than placement
        primaryCancelled.current = true;
        setPreview(null);
        const pts = [...activePointers.current.values()];
        pinchState.current = {
          dist: dist(pts[0], pts[1]),
          center: midpoint(pts[0], pts[1]),
          zoom,
          panX,
          panY,
        };
      }
    }

    function onPointerMove(e: PointerEvent) {
      if (!activePointers.current.has(e.pointerId)) return;
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.current.size >= 2 && pinchState.current) {
        const pts = [...activePointers.current.values()];
        const newDist = dist(pts[0], pts[1]);
        const newCenter = midpoint(pts[0], pts[1]);
        const scaleFactor = newDist / pinchState.current.dist;
        const newZoom = clamp(pinchState.current.zoom * scaleFactor, MIN_ZOOM, MAX_ZOOM);
        const dCx = newCenter.x - pinchState.current.center.x;
        const dCy = newCenter.y - pinchState.current.center.y;
        const mp = maxPanFor(newZoom);
        const nx = newZoom === MIN_ZOOM ? 0 : clamp(pinchState.current.panX + dCx, -mp, mp);
        const ny = newZoom === MIN_ZOOM ? 0 : clamp(pinchState.current.panY + dCy, -mp, mp);
        setZoomState(newZoom);
        setPanX(nx);
        setPanY(ny);
      } else if (
        activePointers.current.size === 1 &&
        e.pointerId === primaryId.current &&
        !primaryCancelled.current
      ) {
        const grid = clientToGrid(e.clientX, e.clientY, e.pointerType);
        setPreview(grid ? { ...grid, pointerType: e.pointerType } : null);
      }
    }

    function endPointer(e: PointerEvent) {
      try {
        vp!.releasePointerCapture(e.pointerId);
      } catch {
      }
      const wasPrimary = e.pointerId === primaryId.current;
      activePointers.current.delete(e.pointerId);

      if (wasPrimary) {
        const p = previewRef.current;
        setPreview(null);
        if (!primaryCancelled.current && p && !disabled) onCommit(p.gx, p.gy);
      }

      if (activePointers.current.size === 0) {
        resetGestureTracking();
      } else if (activePointers.current.size === 1) {
        pinchState.current = null;
        primaryId.current = null;
        primaryCancelled.current = true;
      }
    }

    function onPointerCancel(e: PointerEvent) {
      const wasPrimary = e.pointerId === primaryId.current;
      activePointers.current.delete(e.pointerId);
      if (wasPrimary) setPreview(null);
      if (activePointers.current.size === 0) resetGestureTracking();
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = -e.deltaY * 0.0025;
      setZoom(zoom + delta * zoom);
    }

    vp.addEventListener('pointerdown', onPointerDown);
    vp.addEventListener('pointermove', onPointerMove);
    vp.addEventListener('pointerup', endPointer);
    vp.addEventListener('pointercancel', onPointerCancel);
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      vp.removeEventListener('pointerdown', onPointerDown);
      vp.removeEventListener('pointermove', onPointerMove);
      vp.removeEventListener('pointerup', endPointer);
      vp.removeEventListener('pointercancel', onPointerCancel);
      vp.removeEventListener('wheel', onWheel);
    };
  }, [viewportRef, zoom, panX, panY, disabled, clientToGrid, onCommit, maxPanFor, setZoom]);

  return { zoom, panX, panY, setZoom, resetZoom, preview };
}
