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
      <rect width="220" height="220" fill="var(--color-ink)" />
      <rect x="44" y="34" width="32" height="152" fill="var(--color-paper)" />
      <polygon points="82,110 144,34 178,34 110,114" fill="var(--color-paper)" />
      <polygon points="102,104 132,104 180,186 144,186" fill="var(--color-paper)" />
      <rect x="150" y="96" width="26" height="26" fill="var(--color-accent)" />
    </svg>
  );
}
