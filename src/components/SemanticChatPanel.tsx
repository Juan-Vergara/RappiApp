"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  Cpu,
  PanelRightClose,
  Send,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import type { ChatMessage, DashboardFilterAction } from "@/lib/types";

interface SemanticChatPanelProps {
  selectedDate: string;
  hourRange: [number, number];
  queuedPrompt: string | null;
  onConsumeQueuedPrompt: () => void;
  onApplyAction: (action: DashboardFilterAction) => void;
  onCollapse?: () => void;
}

const STARTER_PROMPTS = [
  "¿Cuál fue el incidente más crítico de disponibilidad?",
  "Compara el viernes 6 vs el martes 10 de febrero",
  "¿Qué pasó el 10 de febrero entre las 15:00 y 17:00?",
  "¿Qué problemas de calidad de datos y gaps existen?",
  "¿A qué hora suele ser el pico máximo de tiendas visibles?",
];

/**
 * Lightweight, safe Markdown renderer for headings, bold, code, lists, and blockquotes.
 */
function RenderMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");

  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={i} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={i}
            className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-sky-300"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-slate-200">
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={idx} className="h-1" />;
        if (line.startsWith("### ")) {
          return (
            <h4
              key={idx}
              className="text-xs font-bold uppercase tracking-wide text-[#ff6b4a] pt-0.5"
            >
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith("> ")) {
          return (
            <div
              key={idx}
              className="rounded-lg border-l-2 border-[#ff441f] bg-[#ff441f]/10 px-2.5 py-1.5 text-xs text-slate-200"
            >
              {renderInline(line.slice(2))}
            </div>
          );
        }
        if (/^\s*[-*]\s+/.test(line)) {
          const indent = line.startsWith("  ") ? "ml-3" : "";
          return (
            <div key={idx} className={`flex gap-1.5 ${indent}`}>
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff441f]/80" />
              <span>{renderInline(line.replace(/^\s*[-*]\s+/, ""))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const num = line.match(/^(\d+\.)\s+/)?.[1] ?? "";
          return (
            <div key={idx} className="flex gap-1.5">
              <span className="font-mono font-bold text-[#ff6b4a] shrink-0">
                {num}
              </span>
              <span>{renderInline(line.replace(/^\d+\.\s+/, ""))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function SemanticChatPanel({
  selectedDate,
  hourRange,
  queuedPrompt,
  onConsumeQueuedPrompt,
  onApplyAction,
  onCollapse,
}: SemanticChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "### ¡Hola! Soy RappiOps AI\nAnalizo las **67,141 lecturas reales** de disponibilidad de tiendas (1–11 Feb 2026) con **cero alucinaciones**: cada cifra se calcula desde el motor analítico sobre el dataset.\n\nPregúntame sobre incidentes, comparativas entre días, franjas horarias o calidad de datos.",
      engine: "semantic-local",
      toolsUsed: ["dataset_loaded"],
      timestamp: "Ahora",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<{
    configured: boolean;
    model: string;
  }>({ configured: false, model: "gemini-2.5-flash" });

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/chat")
      .then((r) => r.json())
      .then((d: { geminiConfigured?: boolean; model?: string }) => {
        setGeminiStatus({
          configured: Boolean(d.geminiConfigured),
          model: d.model || "gemini-2.5-flash",
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    const nowLabel = new Date().toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
      timestamp: nowLabel,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          history: nextHistory
            .filter((m) => m.id !== "welcome")
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
          activeContext: {
            selectedDate,
            hourRange,
          },
        }),
      });

      const data = (await res.json()) as {
        answer?: string;
        error?: string;
        engine?: "gemini" | "semantic-local";
        toolsUsed?: string[];
        action?: DashboardFilterAction;
      };

      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          data.answer ||
          data.error ||
          "No pude generar una respuesta en este momento.",
        engine: data.engine ?? "semantic-local",
        toolsUsed: data.toolsUsed,
        action: data.action,
        timestamp: new Date().toLocaleTimeString("es-CO", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            "Ocurrió un error de conexión al consultar el motor analítico. Intenta de nuevo.",
          engine: "semantic-local",
          timestamp: nowLabel,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (queuedPrompt) {
      void sendMessage(queuedPrompt);
      onConsumeQueuedPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt]);

  return (
    <aside className="flex h-[calc(100vh-5.5rem)] min-h-[580px] flex-col rounded-2xl border border-slate-800/90 bg-[#111827]/95 shadow-2xl">
      {/* Header */}
      <div className="border-b border-slate-800/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff441f] to-orange-500 text-white shadow-lg shadow-[#ff441f]/25">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">RappiOps AI</h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                geminiStatus.configured
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-sky-500/35 bg-sky-500/10 text-sky-300"
              }`}
              title={
                geminiStatus.configured
                  ? `Conectado a ${geminiStatus.model} con contexto determinístico verificado`
                  : "Modo determinístico local activo"
              }
            >
              {geminiStatus.configured ? (
                <>
                  <Sparkles className="h-3 w-3" /> {geminiStatus.model}
                </>
              ) : (
                <>
                  <Cpu className="h-3 w-3" /> Semántico Local
                </>
              )}
            </span>

            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title="Encoger chat"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/70 text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Context Awareness Pill */}
        <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#0b0f19] px-2.5 py-1.5 text-[11px] text-slate-400 border border-slate-800/70">
          <span>Contexto activo del dashboard:</span>
          <span className="font-mono font-medium text-slate-200">
            {selectedDate === "ALL" ? "1–11 Feb" : selectedDate} ·{" "}
            {String(hourRange[0]).padStart(2, "0")}–
            {String(hourRange[1]).padStart(2, "0")}h
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2.5 ${
              msg.role === "user" ? "flex-row-reverse" : ""
            }`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                msg.role === "user"
                  ? "border-slate-700 bg-slate-800 text-slate-200"
                  : "border-[#ff441f]/35 bg-[#ff441f]/15 text-[#ff6b4a]"
              }`}
            >
              {msg.role === "user" ? (
                <User className="h-3.5 w-3.5" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
            </div>

            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                msg.role === "user"
                  ? "bg-[#ff441f] text-white"
                  : "border border-slate-800 bg-[#0b0f19]/90 text-slate-200"
              }`}
            >
              {msg.role === "user" ? (
                <p className="text-[13px] leading-relaxed">{msg.content}</p>
              ) : (
                <RenderMarkdown text={msg.content} />
              )}

              {/* Interactive Action Button to Sync Dashboard */}
              {msg.action && (
                <button
                  onClick={() => onApplyAction(msg.action!)}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#ff441f]/40 bg-[#ff441f]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#ff6b4a] transition hover:bg-[#ff441f]/25 cursor-pointer"
                >
                  {msg.action.label}
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}

              {/* Engine & Tools Transparency Footer */}
              {msg.role === "assistant" && msg.toolsUsed && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-500">
                  <Wrench className="h-2.5 w-2.5" />
                  {msg.toolsUsed.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-400"
                    >
                      {t}
                    </span>
                  ))}
                  <span className="ml-auto">{msg.timestamp}</span>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#ff441f]/35 bg-[#ff441f]/15 text-[#ff6b4a]">
              <Bot className="h-3.5 w-3.5 animate-pulse" />
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0b0f19] px-3.5 py-2.5 text-xs text-slate-400">
              Consultando datos y validando cifras...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Starter Prompt Chips */}
      <div className="border-t border-slate-800/70 px-3 pt-2.5 pb-1.5">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              disabled={loading}
              className="shrink-0 rounded-full border border-slate-700/80 bg-slate-800/60 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-[#ff441f]/50 hover:text-white cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-3 pt-1.5"
      >
        <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0b0f19] px-3 py-2 focus-within:border-[#ff441f]/70">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pregunta sobre incidentes, días, picos o gaps..."
            className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ff441f] text-white transition hover:bg-[#e63b19] disabled:opacity-40 cursor-pointer"
            aria-label="Enviar pregunta"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
}
