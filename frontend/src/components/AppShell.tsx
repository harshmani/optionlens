'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearAuthSession, getStoredToken, getStoredUser } from '@/lib/api';
import { AuthUser } from '@/types/optionlens';

const NAV_ITEMS = [
  { href: '/upload', label: 'Option chain', index: '01' },
  { href: '/builder', label: 'Strategy builder', index: '02' },
  { href: '/results', label: 'Results', index: '03' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    const storedUser = getStoredUser();
    if (!token || !storedUser) {
      router.replace('/');
      return;
    }
    setUser(storedUser);
    setReady(true);
  }, [router]);

  const handleLogout = () => {
    clearAuthSession();
    router.push('/');
  };

  if (!ready) {
    return (
      <div className="container session-loader">
        Checking session...
      </div>
    );
  }

  return (
    <div>
      <header className="app-header">
        <div className="app-header-inner">
          <Link href="/upload" className="brand" aria-label="OptionLens home">
            <span className="brand-mark">OL</span>
            <span>Option<span className="brand-accent">Lens</span></span>
          </Link>
          <nav className="app-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`app-nav-link${active ? ' active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="nav-index">{item.index}</span>
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="account-area">
            <span className="account-email">{user?.email}</span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="container">{children}</main>
    </div>
  );
}
