export default function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <ellipse cx="22" cy="41" rx="15" ry="3.6" fill="#0a2219" opacity=".7" />
      <ellipse cx="22" cy="40" rx="13" ry="3" fill="var(--brass)" />
      <ellipse cx="22" cy="39.6" rx="4" ry="1" fill="#0a2219" />
      <path d="M22 8v31" stroke="var(--ivory)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M23 8.5 37 14 23 19.5Z" fill="var(--flag)" />
      <path d="M23 8.5 37 14 23 19.5Z" fill="url(#lg)" opacity=".35" />
      <defs>
        <linearGradient id="lg" x1="0" x2="1"><stop offset="0" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient>
      </defs>
    </svg>
  );
}
