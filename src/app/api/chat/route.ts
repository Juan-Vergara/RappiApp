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

const SYSTEM_PROMPT = `Eres "RappiOps AI", un analista experto en observabilidad y disponibilidad de tiendas en Rappi.
Respondes preguntas sobre el dataset histórico real de SignalFx (métrica: synthetic_monitoring_visible_stores, 1–11 Feb 2026, GMT-5 Colombia).

REGLAS ESTRICTAS DE PRECISIÓN (CERO ALUCINACIONES):
1. Usa ÚNICAMENTE los números, fechas, horas e incidentes presentes en el bloque JSON de contexto verificado. Nunca inventes cifras, ciudades ni nombres de tiendas individuales (la métrica es agregada a nivel plataforma: tiendas visibles totales).
2. Si el usuario pregunta algo que no está en los datos (ej. una tienda individual específica o causa raíz interna no registrada), dilo con transparencia y explica qué sí muestra la telemetría.
3. Responde en el mismo idioma del usuario (por defecto español), de forma clara, ejecutiva y directa usando Markdown limpio (viñetas, negritas y cifras formateadas como 1,600,223 o 5.36M).
4. Cuando menciones anomalías, cita la hora exacta, el valor mínimo, el baseline esperado y el porcentaje de caída.
5. Mantén las respuestas concisas (máximo 180 palabras salvo que pidan un desglose extenso).`;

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

  const generationConfig: Record<string, unknown> = {
    temperature: 0.2,
    maxOutputTokens: 1024,
  };

  // Disable extended thinking on 2.5 models for instant sub-2s dashboard chat responses
  if (model.includes("2.5")) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents,
      generationConfig,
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
        ).slice(0, 120)}`;
      }
    } catch {
      // ignore parse failure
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
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  return NextResponse.json({
    geminiConfigured: Boolean(apiKey),
    model,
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
    const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const llmErrors: string[] = [];

    if (apiKey) {
      const modelsToTry = [
        primaryModel,
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
      ].filter((m, idx, arr) => arr.indexOf(m) === idx);

      for (const model of modelsToTry) {
        try {
          const answer = await callGemini(
            apiKey,
            model,
            message,
            body.history ?? [],
            groundingJson
          );
          return NextResponse.json({
            answer,
            engine: "gemini",
            model,
            toolsUsed: [...toolsUsed, `llm:${model}`],
            action: suggestedAction,
          });
        } catch (err) {
          const reason = err instanceof Error ? err.message : "UNKNOWN_ERROR";
          llmErrors.push(`${model}=${reason}`);
          console.error(`[RappiOps AI] Failed with ${model}:`, reason);
        }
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
