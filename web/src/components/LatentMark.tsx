interface LatentMarkProps {
  className?: string;
}

/**
 * Latent Optical Aperture Mark (64x64 architectural grid):
 *   - Primary L-aperture: public ledger boundary (#F2F5FA)
 *   - Counter-aperture: separated private witness (#C4D2E8)
 *   - Central cobalt prism: verified BN254 pairing unity (#4C9AFF)
 */
export function LatentMark({ className = "w-6 h-6" }: LatentMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polygon points="6,6 15,6 15,49 58,49 58,58 6,58" fill="#F2F5FA" />
      <polygon points="27,6 58,6 58,37 49,37 49,15 27,15" fill="#C4D2E8" />
      <polygon points="32,22.5 41.5,32 32,41.5 22.5,32" fill="#4C9AFF" />
    </svg>
  );
}
