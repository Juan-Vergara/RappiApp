"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Printer,
  Rocket,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";

interface Slide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  content: React.ReactNode;
}

const SLIDES: Slide[] = [
  {
    id: 1,
    tag: "Rappi Engineering · Prueba Técnica AI Interns 2026",
    title: "Rappi Pulse: AI-Powered Store Availability Dashboard",
    subtitle:
      "Transformando 201 exports de telemetría SignalFx en observabilidad accionable y analítica conversacional sin alucinaciones.",
    content: (
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5">
          <Database className="h-6 w-6 text-[#ff441f]" />
          <p className="mt-3 text-2xl font-bold text-white">67,141</p>
          <p className="text-xs text-slate-400">
            Lecturas únicas (10s) deduplicadas desde 201 archivos CSV
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5">
          <ShieldCheck className="h-6 w-6 text-emerald-400" />
          <p className="mt-3 text-2xl font-bold text-white">2 Incidentes P0/P1</p>
          <p className="text-xs text-slate-400">
            Detectados automáticamente con zoom de 10s y baseline 1-min
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5">
          <Bot className="h-6 w-6 text-sky-400" />
          <p className="mt-3 text-2xl font-bold text-white">Chatbot Grounded</p>
          <p className="text-xs text-slate-400">
            Gemini 2.5 Flash + Motor Semántico Determinístico de respaldo
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 2,
    tag: "01 · Exploración y Limpieza de Datos (ETL)",
    title: "Lo que realmente había dentro del dataset de SignalFx",
    subtitle:
      "Antes de escribir una línea de UI, perfilamos los 201 archivos con Python para entender el esquema real y su calidad.",
    content: (
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#ff6b4a] uppercase tracking-wider">
            Estructura descubierta
          </h3>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• <strong>201 CSVs en formato ancho</strong> (1 fila × ~367 columnas cada hora), métrica <code className="text-sky-300">synthetic_monitoring_visible_stores</code>.</li>
            <li>• Periodo: <strong>01 Feb 06:11 → 11 Feb 15:00 (2026)</strong>, hora Colombia (GMT-5), cada <strong>10 segundos</strong>.</li>
            <li>• Se excluyeron metadatos basura de macOS (<code className="text-slate-400">__MACOSX / ._*</code>).</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5 space-y-3">
          <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-wider">
            Auditoría de calidad resuelta
          </h3>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• <strong>4 archivos duplicados idénticos</strong> + <strong>1,987 timestamps solapados</strong> deduplicados (<strong>0 conflictos</strong> de valor).</li>
            <li>• <strong>69,128 celdas → 67,141 lecturas limpias</strong> (0 nulos).</li>
            <li>• Separación automática de <strong>10 ventanas nocturnas</strong> (~00:06–06:11) vs. <strong>7 gaps intradía reales</strong> (85.6 min).</li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: 3,
    tag: "02 · Hallazgos Clave de Negocio",
    title: "Incidentes críticos y patrones operativos detectados",
    subtitle:
      "El dashboard hace evidentes en segundos los eventos que impactaron la visibilidad de tiendas para millones de usuarios.",
    content: (
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5">
          <span className="rounded-md bg-rose-500/20 px-2 py-0.5 font-mono text-xs font-bold text-rose-300">
            P0 CRÍTICO · INC-01
          </span>
          <p className="mt-3 text-2xl font-bold text-white">-70.1%</p>
          <p className="text-xs font-semibold text-rose-200">
            Mar 10 Feb · 15:26 → 16:39 (72.3 min)
          </p>
          <p className="mt-2 text-xs text-slate-300 leading-relaxed">
            Doble desplome en plena hora pico: cayó de ~5.36M a <strong>1,600,223</strong> tiendas visibles (~3.76M tiendas perdidas en el mínimo de las 16:17:50).
          </p>
        </div>
        <div className="rounded-2xl border border-orange-500/40 bg-orange-500/10 p-5">
          <span className="rounded-md bg-orange-500/20 px-2 py-0.5 font-mono text-xs font-bold text-orange-300">
            P1 ALTO · INC-02
          </span>
          <p className="mt-3 text-2xl font-bold text-white">-55.6% + 59.7m</p>
          <p className="text-xs font-semibold text-orange-200">
            Dom 08 Feb · 18:29 → 19:59
          </p>
          <p className="mt-2 text-xs text-slate-300 leading-relaxed">
            Caída abrupta a <strong>2,277,694</strong> (vs. 5.13M esperadas), seguida inmediatamente por un <strong>apagón total de telemetría de 59.7 min</strong> (19:00–19:59).
          </p>
        </div>
        <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-5">
          <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono text-xs font-bold text-sky-300">
            CICLO & ESTACIONALIDAD
          </span>
          <p className="mt-3 text-2xl font-bold text-white">6.20M Pico</p>
          <p className="text-xs font-semibold text-sky-200">
            Vie 06 Feb · 16:00:00 (Récord)
          </p>
          <p className="mt-2 text-xs text-slate-300 leading-relaxed">
            Meseta pico diaria entre <strong>14:00 y 17:59</strong> (5.2M–5.6M). Lunes 2 Feb muestra oferta -26% menor (coincide con festivo regional en México).
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 4,
    tag: "03 · Qué Herramientas de IA Usé y Cómo",
    title: "IA como copiloto de ingeniería y como motor del producto",
    subtitle:
      "Combinamos IA en dos capas: desarrollo acelerado con supervisión estricta + asistente semántico grounded en producción.",
    content: (
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5">
          <div className="flex items-center gap-2 text-[#ff6b4a]">
            <Sparkles className="h-5 w-5" />
            <h3 className="text-sm font-bold uppercase">
              1. Desarrollo: Antigravity (Agente con Gemini)
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-300 leading-relaxed">
            <li>• <strong>Cómo lo usé:</strong> Perfilado exploratorio rápido en Python sobre los 201 CSVs, generación de pipeline ETL, scaffolding de Next.js + Recharts y pruebas de compilación.</li>
            <li>• <strong>Por qué:</strong> En una prueba de 2 horas permite iterar sobre arquitectura real, calidad de datos y UX de nivel producción en vez de perder tiempo en boilerplate.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-5">
          <div className="flex items-center gap-2 text-sky-400">
            <Cpu className="h-5 w-5" />
            <h3 className="text-sm font-bold uppercase">
              2. Producto: Gemini 2.5 Flash + Motor Determinístico
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-300 leading-relaxed">
            <li>• <strong>Cómo funciona:</strong> El endpoint <code className="text-sky-300">/api/chat</code> extrae cifras exactas con TypeScript antes de invocar al LLM (Grounded RAG Determinístico).</li>
            <li>• <strong>Por qué:</strong> Garantiza <strong>cero alucinaciones numéricas</strong>, respeta el filtro activo del dashboard y mantiene 100% disponibilidad mediante fallback semántico local si no hay API key o se agota cuota.</li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: 5,
    tag: "04 · Validación Humana y Criterio de Ingeniería",
    title: "Errores que cuestioné, detecté y corregí trabajando con IA",
    subtitle:
      "La diferencia entre “usar IA a ciegas” y “trabajar con IA con criterio de ingeniería” está en validar los resultados reales.",
    content: (
      <div className="mt-6 space-y-3">
        {[
          {
            title: "1. Eliminación de 11 falsos positivos en detección de anomalías",
            desc: "La primera versión del ETL usó buckets de baseline de 10 minutos, lo cual marcaba falsas caídas a las :00 durante la rampa matutina (09:00–13:00). Se corrigió a baseline exacto de 1 minuto (minuto a minuto), dejando solo los 6 incidentes reales.",
          },
          {
            title: "2. Separación de ventanas nocturnas vs. fallas reales de telemetría",
            desc: "Un detector ingenuo de gaps reportaba 17 cortes; al validar los horarios se identificó el patrón programado de 00:06–06:11 (10 ventanas) y se aislaron los 7 gaps intradía reales (incluyendo el apagón de 59.7 min del 8 de febrero).",
          },
          {
            title: "3. Seguridad y despliegue en producción (Vercel)",
            desc: "La API key vive exclusivamente en variables de entorno del servidor (nunca en el cliente), los datos pesados de 10s se pre-agregaron a 1 min + zoom 10s bajo demanda (~1 MB total), y se actualizó Next.js al parche libre de CVE-2025-66478.",
          },
        ].map((item) => (
          <div
            key={item.title}
            className="flex gap-3 rounded-xl border border-slate-800 bg-[#0b0f19]/90 p-4"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <h4 className="text-sm font-semibold text-white">{item.title}</h4>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 6,
    tag: "05 · Arquitectura Técnica",
    title: "Pipeline desacoplado, rápido y fácil de escalar",
    subtitle:
      "Cada decisión técnica optimizó velocidad de respuesta, precisión analítica y claridad visual.",
    content: (
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-4">
        {[
          {
            icon: Wrench,
            step: "1. ETL Python",
            tech: "scripts/etl_process.py",
            desc: "Unpivot de 201 CSVs, deduplicación por hash/timestamp, baseline 1-min y clasificación P0/P1/P2.",
          },
          {
            icon: Layers,
            step: "2. Capa Analítica",
            tech: "JSON + TypeScript",
            desc: "summary.json (67 KB), timeseries_1m.json (1 MB) e incidents_10s.json (68 KB) para respuestas <10ms.",
          },
          {
            icon: Database,
            step: "3. Dashboard UI",
            tech: "Next.js + Tailwind + Recharts",
            desc: "KPIs dinámicos, serie temporal + zoom 10s, mapa de calor Día×Hora y auditoría ETL.",
          },
          {
            icon: Bot,
            step: "4. Chatbot Híbrido",
            tech: "/api/chat + Acciones UI",
            desc: "Contexto verificado + Gemini 2.5 Flash + Fallback determinístico + botones que filtran el dashboard.",
          },
        ].map((box) => {
          const Icon = box.icon;
          return (
            <div
              key={box.step}
              className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-4"
            >
              <Icon className="h-5 w-5 text-[#ff6b4a]" />
              <h4 className="mt-3 text-sm font-bold text-white">{box.step}</h4>
              <p className="font-mono text-[11px] text-sky-300">{box.tech}</p>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                {box.desc}
              </p>
            </div>
          );
        })}
      </div>
    ),
  },
  {
    id: 7,
    tag: "06 · Escalabilidad en Rappi",
    title: "Cómo llevaría Rappi Pulse a producción real",
    subtitle:
      "Diseño pensado para evolucionar de archivos estáticos a monitoreo multi-país en tiempo real.",
    content: (
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          {
            title: "Ingesta en Streaming y Almacenamiento",
            desc: "Conectar directamente a SignalFx API / Kafka → ClickHouse o BigQuery con partición por fecha/país y vistas materializadas de 1 min para reducir costos de escaneo.",
          },
          {
            title: "Alertamiento Inteligente & Mitigación",
            desc: "Reglas de anomalía con baseline por día hábil vs. festivo (evitando falsos positivos como el 2 Feb en MX) enviando alertas enriquecidas por IA a Slack / PagerDuty.",
          },
          {
            title: "Agente de Causa Raíz (MCP / Tool Calling)",
            desc: "Cruzar caídas de visible_stores con despliegues recientes, logs de microservicios, país/ciudad y tickets de soporte para proponer hipótesis de causa raíz en <30s.",
          },
          {
            title: "Gobernanza, Seguridad y Costos de IA",
            desc: "Caché semántico de consultas frecuentes, límites de tokens, anonimización de PII antes de invocar LLMs y evaluación continua de fidelidad numérica.",
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-4"
          >
            <div className="flex items-center gap-2">
              <Rocket className="h-4 w-4 text-[#ff6b4a]" />
              <h4 className="text-sm font-bold text-white">{card.title}</h4>
            </div>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              {card.desc}
            </p>
          </div>
        ))}
      </div>
    ),
  },
];

export default function SlidesPage() {
  const [index, setIndex] = useState(0);
  const current = SLIDES[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        setIndex((i) => Math.min(SLIDES.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100">
      {/* Top Bar (hidden on print) */}
      <header className="print:hidden border-b border-slate-800 bg-[#0b0f19]/95 px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#ff441f]/60"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al Dashboard
          </Link>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>
              Diapositiva <strong className="text-white">{index + 1}</strong> /{" "}
              {SLIDES.length}
            </span>
          </div>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff441f] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e63b19] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Guardar / Imprimir PDF
          </button>
        </div>
      </header>

      {/* Interactive Single-Slide View (screen) */}
      <main className="print:hidden mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl flex-col justify-between px-6 py-8">
        <section className="rounded-3xl border border-slate-800 bg-[#111827]/95 p-8 sm:p-10 shadow-2xl">
          <span className="inline-block rounded-full border border-[#ff441f]/35 bg-[#ff441f]/15 px-3 py-1 text-xs font-semibold text-[#ff6b4a]">
            {current.tag}
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            {current.title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-400 sm:text-base">
            {current.subtitle}
          </p>
          {current.content}
          <div className="mt-8 border-t border-slate-800/80 pt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Juan Luis Vergara · Ingeniería de Sistemas y Computación (UNAL)</span>
            <span>Usa ← y → para navegar</span>
          </div>
        </section>

        {/* Controls */}
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Anterior
          </button>

          <div className="flex items-center gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setIndex(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === index ? "w-8 bg-[#ff441f]" : "w-2 bg-slate-700 hover:bg-slate-500"
                }`}
              />
            ))}
          </div>

          <button
            onClick={() => setIndex((i) => Math.min(SLIDES.length - 1, i + 1))}
            disabled={index === SLIDES.length - 1}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ff441f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-35 cursor-pointer"
          >
            Siguiente <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </main>

      {/* Print-All Slides Layout (auto-activated when printing/saving as PDF!) */}
      <div className="hidden print:block space-y-6 p-4">
        {SLIDES.map((s) => (
          <section
            key={s.id}
            className="break-after-page rounded-2xl border border-slate-700 bg-[#111827] p-8"
          >
            <span className="inline-block rounded-full border border-[#ff441f]/40 bg-[#ff441f]/15 px-3 py-1 text-xs font-semibold text-[#ff6b4a]">
              {s.tag}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-white">{s.title}</h1>
            <p className="mt-2 text-sm text-slate-300">{s.subtitle}</p>
            {s.content}
          </section>
        ))}
      </div>
    </div>
  );
}
