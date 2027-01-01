'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
  label?: string;
  sublabel?: string;
}

/**
 * Generates crisp real vector SVG QR codes (never blurry raster blocks or placeholders).
 */
export function QrCodeBox({ value, size = 196, label, sublabel }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      color: { dark: '#0e1310', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [value]);

  return (
    <div className="kassa-card inline-flex flex-col items-center gap-2.5 p-4">
      {svgMarkup ? (
        <div
          role="img"
          aria-label={label || 'Parano1d payment QR code'}
          style={{ width: size, height: size }}
          className="block overflow-hidden rounded border border-[var(--color-rule)] bg-white [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div
          style={{
            width: size,
            height: size,
            background: 'var(--color-paper-2)',
            color: 'var(--color-muted)',
          }}
          className="flex items-center justify-center rounded text-xs font-mono"
        >
          Generating QR...
        </div>
      )}
      {label ? (
        <span className="text-xs font-semibold text-[var(--color-ink)]">{label}</span>
      ) : null}
      {sublabel ? (
        <span className="max-w-[230px] text-center font-mono text-[11px] leading-snug text-[var(--color-muted)] break-all">
          {sublabel}
        </span>
      ) : null}
    </div>
  );
}
