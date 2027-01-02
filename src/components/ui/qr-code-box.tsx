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
 * Generates crisp vector SVG QR codes printed in obsidian ink on clean white paper.
 */
export function QrCodeBox({ value, size = 216, label, sublabel }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      color: { dark: '#15171a', light: '#ffffff' },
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
    <div className="inline-flex flex-col items-center gap-2.5 rounded-2xl border border-[var(--color-rule)] bg-white p-4 text-[var(--color-ink)]">
      {svgMarkup ? (
        <div
          role="img"
          aria-label={label || 'Parano1d payment QR code'}
          style={{ width: size, height: size }}
          className="block overflow-hidden [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-lg bg-[var(--color-paper)] font-mono text-xs text-[var(--color-muted)]"
        >
          Generating QR…
        </div>
      )}
      {label ? (
        <span className="text-xs font-semibold text-[var(--color-ink)]">{label}</span>
      ) : null}
      {sublabel ? (
        <span className="max-w-[240px] text-center font-mono text-xs leading-snug text-[var(--color-muted)] break-all">
          {sublabel}
        </span>
      ) : null}
    </div>
  );
}
