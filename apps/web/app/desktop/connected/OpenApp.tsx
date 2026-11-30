"use client";

import { useEffect } from "react";

/** Abre o app (devpulse://) automaticamente, com link de reserva. */
export function OpenApp({ href }: { href: string }) {
  useEffect(() => {
    window.location.href = href;
  }, [href]);
  return (
    <a href={href} className="btn-primary w-full">
      Abrir o DevPulse Desktop
    </a>
  );
}
