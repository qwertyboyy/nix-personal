export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        n<span>↗</span>
      </span>
      {!compact && (
        <>
          <span className="brand-word">
            nix<span>.</span>
          </span>
          <span className="brand-label">WORKSPACE</span>
        </>
      )}
    </div>
  );
}
