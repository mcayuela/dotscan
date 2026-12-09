import { memo } from "react";

export const Logo = memo(function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo">
      <img src="/icon-192.png" alt="" width={size} height={size} className="logo-icon" decoding="async" />
      <span className="logo-word" aria-hidden="true">
        Dot<span>Scan</span>
      </span>
      <span className="sr-only">DotScan</span>
    </span>
  );
});
