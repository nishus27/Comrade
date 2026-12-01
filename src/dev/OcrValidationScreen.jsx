import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button.jsx';
import { LabelRegionPicker } from './LabelRegionPicker.jsx';
import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { CameraService } from '../services/vision/CameraService.js';
import { compareLabelSelection, compareNativeFrames, compareOcrVariants, readOcrMode } from '../services/vision/ocrExperiment.js';
import { assessImageQuality } from '../services/vision/ocrSelection.js';
import { OCRService } from '../services/vision/OCRService.js';

const ERROR_TEXT = {
  permission_denied: 'Camera permission was denied.',
  camera_missing: 'No camera was found.',
  camera_unavailable: 'The camera could not be started.',
  unsupported_browser: 'This browser cannot open a camera.',
  camera_off: 'Start the camera before capturing a frame.',
  frame_not_ready: 'The camera frame is not ready yet. Wait a moment and try again.',
  frame_capture_failed: 'The frame could not be captured.',
  model_missing: 'The local English OCR files could not be loaded.',
  worker_failed: 'English OCR failed before it could read the frame.',
  cancelled: 'Recognition was cancelled.',
  disposed: 'The OCR worker has been closed.',
  invalid_image: 'The captured frame could not be read.',
  scale_unavailable: 'The frame could not be prepared for OCR.',
  selection_too_small: 'Select a larger area of the printed text.',
  selection_unreadable: 'The selected region could not be copied from the frame.',
};

/**
 * Development-only check for printed English.
 * It uses one CameraService stream and the existing OCRService.
 * The captured canvas is released after recognition and is never stored or uploaded.
 */
