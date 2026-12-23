type LogoProps = { className?: string; decorative?: boolean };

/** ECDAT's official symbol, extracted from the supplied brand artwork. */
export function EcdatMark({ className = "", decorative = false }: LogoProps) {
  return <img src="/brand/ecdat-mark.webp" width={256} height={256} alt={decorative ? "" : "ECDAT"} className={`ecdat-logo-mark ${className}`} draggable={false} />;
}

export function EcdatWordmark({ className = "", decorative = false }: LogoProps) {
  return <img src="/brand/ecdat-wordmark.webp" width={592} height={96} alt={decorative ? "" : "ECDAT"} className={`ecdat-logo-wordmark ${className}`} draggable={false} />;
}
