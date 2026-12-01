import { useEffect, useRef } from 'react';
import { pointerToFrame, selectionRect } from '../services/vision/ocrSelection.js';

/**
 * Shows one captured frame and lets the user drag a rectangle around the printed text.
 * The frame canvas is drawn for this selection only. It is not saved or uploaded.
 */
export function LabelRegionPicker({ frame, selection, disabled, onSelection, onCommit }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frame) return;
    canvas.width = frame.width;
    canvas.height = frame.height;
    const context = canvas.getContext?.('2d');
    if (!context?.drawImage) return;
    context.drawImage(frame, 0, 0, frame.width, frame.height);
    if (!selection || selection.width < 1 || selection.height < 1) return;
    context.fillStyle = 'rgba(245, 197, 24, 0.28)';
    context.strokeStyle = '#f5c518';
    context.lineWidth = Math.max(2, Math.round(frame.width / 220));
    context.fillRect(selection.left, selection.top, selection.width, selection.height);
    context.strokeRect(selection.left, selection.top, selection.width, selection.height);
  }, [frame, selection]);

  function pointFrom(event) {
    return pointerToFrame(event, event.currentTarget, frame.width, frame.height);
  }

  function onPointerDown(event) {
    if (disabled || !frame) return;
    if (typeof event.currentTarget.setPointerCapture === 'function' && event.pointerId != null) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // The selection still follows the pointer when capture is unavailable.
      }
    }
    const point = pointFrom(event);
    dragRef.current = point;
    onSelection(selectionRect(point, point, frame.width, frame.height));
  }

  function onPointerMove(event) {
    if (!dragRef.current || disabled || !frame) return;
    onSelection(selectionRect(dragRef.current, pointFrom(event), frame.width, frame.height));
  }

  function onPointerUp(event) {
    if (!dragRef.current || !frame) return;
    const next = selectionRect(dragRef.current, pointFrom(event), frame.width, frame.height);
    dragRef.current = null;
    onSelection(next);
    onCommit?.(next);
  }

  if (!frame) return null;

  return (
    <canvas
      ref={canvasRef}
      className="ocr-selection"
      aria-label="Captured frame. Drag to select the printed text."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
