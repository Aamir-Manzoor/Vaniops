'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Mic,
  ShieldCheck,
  Building2,
  ArrowRight,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  ROLE_META,
  SITE_LABELS,
  TIER_LABELS,
  type UserSession,
} from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const [personas, setPersonas] = useState<UserSession[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/login')
      .then((r) => r.json())
      .then((d) => setPersonas(d.personas || []))
      .catch(() => setError('Failed to load enterprise personas.'));
  }, []);

  async function launchPersona(personaId: string) {
    setLoadingId(personaId);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoPersonaId: personaId }),
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || 'Sign-in failed');
      }
      router.push('/workspace');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
      setLoadingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F1E3D] via-[#132952] to-[#0B1426] px-4 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1A73E8] shadow-lg shadow-blue-900/40">
              <Mic className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">VaniOps</h1>
              <p className="text-sm text-blue-200">
                Voice-Powered Enterprise Operations Knowledge & Decision Agent
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1.5 text-xs font-medium text-blue-100">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Build with Gemini · Track 1 Prototype
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-md sm:p-8">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-white">
                Select an Enterprise Persona to Launch
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Every session issues a signed HTTP-only JWT enforcing server-side
                RBAC across KPIs, documents (L1–L4), and Gemini 3.8 Live tools.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              Zero-Leakage RBAC Active
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-400/40 bg-red-500/20 px-4 py-2.5 text-sm text-red-100">
              {error}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {personas.map((persona) => {
              const meta = ROLE_META[persona.role];
              const isBusy = loadingId === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  disabled={loadingId !== null}
                  onClick={() => launchPersona(persona.id)}
                  className="group flex flex-col justify-between rounded-xl border border-white/15 bg-slate-900/60 p-5 text-left transition hover:border-blue-400/70 hover:bg-slate-900/90 disabled:opacity-60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-white">
                          {persona.name}
                        </div>
                        <div className="text-xs text-blue-200">
                          {persona.title}
                        </div>
                      </div>
                      <span className="rounded-md bg-[#1A73E8]/30 px-2 py-1 text-[11px] font-semibold text-blue-100 ring-1 ring-blue-400/30">
                        {meta.shortLabel}
                      </span>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-300">
                      {meta.description}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                        <Building2 className="h-3 w-3 text-blue-300" />
                        {SITE_LABELS[persona.siteId]}
                      </span>
                      {persona.allowedTiers.map((tier) => (
                        <span
                          key={tier}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 ring-1 ring-emerald-400/25"
                        >
                          <ShieldCheck className="h-2.5 w-2.5" />
                          {TIER_LABELS[tier]}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-semibold text-blue-300 group-hover:text-white">
                    <span>
                      {isBusy
                        ? 'Signing JWT session...'
                        : `Sign in as ${persona.email}`}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
