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
 * Generates crisp real vector SVG QR codes printed in deep slate ink on warm bone paper.
 */
export function QrCodeBox({ value, size = 196, label, sublabel }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      color: { dark: '#1a1c26', light: '#faf9f5' },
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
    <div className="inline-flex flex-col items-center gap-3 rounded-[var(--radius-inner)] border border-[var(--color-well-rule)] bg-[var(--color-card)] p-4 text-[var(--color-well-ink)]">
      {svgMarkup ? (
        <div
          role="img"
          aria-label={label || 'Parano1d payment QR code'}
          style={{ width: size, height: size }}
          className="block overflow-hidden rounded-md border border-[var(--color-well-rule)] bg-[var(--color-card)] [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-md border border-[var(--color-well-rule)] bg-[var(--color-well)] font-mono text-xs text-[var(--color-well-muted)]"
        >
          Generating QR…
        </div>
      )}
      {label ? (
        <span className="text-xs font-semibold text-[var(--color-well-ink)]">{label}</span>
      ) : null}
      {sublabel ? (
        <span className="max-w-[230px] text-center font-mono text-xs leading-snug text-[var(--color-well-muted)] break-all">
          {sublabel}
        </span>
      ) : null}
    </div>
  );
}
