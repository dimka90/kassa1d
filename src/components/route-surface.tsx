'use client';

import { usePathname } from 'next/navigation';

export function RouteSurface({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/';

  return (
    <div className={isHome ? 'flex min-h-screen flex-col' : 'kassa-app-surface flex min-h-screen flex-col'}>
      {children}
    </div>
  );
}
