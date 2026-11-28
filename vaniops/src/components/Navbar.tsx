'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Mic,
  BarChart3,
  FileCheck2,
  BookOpen,
  ShieldAlert,
  LogOut,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { ROLE_META, SITE_LABELS, type UserSession } from '@/lib/types';

interface NavbarProps {
  user: UserSession;
  allPersonas?: UserSession[];
}

const NAV_ITEMS = [
  { href: '/workspace', label: 'Voice Studio', icon: Mic },
  { href: '/analytics', label: 'KPI Explorer', icon: BarChart3 },
  { href: '/decisions', label: 'Decision Briefs', icon: FileCheck2 },
  { href: '/knowledge', label: 'Knowledge Vault', icon: BookOpen },
  { href: '/admin/access', label: 'RBAC & Audit', icon: ShieldAlert },
];

export function Navbar({ user, allPersonas = [] }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const meta = ROLE_META[user.role];
  const visibleLinks = NAV_ITEMS.filter((item) =>
    meta.allowedRoutes.includes(item.href)
  );

  async function switchPersona(personaId: string) {
    setSwitching(true);
    setMenuOpen(false);
    await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoPersonaId: personaId }),
    });
    router.refresh();
    setSwitching(false);
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F1E3D] text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/workspace" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A73E8] text-white font-bold shadow">
              <Mic className="h-4 w-4" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">VaniOps</span>
              <span className="ml-2 hidden rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-200 sm:inline-block">
                Gemini 3.8 Live
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {visibleLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              disabled={switching}
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 rounded-lg border border-blue-400/40 bg-[#1A73E8]/25 px-3 py-1.5 text-left text-xs transition hover:bg-[#1A73E8]/40"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              <div className="leading-tight">
                <div className="font-semibold text-white">
                  {user.name}{' '}
                  <span className="text-blue-200">({meta.shortLabel})</span>
                </div>
                <div className="text-[10px] text-slate-300">
                  {SITE_LABELS[user.siteId]} · {user.allowedTiers.length} Tiers
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
            </button>

            {menuOpen && allPersonas.length > 0 && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Switch Enterprise Persona (Live RBAC Demo)
                </div>
                {allPersonas.map((p) => {
                  const isCurrent = p.id === user.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => switchPersona(p.id)}
                      className={`mt-1 flex w-full flex-col rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        isCurrent
                          ? 'bg-blue-50 ring-1 ring-blue-300'
                          : 'hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{p.name}</span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {ROLE_META[p.role].shortLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {SITE_LABELS[p.siteId]} · {p.allowedTiers.map((t) => t.slice(0, 2)).join(', ')}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
