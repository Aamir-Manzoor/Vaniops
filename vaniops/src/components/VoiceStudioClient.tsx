'use client';

import { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from '@google/genai';
import {
  Mic,
  MicOff,
  Sparkles,
  Send,
  ShieldCheck,
  Radio,
  Cpu,
  Play,
  Square,
  AlertCircle,
} from 'lucide-react';
import { VoiceAudioEngine } from '@/lib/audio-engine';
import { DecisionCanvas, type CanvasState } from './DecisionCanvas';
import { ROLE_META, SITE_LABELS, TIER_LABELS, type UserSession } from '@/lib/types';

interface TranscriptItem {
  id: string;
  speaker: 'user' | 'agent' | 'tool';
  text: string;
  status?: 'ok' | 'access_denied';
}

interface Props {
  user: UserSession;
  initialKpiData: {
    summary: Record<string, unknown>;
    series: Array<Record<string, unknown>>;
  } | null;
}

export function VoiceStudioClient({ user, initialKpiData }: Props) {
  const [mode, setMode] = useState<'standard' | 'extended_thinking'>('standard');
  const [pushToTalk, setPushToTalk] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [interactionStatus, setInteractionStatus] = useState<'IDLE' | 'IN_PROGRESS' | 'SPEAKING'>('IDLE');
  const [micVolume, setMicVolume] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [transcript, setTranscript] = useState<TranscriptItem[]>([
    {
      id: 'welcome',
      speaker: 'agent',
      text: `Namaste ${user.name.split(' ')[0]}! VaniOps is ready under your ${ROLE_META[user.role].label} role (${SITE_LABELS[user.siteId]}). Speak in English or Hinglish—or use the quick demo actions below.`,
    },
  ]);

  const [canvas, setCanvas] = useState<CanvasState>({
    kpiData: initialKpiData,
    slaCard: null,
    citations: [],
    decisionBrief: null,
    accessDenied: null,
    alertBanner: null,
  });

  const sessionRef = useRef<Session | null>(null);
  const audioRef = useRef<VoiceAudioEngine | null>(null);
  const sessionIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    return () => {
      audioRef.current?.stopAll();
      sessionRef.current?.close();
    };
  }, []);

  function appendTranscript(item: Omit<TranscriptItem, 'id'>) {
    setTranscript((prev) => [
      ...prev.slice(-20),
      { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ]);
  }

  function applyVisualPayload(payload: { type: string; data: Record<string, unknown> } | null) {
    if (!payload) return;
    setCanvas((prev) => {
      if (payload.type === 'kpi_chart') {
        return {
          ...prev,
          accessDenied: null,
          kpiData: payload.data as CanvasState['kpiData'],
        };
      }
      if (payload.type === 'sla_card') {
        return { ...prev, accessDenied: null, slaCard: payload.data };
      }
      if (payload.type === 'citations') {
        return {
          ...prev,
          accessDenied: null,
          citations: (payload.data.hits || []) as CanvasState['citations'],
        };
      }
      if (payload.type === 'decision_brief') {
        return { ...prev, decisionBrief: payload.data };
      }
      if (payload.type === 'alert_banner') {
        return { ...prev, alertBanner: payload.data };
      }
      if (payload.type === 'access_denied') {
        return {
          ...prev,
          accessDenied: {
            toolName: String(payload.data.toolName || ''),
            message: String(payload.data.message || 'Access denied by server-side RBAC.'),
          },
        };
      }
      return prev;
    });
  }

  async function executeToolOnServer(toolName: string, args: Record<string, unknown>, callId?: string) {
    const res = await fetch('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: sessionIdRef.current,
        callId: callId || `call-${Date.now()}`,
        toolName,
        args,
      }),
    });
    const data = await res.json();
    applyVisualPayload(data.visualPayload ?? null);
    appendTranscript({
      speaker: 'tool',
      text: `${data.status === 'access_denied' ? 'BLOCKED' : 'TOOL'} · ${toolName}(${JSON.stringify(args)})`,
      status: data.status === 'access_denied' ? 'access_denied' : 'ok',
    });
    return data;
  }

  async function startLiveVoice() {
    setConnecting(true);
    setStatusError(null);
    try {
      const tokenRes = await fetch('/api/voice/ephemeral-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) {
        throw new Error(tokenData.error || 'Could not start live voice session.');
      }

      sessionIdRef.current = tokenData.sessionId;
      const ai = new GoogleGenAI({
        apiKey: tokenData.token,
        httpOptions: { apiVersion: 'v1alpha' },
      });

      const audio = new VoiceAudioEngine();
      audioRef.current = audio;

      const liveConfig: Record<string, unknown> = {
        responseModalities: [Modality.AUDIO],
        systemInstruction: { parts: [{ text: tokenData.systemInstruction }] },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [{ functionDeclarations: tokenData.toolDeclarations }],
      };
      if (mode === 'extended_thinking') {
        liveConfig.thinkingConfig = { thinkingLevel: 'low' };
      }

      const session = await ai.live.connect({
        model: tokenData.model,
        config: liveConfig,
        callbacks: {
          onopen: () => {
            setConnected(true);
            setConnecting(false);
            setInteractionStatus('IDLE');
          },
          onmessage: (msg: LiveServerMessage) => {
            // Track interaction_status for Gemini 3.8 Extended Thinking
            const raw = msg as unknown as Record<string, unknown>;
            if (raw.interactionStatus === 'IN_PROGRESS') {
              setInteractionStatus('IN_PROGRESS');
            } else if (raw.interactionStatus === 'IDLE') {
              setInteractionStatus('IDLE');
            }

            const sc = msg.serverContent;
            if (sc?.interrupted) {
              audio.flushPlayback();
              setInteractionStatus('IDLE');
            }

            if (sc?.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data) {
                  setInteractionStatus('SPEAKING');
                  audio.playPcm24k(part.inlineData.data);
                }
              }
            }

            if (sc?.inputTranscription?.text) {
              appendTranscript({ speaker: 'user', text: sc.inputTranscription.text });
            }
            if (sc?.outputTranscription?.text) {
              appendTranscript({ speaker: 'agent', text: sc.outputTranscription.text });
            }
            if (sc?.turnComplete) {
              setInteractionStatus('IDLE');
            }

            // Handle Async NON_BLOCKING Tool Calls
            const toolCalls = msg.toolCall?.functionCalls;
            if (toolCalls && toolCalls.length > 0) {
              setInteractionStatus('IN_PROGRESS');
              void (async () => {
                const functionResponses = [];
                for (const fc of toolCalls) {
                  const toolName = fc.name || '';
                  const callId = fc.id || `call-${Date.now()}`;
                  const args = (fc.args || {}) as Record<string, unknown>;
                  const execRes = await executeToolOnServer(toolName, args, callId);
                  functionResponses.push({
                    id: callId,
                    name: toolName,
                    response: execRes.resultForModel,
                  });
                }
                sessionRef.current?.sendToolResponse({ functionResponses });
              })();
            }
          },
          onerror: (err) => {
            setStatusError(`Live WebSocket error: ${err.message || 'Connection issue'}`);
            stopLiveVoice();
          },
          onclose: () => {
            setConnected(false);
            setInteractionStatus('IDLE');
          },
        },
      });

      sessionRef.current = session;
      await audio.startMic(
        (b64Pcm16k) => {
          session.sendRealtimeInput({
            audio: { data: b64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
          });
        },
        (vol) => setMicVolume(vol)
      );
      if (pushToTalk) {
        audio.setMuted(true);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to start voice session.');
      setConnecting(false);
      stopLiveVoice();
    }
  }

  function stopLiveVoice() {
    audioRef.current?.stopAll();
    audioRef.current = null;
    try {
      sessionRef.current?.close();
    } catch {
      // ignore
    }
    sessionRef.current = null;
    setConnected(false);
    setConnecting(false);
    setMicVolume(0);
    setInteractionStatus('IDLE');
  }

  function handlePttStart() {
    if (!connected || !pushToTalk) return;
    audioRef.current?.setMuted(false);
  }

  function handlePttRelease() {
    if (!connected || !pushToTalk) return;
    audioRef.current?.setMuted(true);
    sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = textInput.trim();
    if (!q) return;
    setTextInput('');
    appendTranscript({ speaker: 'user', text: q });

    if (connected && sessionRef.current) {
      sessionRef.current.sendRealtimeInput({ text: q });
      return;
    }

    // Offline Tool Demo Mode (works even before GEMINI_API_KEY is added!)
    const lower = q.toLowerCase();
    if (lower.includes('mumbai') || lower.includes('margin')) {
      const r = await executeToolOnServer('search_enterprise_docs', { query: q });
      if (r.status === 'access_denied') {
        appendTranscript({
          speaker: 'agent',
          text: String(r.resultForModel.reason || 'Access restricted under your current role.'),
        });
      } else {
        appendTranscript({
          speaker: 'agent',
          text: 'Retrieved Q4 Executive Margin Memo (DOC-EXEC-01, Section 1.2): Mumbai Port Depot gross operating margin is 24.8% (₹1.42 Cr net contribution).',
        });
      }
    } else if (lower.includes('log') || lower.includes('brief')) {
      const r = await executeToolOnServer('create_decision_brief', {
        title: 'Pune Hub ColdTrans SLA Recovery & Quarantine Hold',
        site_id: 'PUNE_HUB',
        root_cause: '4 ColdTrans temperature excursions > 8°C dropped Pune cold-chain compliance to 91.4%.',
        recommended_action: 'Quarantine affected pallets per SOP 3.1 and claim ₹1,80,000 penalty under MSA Clause 7.4.',
        estimated_impact_inr: 180000,
        citation_ids: ['CHK-SLA01-1', 'CHK-SOP01-1'],
      });
      appendTranscript({
        speaker: 'agent',
        text: `Logged Decision Brief ${String(r.resultForModel.id)} (${String(r.resultForModel.status)}). ${String(r.resultForModel.note || '')}`,
      });
    } else {
      await executeToolOnServer('query_ops_kpis', { site_id: 'PUNE_HUB', metric_type: 'cold_chain', days: 14 });
      await executeToolOnServer('check_vendor_sla_penalty', {
        vendor_name: 'ColdTrans Logistics',
        site_id: 'PUNE_HUB',
        breach_type: 'temp_excursion',
      });
      await executeToolOnServer('search_enterprise_docs', { query: 'ColdTrans Clause 7.4 quarantine SOP' });
      appendTranscript({
        speaker: 'agent',
        text: 'Pune Hub cold-chain compliance dropped from 99.1% to 91.4% due to 4 ColdTrans Logistics excursions > 8°C. Under MSA Clause 7.4 (₹45,000/breach), total claimable penalty is ₹1,80,000. Per SOP 3.1, quarantine pallets to Backup Bay B2.',
      });
    }
  }

  const meta = ROLE_META[user.role];

  return (
    <div className="space-y-5">
      {/* Top Status Strip */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D]">
            Live Voice Decision Studio
          </h1>
          <p className="text-sm text-slate-600">
            Active Role: <span className="font-semibold text-slate-900">{meta.label}</span> ·{' '}
            {SITE_LABELS[user.siteId]}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {user.allowedTiers.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200"
            >
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
              {TIER_LABELS[t]}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT PANEL: Live Voice Console */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div>
            {/* Model Mode & Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  disabled={connected}
                  onClick={() => setMode('standard')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    mode === 'standard'
                      ? 'bg-[#0F1E3D] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  gemini-3.8-live
                </button>
                <button
                  type="button"
                  disabled={connected}
                  onClick={() => setMode('extended_thinking')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                    mode === 'extended_thinking'
                      ? 'bg-[#1A73E8] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  Deep Reasoning
                </button>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  connected
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Radio className={`h-3 w-3 ${connected ? 'animate-pulse text-emerald-600' : ''}`} />
                {connected ? interactionStatus : 'STANDBY'}
              </span>
            </div>

            {/* Interactive Voice Orb */}
            <div className="my-6 flex flex-col items-center justify-center">
              <button
                type="button"
                disabled={connecting}
                onClick={connected ? stopLiveVoice : startLiveVoice}
                style={{
                  transform: connected ? `scale(${1 + micVolume * 0.12})` : 'scale(1)',
                }}
                className={`flex h-28 w-28 flex-col items-center justify-center rounded-full text-white shadow-xl transition-all ${
                  connected
                    ? 'bg-red-600 ring-8 ring-red-100 hover:bg-red-700'
                    : 'bg-[#1A73E8] ring-8 ring-blue-100 hover:bg-blue-700'
                }`}
              >
                {connected ? (
                  <>
                    <Square className="h-7 w-7 fill-current" />
                    <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">
                      End Live
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="h-8 w-8" />
                    <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">
                      {connecting ? 'Linking...' : 'Go Live'}
                    </span>
                  </>
                )}
              </button>

              <div className="mt-4 flex items-center gap-3 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-600">
                  <input
                    type="checkbox"
                    checked={pushToTalk}
                    onChange={(e) => {
                      setPushToTalk(e.target.checked);
                      audioRef.current?.setMuted(e.target.checked);
                    }}
                    className="rounded border-slate-300"
                  />
                  Push-to-Talk (Hybrid VAD)
                </label>

                {connected && pushToTalk && (
                  <button
                    type="button"
                    onMouseDown={handlePttStart}
                    onMouseUp={handlePttRelease}
                    onMouseLeave={handlePttRelease}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F1E3D] px-3 py-1 text-[11px] font-semibold text-white active:bg-[#1A73E8]"
                  >
                    <MicOff className="h-3 w-3" />
                    Hold to Speak
                  </button>
                )}
              </div>
            </div>

            {statusError && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{statusError}</span>
              </div>
            )}

            {/* Quick 3-Act Judge Demo Buttons */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3 w-3 text-[#1A73E8]" />
                3-Act Live Demo Prompts (Click or Speak)
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTextInput('Pune hub cold-chain SLA kyun gira aur ColdTrans penalty kitna hai?');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1A73E8] hover:bg-blue-100"
                >
                  <Play className="h-2.5 w-2.5" /> Act 1: Hinglish Pune SLA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTextInput('What is Mumbai Port Depot gross operating margin in Q4?');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                >
                  <Play className="h-2.5 w-2.5" /> Act 2: RBAC Mumbai Test
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTextInput('Log a Decision Brief for Pune Hub ColdTrans ₹1.8L penalty claim');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  <Play className="h-2.5 w-2.5" /> Act 3: Log Decision Brief
                </button>
              </div>
            </div>

            {/* Live Transcript Stream */}
            <div className="h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              {transcript.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg px-3 py-2 ${
                    item.speaker === 'user'
                      ? 'ml-6 bg-white text-slate-900 ring-1 ring-slate-200'
                      : item.speaker === 'tool'
                      ? item.status === 'access_denied'
                        ? 'bg-red-50 font-mono text-[10px] text-red-800 ring-1 ring-red-200'
                        : 'bg-slate-200/70 font-mono text-[10px] text-slate-700'
                      : 'mr-4 bg-blue-50 text-slate-900 ring-1 ring-blue-200'
                  }`}
                >
                  {item.speaker !== 'tool' && (
                    <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.speaker === 'user' ? 'You' : 'VaniOps'}
                    </div>
                  )}
                  <div className="leading-relaxed">{item.text}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Text Fallback / Live Text Injection Input */}
          <form onSubmit={handleTextSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                connected
                  ? 'Type or speak to inject into live Gemini session...'
                  : 'Test query in Offline Tool Mode (or click Go Live)...'
              }
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1A73E8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#0F1E3D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" />
              Run
            </button>
          </form>
        </section>

        {/* RIGHT PANEL: Synchronized Decision Canvas */}
        <section className="lg:col-span-7">
          <DecisionCanvas canvas={canvas} />
        </section>
      </div>
    </div>
  );
}