export function OcrValidationScreen({ camera: cameraProp, ocr: ocrProp } = {}) {
  const owned = useRef(null);
  if (!owned.current) {
    owned.current = {
      camera: cameraProp ?? new CameraService(),
    };
  }
  const camera = owned.current.camera;
  const ocrRef = useRef(ocrProp ?? null);
  const videoRef = useRef(null);
  const readingRef = useRef(false);
  const jobRef = useRef(0);
  const mountedRef = useRef(true);
  const [cameraStatus, setCameraStatus] = useState(() => camera.getStatus());
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [resolutionRows, setResolutionRows] = useState([]);
  const [resolutionNote, setResolutionNote] = useState('');
  const [modeRows, setModeRows] = useState([]);
  const [modeNote, setModeNote] = useState('');
  const [trackInfo, setTrackInfo] = useState(null);
  const [frameSize, setFrameSize] = useState(null);
  const heldFrame = useRef(null);
  const [heldSize, setHeldSize] = useState(null);
  const [selection, setSelection] = useState(null);
  const [labelWarnings, setLabelWarnings] = useState([]);
  const [labelRows, setLabelRows] = useState([]);
  const [enhanceCrop, setEnhanceCrop] = useState(true);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = camera.subscribe((status) => {
      if (mountedRef.current) setCameraStatus(status);
    });
    const stopCameraTracks = () => camera.stop();
    window.addEventListener('pagehide', stopCameraTracks);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', stopCameraTracks);
      unsubscribe();
      stopCameraTracks();
      releaseCanvas(heldFrame.current);
      heldFrame.current = null;
    };
  }, [camera]);

  useEffect(() => {
    const service = ocrProp ?? new OCRService();
    ocrRef.current = service;
    return () => {
      if (ocrRef.current === service) ocrRef.current = null;
      void service.dispose();
    };
  }, [ocrProp]);

  useEffect(() => {
    const video = videoRef.current;
    camera.attachVideo(video);
    return () => camera.detachVideo(video);
  }, [camera, cameraStatus.active]);

  async function startCamera() {
    setError(null);
    const result = await camera.open();
    if (!mountedRef.current) return;
    if (!result?.ok) {
      setTrackInfo(null);
      setError(result?.error ?? { code: 'camera_unavailable', message: 'camera_unavailable' });
      return;
    }
    setTrackInfo(camera.getVideoTrackInfo?.() ?? null);
  }

  function stopCamera() {
    const wasReading = readingRef.current;
    jobRef.current += 1;
    readingRef.current = false;
    if (wasReading) void ocrRef.current?.cancel();
    camera.stop();
    setTrackInfo(null);
    releaseHeldFrame();
    setReading(false);
    if (wasReading) setError({ code: 'cancelled', message: 'cancelled' });
  }

  function releaseHeldFrame() {
    releaseCanvas(heldFrame.current);
    heldFrame.current = null;
    if (!mountedRef.current) return;
    setHeldSize(null);
    setSelection(null);
    setLabelWarnings([]);
  }

  function captureLabelFrame() {
    if (readingRef.current) return;
    setError(null);
    const frame = camera.captureFrame();
    if (!frame?.ok || !frame.canvas) {
      setError(frame?.error ?? { code: 'frame_capture_failed', message: 'frame_capture_failed' });
      return;
    }
    releaseCanvas(heldFrame.current);
    heldFrame.current = frame.canvas;
    setHeldSize({ width: frame.width, height: frame.height });
    setSelection(null);
    setLabelRows([]);
    setLabelWarnings(assessImageQuality(frame.canvas));
  }

  function commitSelection(next) {
    setSelection(next);
    if (!heldFrame.current) return;
    setLabelWarnings(assessImageQuality(heldFrame.current, next?.usable ? next : null));
  }

  async function readSelection() {
    if (readingRef.current || !heldFrame.current || !selection?.usable) return;
    const job = jobRef.current + 1;
    jobRef.current = job;
    readingRef.current = true;
    setReading(true);
    setProgress(enhanceCrop
      ? 'Reading the original frame, the selected crop, and the contrast crop.'
      : 'Reading the original frame and the selected crop.');
    setError(null);
    setLabelRows([]);
    const source = heldFrame.current;
    try {
      const comparison = await compareLabelSelection(ocrRef.current, source, selection, {
        enhance: enhanceCrop,
        isCancelled: () => job !== jobRef.current || !mountedRef.current,
        onRow: (row) => {
          if (job !== jobRef.current || !mountedRef.current) return;
          setLabelRows((current) => current.concat(row));
        },
      });
      if (!mountedRef.current || job !== jobRef.current || comparison.cancelled) return;
      if (!comparison.ok) {
        setError(comparison.error ?? { code: 'worker_failed', message: 'worker_failed' });
      }
    } finally {
      finishReading(job);
    }
  }

  async function capture() {
    if (readingRef.current) return;
    const job = jobRef.current + 1;
    jobRef.current = job;
    readingRef.current = true;
    setReading(true);
    setProgress('Reading the same captured frame.');
    setError(null);
    setRows([]);
    setFrameSize(null);
    const frame = camera.captureFrame();
    if (!frame?.ok || !frame.canvas) {
      if (job === jobRef.current) {
        readingRef.current = false;
        setReading(false);
        setProgress('');
        setError(frame?.error ?? { code: 'frame_capture_failed', message: 'frame_capture_failed' });
      }
      return;
    }
    const width = frame.width;
    const height = frame.height;
    let completed = 0;
    try {
      const comparison = await compareOcrVariants(ocrRef.current, frame.canvas, {
        isCancelled: () => job !== jobRef.current || !mountedRef.current,
        onRow: (row) => {
          if (job !== jobRef.current || !mountedRef.current) return;
          completed += 1;
          setProgress(`Reading the same captured frame. ${completed} settings finished.`);
          setRows((current) => current.concat(row));
        },
      });
      if (!mountedRef.current || job !== jobRef.current || comparison.cancelled) return;
      if (!comparison.ok) {
        setError(comparison.error ?? { code: 'worker_failed', message: 'worker_failed' });
        return;
      }
      setFrameSize({ width, height });
    } finally {
      releaseCanvas(frame.canvas);
      if (job === jobRef.current) {
        readingRef.current = false;
        if (mountedRef.current) {
          setReading(false);
          setProgress('');
        }
      }
    }
  }

  async function compareResolutions() {
    if (readingRef.current) return;
    const job = jobRef.current + 1;
    jobRef.current = job;
    readingRef.current = true;
    setReading(true);
    setProgress('Capturing the current resolution.');
    setError(null);
    setResolutionRows([]);
    setResolutionNote('');
    const first = camera.captureFrame();
    if (!first?.ok || !first.canvas) {
      finishReading(job, first?.error ?? { code: 'frame_capture_failed', message: 'frame_capture_failed' });
      return;
    }
    let second = null;
    try {
      const requested = await camera.requestResolution?.(1280, 720);
      if (job !== jobRef.current || !mountedRef.current) return;
      if (!requested || requested.ok === false) {
        setError(requested?.error ?? { code: 'camera_unavailable', message: 'camera_unavailable' });
        return;
      }
      setTrackInfo(camera.getVideoTrackInfo?.() ?? null);
      const already = requested.alreadyAtTarget || requested.reason === 'already_at_target';
      let samples;
      if (already) {
        setProgress('Already at target resolution.');
        samples = [{
          label: `Already at target resolution ${first.width} × ${first.height}`,
          canvas: first.canvas,
          width: first.width,
          height: first.height,
        }];
      } else {
        setProgress(requested.fallback ? 'The camera stayed at its current resolution.' : 'Capturing the 1280 × 720 frame.');
        second = camera.captureFrame();
        if (!second?.ok || !second.canvas) {
          setError(second?.error ?? { code: 'frame_not_ready', message: 'frame_not_ready' });
          return;
        }
        samples = [
          { label: `Current ${first.width} × ${first.height}`, canvas: first.canvas, width: first.width, height: first.height },
          {
            label: requested.fallback
              ? `1280 × 720 request fell back to ${second.width} × ${second.height}`
              : `Native ${second.width} × ${second.height}`,
            canvas: second.canvas,
            width: second.width,
            height: second.height,
          },
        ];
      }
      const comparison = await compareNativeFrames(ocrRef.current, samples, {
        isCancelled: () => job !== jobRef.current || !mountedRef.current,
        onRow: (row) => {
          if (job !== jobRef.current || !mountedRef.current) return;
          setResolutionRows((current) => current.concat(row));
        },
      });
      if (!mountedRef.current || job !== jobRef.current || comparison.cancelled) return;
      if (!comparison.ok) {
        setError(comparison.error ?? { code: 'worker_failed', message: 'worker_failed' });
        return;
      }
      if (already) {
        setResolutionNote('Already at target resolution. This is one native camera frame. It was not enlarged.');
      } else if (requested.fallback) {
        setResolutionNote('The 1280 × 720 request did not increase the camera frame. Both columns are native captures, not enlarged copies. Compare the words with the printed page.');
      } else {
        setResolutionNote('These are two native captures of the page. They are not enlarged copies. Compare the words with the printed page. Confidence is not accuracy.');
      }
    } finally {
      releaseCanvas(first.canvas);
      releaseCanvas(second?.canvas);
      finishReading(job);
    }
  }

  async function readMode(modeId) {
    if (readingRef.current) return;
    const job = jobRef.current + 1;
    jobRef.current = job;
    readingRef.current = true;
    setReading(true);
    setProgress(modeId === 'label' ? 'Reading the original frame as a product label.' : 'Reading the original frame as a document.');
    setError(null);
    setModeRows([]);
    setModeNote('');
    const frame = camera.captureFrame();
    if (!frame?.ok || !frame.canvas) {
      finishReading(job, frame?.error ?? { code: 'frame_capture_failed', message: 'frame_capture_failed' });
      return;
    }
    try {
      const comparison = await readOcrMode(ocrRef.current, frame.canvas, modeId, {
        isCancelled: () => job !== jobRef.current || !mountedRef.current,
        onRow: (row) => {
          if (job !== jobRef.current || !mountedRef.current) return;
          setModeRows((current) => current.concat(row));
        },
      });
      if (!mountedRef.current || job !== jobRef.current || comparison.cancelled) return;
      if (!comparison.ok) {
        setError(comparison.error ?? { code: 'worker_failed', message: 'worker_failed' });
        return;
      }
      setModeNote(
        modeId === 'label'
          ? 'Product-label mode used the original frame only. PSM 4 is the initial candidate and PSM 6 is the alternative. This check does not interpret the label or recommend a dose. Compare the words with the package. Confidence is not accuracy.'
          : 'Document mode kept the original frame and tried a document crop when a paper region was found. PSM 4 is the initial candidate and PSM 6 is the alternative. Compare the words with the printed page. Confidence is not accuracy.',
      );
    } finally {
      releaseCanvas(frame.canvas);
      finishReading(job);
    }
  }

  function finishReading(job, errorValue) {
    if (job !== jobRef.current) return;
    readingRef.current = false;
    if (!mountedRef.current) return;
    setReading(false);
    setProgress('');
    if (errorValue) setError(errorValue);
  }

  const active = Boolean(cameraStatus.active);
  const errorText = describeError(error);

  return (
    <article className="screen">
      <ScreenHeading title="English OCR test" />
      <p>Development-only English OCR check. This page is absent from the production app.</p>
      <p>Point the existing camera at a printed English page. The frame stays in memory for this read and is not saved or uploaded.</p>
      <section className="camera-panel" aria-labelledby="ocr-camera-title">
        <h2 id="ocr-camera-title">Camera</h2>
        <p className="camera-status">{active ? 'Camera on' : 'Camera off'}</p>
        <div className="camera-stage">
          <div className="camera-frame">
            <video
              ref={videoRef}
              className="camera-preview"
              autoPlay
              muted
              playsInline
              controls={false}
              hidden={!active}
              aria-hidden={active ? undefined : true}
              aria-label="Live camera preview for the English OCR check"
            />
          </div>
          {active ? null : <p className="camera-off">The preview appears after the camera starts.</p>}
        </div>
        <div className="actions" role="group" aria-label="English OCR test controls">
          <Button variant="primary" onClick={startCamera} disabled={active || cameraStatus.opening || reading}>
            Start camera
          </Button>
          <Button variant="secondary" onClick={capture} disabled={!active || reading} aria-busy={reading || undefined}>
            {reading ? 'Reading…' : 'Capture frame and run OCR'}
          </Button>
          <Button variant="secondary" onClick={compareResolutions} disabled={!active || reading}>
            Compare current and 1280 × 720
          </Button>
          <Button variant="secondary" onClick={() => readMode('document')} disabled={!active || reading}>
            Read as document
          </Button>
          <Button variant="secondary" onClick={() => readMode('label')} disabled={!active || reading}>
            Read as product label
          </Button>
          <Button variant="quiet" onClick={stopCamera} disabled={!active && !reading}>
            Stop camera
          </Button>
        </div>
        {trackInfo?.active ? <CameraResolution info={trackInfo} /> : null}
      </section>
      <section aria-labelledby="label-region-title">
        <h2 id="label-region-title">Label region</h2>
        <p>
          Drag around the printed words. The original frame is kept, and only the selected region is cropped.
          The frame stays on this page until you clear it or stop the camera. It is not saved or uploaded.
          This check does not interpret the label or recommend a dose.
        </p>
        <div className="actions" role="group" aria-label="Label region controls">
          <Button variant="secondary" onClick={captureLabelFrame} disabled={!active || reading}>
            Capture label frame
          </Button>
          <Button variant="secondary" onClick={readSelection} disabled={!active || reading || !selection?.usable}>
            Compare selected region
          </Button>
          <Button variant="quiet" onClick={releaseHeldFrame} disabled={!heldSize || reading}>
            Clear captured frame
          </Button>
        </div>
        <label className="ocr-selection-option">
          <input
            type="checkbox"
            checked={enhanceCrop}
            disabled={reading}
            onChange={(event) => setEnhanceCrop(event.target.checked)}
          />
          Grayscale and mild contrast
        </label>
        {heldSize ? (
          <p>
            Captured frame {heldSize.width} × {heldSize.height}.
            {selection?.usable
              ? ` Selection ${selection.width} × ${selection.height} pixels.`
              : ' Drag to select the printed text.'}
          </p>
        ) : (
          <p>No label frame is held.</p>
        )}
        {labelWarnings.map((warning) => (
          <p key={warning.code} role="status">{warning.message}</p>
        ))}
        <LabelRegionPicker
          frame={heldSize ? heldFrame.current : null}
          selection={selection}
          disabled={reading}
          onSelection={setSelection}
          onCommit={commitSelection}
        />
      </section>
      <section aria-labelledby="ocr-result-title" aria-busy={reading || undefined}>
        <h2 id="ocr-result-title">Recognition</h2>
        {reading ? <p role="status">{progress} This can take several seconds.</p> : null}
        {errorText ? (
          <p className="message message--error" role="alert">
            {errorText}
          </p>
        ) : null}
        {frameSize ? (
          <p>
            One frame, {frameSize.width} × {frameSize.height}. Compare the words with the printed page. Confidence is not accuracy.
          </p>
        ) : null}
        {rows.length ? (
          <div className="ocr-comparison">
            <table>
              <caption>OCR comparison for the captured frame. The baseline is the original image with PSM 6.</caption>
              <thead>
                <tr>
                  <th scope="col">Variant</th>
                  <th scope="col">PSM</th>
                  <th scope="col">Quality</th>
                  <th scope="col">Confidence</th>
                  <th scope="col">Initialization</th>
                  <th scope="col">Recognition time</th>
                  <th scope="col">Extracted text</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.variant}-${row.psm ?? 'skipped'}`}>
                    <th scope="row">{row.baseline ? `${row.variant} (baseline)` : row.variant}</th>
                    <td>{row.psm ?? '—'}</td>
                    <RecognitionCells row={row} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reading || errorText ? null : (
          <p>No frame has been read yet.</p>
        )}
        {resolutionRows.length ? (
          <>
            <h2>Native resolution comparison</h2>
            {resolutionNote ? <p>{resolutionNote}</p> : null}
            <div className="ocr-comparison">
              <table>
                <caption>Native camera resolutions with PSM 6 and PSM 4. Document crop is included when a paper region is found.</caption>
                <thead>
                  <tr>
                    <th scope="col">Resolution</th>
                    <th scope="col">Variant</th>
                    <th scope="col">PSM</th>
                    <th scope="col">Quality</th>
                    <th scope="col">Confidence</th>
                    <th scope="col">Initialization</th>
                    <th scope="col">Recognition time</th>
                    <th scope="col">Extracted text</th>
                  </tr>
                </thead>
                <tbody>
                  {resolutionRows.map((row, index) => (
                    <tr key={`${row.resolution}-${row.variant}-${row.psm ?? 'skipped'}-${index}`}>
                      <th scope="row">
                        {row.resolution}
                      </th>
                      <td>{row.variant}</td>
                      <td>{row.psm ?? '—'}</td>
                      <RecognitionCells row={row} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {modeRows.length ? (
          <>
            <h2>Document and product-label modes</h2>
            {modeNote ? <p>{modeNote}</p> : null}
            <div className="ocr-comparison">
              <table>
                <caption>PSM 4 is the initial candidate. PSM 6 is the alternative. Product-label mode does not crop the frame.</caption>
                <thead>
                  <tr>
                    <th scope="col">Mode</th>
                    <th scope="col">Variant</th>
                    <th scope="col">PSM</th>
                    <th scope="col">Quality</th>
                    <th scope="col">Confidence</th>
                    <th scope="col">Initialization</th>
                    <th scope="col">Recognition time</th>
                    <th scope="col">Extracted text</th>
                  </tr>
                </thead>
                <tbody>
                  {modeRows.map((row, index) => (
                    <tr key={`${row.mode}-${row.variant}-${row.psm ?? 'skipped'}-${index}`}>
                      <th scope="row">{row.mode}</th>
                      <td>{row.initialCandidate ? `${row.variant} (initial candidate)` : row.variant}</td>
                      <td>{row.psm ?? '—'}</td>
                      <RecognitionCells row={row} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {labelRows.length ? (
          <>
            <h2>Selected label region</h2>
            <p>
              Original frame, selected crop, and the optional contrast crop. PSM 6 and PSM 11 are compared on each image.
              PSM 4 remains available. Compare the words with the label. Confidence is not word accuracy.
              An empty result is not a successful read.
            </p>
            <div className="ocr-comparison">
              <table>
                <caption>Manual label crop compared with the original frame. The original frame is not changed.</caption>
                <thead>
                  <tr>
                    <th scope="col">Variant</th>
                    <th scope="col">PSM</th>
                    <th scope="col">Quality</th>
                    <th scope="col">Confidence</th>
                    <th scope="col">Initialization</th>
                    <th scope="col">Recognition time</th>
                    <th scope="col">Extracted text</th>
                  </tr>
                </thead>
                <tbody>
                  {labelRows.map((row, index) => (
                    <tr key={`${row.variant}-${row.psm ?? 'skipped'}-${index}`}>
                      <th scope="row">{row.variant}</th>
                      <td>{row.psm ?? '—'}</td>
                      <RecognitionCells row={row} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {[...rows, ...resolutionRows, ...modeRows, ...labelRows].some((row) => row.quality === 'low_confidence') ? (
          <p>Confidence is below 70. Compare this text with the printed page.</p>
        ) : null}
      </section>
    </article>
  );
}

function RecognitionCells({ row }) {
  const emptyRead = row.quality === 'no_text';
  const primary = row.text || (emptyRead ? 'No English text was recognized in this frame.' : row.note || 'No English text was recognized in this frame.');
  const extra = (row.text || emptyRead) && row.note ? row.note : '';
  return (
    <>
      <td>{row.qualityLabel || '—'}</td>
      <td>{row.confidence == null ? '—' : row.confidence}</td>
      <td>{row.initializationMs == null ? '—' : `${row.initializationMs} ms`}</td>
      <td>{row.elapsedMs == null ? '—' : `${row.elapsedMs} ms`}</td>
      <td className="ocr-comparison__text" lang="en">
        <div>{primary}</div>
        {extra ? <div>{extra}</div> : null}
      </td>
    </>
  );
}

function CameraResolution({ info }) {
  const width = info.capabilities?.width;
  const height = info.capabilities?.height;
  const currentWidth = info.preview?.width || info.settings?.width;
  const currentHeight = info.preview?.height || info.settings?.height;
  return (
    <div>
      <h2>Camera resolution</h2>
      <p>
        Current capture: {currentWidth || 'unknown'} × {currentHeight || 'unknown'}. Track settings:{' '}
        {info.settings?.width ?? 'unknown'} × {info.settings?.height ?? 'unknown'}.
      </p>
      {info.capabilitiesAvailable ? (
        <p>
          getCapabilities() reports width {formatRange(width)} and height {formatRange(height)}.
        </p>
      ) : (
        <p>getCapabilities() is not available on this camera track.</p>
      )}
    </div>
  );
}

function formatRange(range) {
  if (!range || (range.min == null && range.max == null)) return 'unreported';
  if (range.min == null) return `up to ${range.max}`;
  if (range.max == null) return `from ${range.min}`;
  return `${range.min}–${range.max}`;
}

function describeError(error) {
  if (!error?.code) return '';
  const summary = ERROR_TEXT[error.code] ?? 'English OCR could not complete.';
  const detail = error.message && error.message !== error.code ? ` ${error.message}` : '';
  return `${summary}${detail}`;
}

export default OcrValidationScreen;

function releaseCanvas(canvas) {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // The frame is already going out of scope.
  }
}
