import { NextResponse } from "next/server";
import {
  buildGroundedContext,
  runLocalSemanticEngine,
} from "@/lib/analytics-engine";

export const runtime = "nodejs";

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

  const recentHistory = history.slice(-4).map((m) => ({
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
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 700,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Empty response from Gemini API");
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

    if (apiKey) {
      const modelsToTry = [primaryModel, "gemini-2.0-flash"].filter(
        (m, idx, arr) => arr.indexOf(m) === idx
      );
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
          console.error(`[RappiOps AI] Failed with ${model}:`, err);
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
    });
  } catch (err) {
    console.error("[RappiOps AI] Request error:", err);
    return NextResponse.json(
      { error: "No se pudo procesar la consulta en este momento." },
      { status: 500 }
    );
  }
}
