export function KassaLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="220" height="220" rx="52" fill="var(--color-accent)" />
      <rect x="48" y="40" width="30" height="140" rx="8" fill="var(--color-accent-ink)" />
      <polygon points="84,110 144,40 178,40 112,114" fill="var(--color-accent-ink)" />
      <polygon points="102,104 132,104 180,180 144,180" fill="var(--color-accent-ink)" />
    </svg>
  );
}
