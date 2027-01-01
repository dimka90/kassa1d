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
 * Generates crisp real vector SVG QR codes printed in warm Specimen ink on oat paper.
 */
export function QrCodeBox({ value, size = 196, label, sublabel }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      color: { dark: '#181512', light: '#f6f0e4' },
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
    <div className="inline-flex flex-col items-center gap-3 border border-[var(--color-rule-2)] bg-[var(--color-paper)] p-4">
      {svgMarkup ? (
        <div
          role="img"
          aria-label={label || 'Parano1d payment QR code'}
          style={{ width: size, height: size }}
          className="block overflow-hidden border border-[var(--color-rule)] bg-[var(--color-paper)] [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center border border-[var(--color-rule)] bg-[var(--color-paper-2)] font-mono text-xs text-[var(--color-muted)]"
        >
          Generating QR…
        </div>
      )}
      {label ? (
        <span className="text-xs font-medium text-[var(--color-ink)]">{label}</span>
      ) : null}
      {sublabel ? (
        <span className="max-w-[230px] text-center font-mono text-xs leading-snug text-[var(--color-muted)] break-all">
          {sublabel}
        </span>
      ) : null}
    </div>
  );
}
