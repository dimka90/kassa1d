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
      <rect width="220" height="220" rx="44" fill="var(--color-accent)" />
      <rect x="46" y="38" width="30" height="144" rx="6" fill="var(--color-accent-ink)" />
      <polygon points="82,110 142,38 176,38 110,114" fill="var(--color-accent-ink)" />
      <polygon points="100,104 130,104 178,182 142,182" fill="var(--color-accent-ink)" />
      <circle cx="164" cy="108" r="15" fill="var(--color-accent-2)" />
    </svg>
  );
}
