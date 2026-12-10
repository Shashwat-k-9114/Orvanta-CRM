// Barcodes: phone/webcam scanning, USB/Bluetooth scanners and printable labels.
import { useEffect, useRef, useState } from 'react';
import { Sheet } from './ui';

/** Live camera scanning. The decoder is loaded only when someone opens it. */
export function CameraScanner({ onCode, onClose }) {
  const video = useRef(null);
  const handler = useRef(onCode);
  handler.current = onCode;
  const [error, setError] = useState('');
  const [last, setLast] = useState('');
  useEffect(() => {
    let controls;
    let closed = false;
    let seen = { code: '', at: 0 };
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (result) => {
          if (!result) return;
          const code = result.getText();
          // The camera sees the same label many times a second; count it once.
          const now = Date.now();
          if (code === seen.code && now - seen.at < 2500) { seen.at = now; return; }
          seen = { code, at: now };
          navigator.vibrate?.(60);
          setLast(code);
          handler.current(code);
        });
        if (closed) controls.stop();
      } catch (e) {
        setError(e.name === 'NotAllowedError' ? 'Camera permission was refused. Allow it in your browser settings.' : 'No camera is available. Use a USB scanner or type the code.');
      }
    })();
    return () => { closed = true; controls?.stop(); };
  }, []);
  return (
    <Sheet title="Scan barcodes" onClose={onClose}>
      {error ? <p className="late">{error}</p> : <video ref={video} className="scan-video" muted playsInline />}
      <p className="muted" aria-live="polite">{last ? `Last read: ${last}` : 'Hold the barcode steady inside the picture.'}</p>
      <button type="button" className="b primary block" onClick={onClose}>Done</button>
    </Sheet>
  );
}

/** A hardware scanner types very fast and ends with Enter. Catch that even when no box is focused. */
export function useHardwareScanner(onCode) {
  const handler = useRef(onCode);
  handler.current = onCode;
  useEffect(() => {
    let buffer = '';
    let at = 0;
    const key = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
      const now = performance.now();
      if (now - at > 80) buffer = '';
      at = now;
      if (e.key === 'Enter') {
        if (buffer.length >= 4) { e.preventDefault(); handler.current(buffer); }
        buffer = '';
      } else if (e.key.length === 1) buffer += e.key;
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
}

export const findByCode = (products, code) => {
  const term = String(code).trim().toLowerCase();
  return products.find((p) => [p.barcode, p.sku].some((v) => v && String(v).toLowerCase() === term));
};

export function BarcodeImage({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    import('jsbarcode').then(({ default: draw }) => {
      if (!live) return;
      try { draw(ref.current, value, { format: 'CODE128', height: 40, width: 1.6, fontSize: 12, margin: 6 }); } catch { /* unprintable characters */ }
    });
    return () => { live = false; };
  }, [value]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} />;
}
