import { NextResponse } from "next/server";
import {
  buildGroundedContext,
  runLocalSemanticEngine,
} from "@/lib/analytics-engine";

export const runtime = "nodejs";
export const maxDuration = 30;

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  message: string;
  history?: IncomingMessage[];
  activeContext?: {
    selectedDate?: string;
    hourRange?: [number, number];
  };
}

let cachedWorkingModel: string | null = null;

const SYSTEM_PROMPT = `Eres "RappiOps AI", un analista experto en observabilidad y disponibilidad de tiendas en Rappi.
Respondes preguntas sobre el dataset histórico real de SignalFx (métrica: synthetic_monitoring_visible_stores, 1–11 Feb 2026, GMT-5 Colombia).

REGLAS ESTRICTAS DE PRECISIÓN (CERO ALUCINACIONES):
1. Usa ÚNICAMENTE los números, fechas, horas e incidentes presentes en el bloque JSON de contexto verificado. Nunca inventes cifras, ciudades ni nombres de tiendas individuales (la métrica es agregada a nivel plataforma: tiendas visibles totales).
2. Si el usuario pregunta algo que no está en los datos (ej. una tienda individual específica o causa raíz interna no registrada), dilo con transparencia y explica qué sí muestra la telemetría.
3. Responde en el mismo idioma del usuario (por defecto español), de forma clara, ejecutiva y directa usando Markdown limpio (viñetas, negritas y cifras formateadas como 1,600,223 o 5.36M).
4. Cuando menciones anomalías, cita la hora exacta, el valor mínimo, el baseline esperado y el porcentaje de caída.
5. Mantén las respuestas concisas (máximo 180 palabras salvo que pidan un desglose extenso).`;

async function discoverFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`,
      { method: "GET" }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const candidates = (data.models ?? [])
      .filter(
        (m) =>
          m.name &&
          m.supportedGenerationMethods?.includes("generateContent") &&
          m.name.toLowerCase().includes("gemini") &&
          m.name.toLowerCase().includes("flash") &&
          !m.name.toLowerCase().includes("audio") &&
          !m.name.toLowerCase().includes("image") &&
          !m.name.toLowerCase().includes("tts") &&
          !m.name.toLowerCase().includes("omni") &&
          !m.name.toLowerCase().includes("live") &&
          !m.name.toLowerCase().includes("robotics") &&
          !m.name.toLowerCase().includes("computer-use")
      )
      .map((m) => m.name!.replace(/^models\//, ""));

    // Rank: prefer stable/standard flash versions (e.g. gemini-3.8-flash, gemini-3.5-flash, gemini-flash-latest)
    const score = (name: string) => {
      let s = 0;
      if (name === "gemini-flash-latest") s += 500;
      const ver = name.match(/gemini-(\d+(?:\.\d+)?)-flash/);
      if (ver) s += 400 + parseFloat(ver[1]) * 10;
      if (!name.includes("preview") && !name.includes("exp")) s += 50;
      if (name.includes("lite")) s -= 15;
      return s;
    };
    candidates.sort((a, b) => score(b) - score(a));
    return candidates.slice(0, 6);
  } catch {
    return [];
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  userMessage: string,
  history: IncomingMessage[],
  groundingJson: unknown
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const recentHistory = history
    .slice(-4)
    .filter((m) => m.content && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const contents = [
    ...recentHistory,
    {
      role: "user",
      parts: [
        {
          text: `DATOS VERIFICADOS DEL DATASET (JSON):\n${JSON.stringify(
            groundingJson
          )}\n\nPREGUNTA DEL USUARIO:\n${userMessage}`,
        },
      ],
    },
  ];

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 900,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  });

  if (!res.ok) {
    let errMsg = `HTTP_${res.status}`;
    try {
      const errJson = (await res.json()) as {
        error?: { message?: string; status?: string };
      };
      if (errJson.error?.status || errJson.error?.message) {
        errMsg = `HTTP_${res.status}:${errJson.error.status ?? ""}:${(
          errJson.error.message ?? ""
        ).slice(0, 140)}`;
      }
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("EMPTY_CANDIDATE_TEXT");
  }
  return text;
}

export async function GET() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let discovered: string[] = [];
  if (apiKey) {
    discovered = await discoverFlashModels(apiKey);
    if (!cachedWorkingModel && discovered.length > 0) {
      cachedWorkingModel = discovered[0];
    }
  }
  const model =
    cachedWorkingModel || process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  return NextResponse.json({
    geminiConfigured: Boolean(apiKey),
    model,
    availableFlashModels: discovered,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const message = body?.message?.trim();

    if (!message) {
      return NextResponse.json(
        { error: "El mensaje no puede estar vacío." },
        { status: 400 }
      );
    }

    const { groundingJson, toolsUsed, suggestedAction } = buildGroundedContext(
      message,
      body.activeContext
    );

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const llmErrors: string[] = [];

    if (apiKey) {
      const discovered = await discoverFlashModels(apiKey);
      const liteCandidate =
        discovered.find((m) => m.includes("lite")) || "gemini-flash-lite-latest";
      const fastPool = Array.from(
        new Set(
          [
            cachedWorkingModel,
            liteCandidate,
            "gemini-flash-latest",
            "gemini-3.8-flash",
          ].filter((m): m is string => Boolean(m))
        )
      ).slice(0, 3);

      // Hedged parallel requests (Jeff Dean's "Tail at Scale"): first healthy Gemini model wins!
      try {
        const winner = await Promise.any(
          fastPool.map(async (model) => {
            try {
              const answer = await callGemini(
                apiKey,
                model,
                message,
                body.history ?? [],
                groundingJson
              );
              return { answer, model };
            } catch (err) {
              const reason =
                err instanceof Error ? err.message : "UNKNOWN_ERROR";
              llmErrors.push(`${model}=${reason}`);
              throw err;
            }
          })
        );

        cachedWorkingModel = winner.model;
        return NextResponse.json({
          answer: winner.answer,
          engine: "gemini",
          model: winner.model,
          toolsUsed: [...toolsUsed, `llm:${winner.model}`],
          action: suggestedAction,
        });
      } catch {
        console.error("[RappiOps AI] All hedged Gemini candidates failed:", llmErrors);
      }
    }

    // Resilient deterministic fallback (works 100% offline / zero-cost / quota-safe)
    const fallback = runLocalSemanticEngine(message, body.activeContext);
    return NextResponse.json({
      answer: fallback.answer,
      engine: "semantic-local",
      toolsUsed: fallback.toolsUsed,
      action: fallback.action ?? suggestedAction,
      fallbackDiagnostic: llmErrors.length > 0 ? llmErrors : undefined,
    });
  } catch (err) {
    console.error("[RappiOps AI] Request error:", err);
    return NextResponse.json(
      { error: "No se pudo procesar la consulta en este momento." },
      { status: 500 }
    );
  }
}
