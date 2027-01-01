'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Tabs between sibling pages (uses the .seg style). `n` shows a small count. */
export function SubNav({ items, label }: { items: { h: string; l: string; n?: number }[]; label: string }) {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  // On phones the tabs scroll sideways: bring the current one into view.
  useEffect(() => { ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [path]);
  return (
    <nav ref={ref} className="seg subnav" aria-label={label}>
      {items.map((x) => (
        <Link key={x.h} href={x.h} aria-current={path === x.h ? 'page' : undefined}>
          {x.l}{x.n ? <span className="nb">{x.n}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
