"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

type SiteShellProps = {
  children: ReactNode;
  navbar: ReactNode;
  footer: ReactNode;
  loader: ReactNode;
  scrollReveal: ReactNode;
  chatWidget: ReactNode;
};

export default function SiteShell({
  children,
  navbar,
  footer,
  loader,
  scrollReveal,
  chatWidget,
}: SiteShellProps) {
  const pathname = usePathname();
  const isWelcomePage = pathname === "/welcome";

  if (isWelcomePage) {
    return <main id="main">{children}</main>;
  }

  return (
    <>
      {loader}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      {navbar}
      <main id="main">{children}</main>
      {footer}
      {scrollReveal}
      {chatWidget}
    </>
  );
}
