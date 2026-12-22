# Rappi Pulse — AI-Powered Store Availability Dashboard

Aplicación web de observabilidad operativa y analítica conversacional construida para la prueba técnica **Rappi Engineering · AI Interns (2026)**.

Transforma **201 archivos CSV de telemetría real de SignalFx** (`synthetic_monitoring_visible_stores`, muestreo cada 10 segundos del 1 al 11 de febrero de 2026, GMT-5) en un dashboard interactivo con detección automática de incidentes, mapa de calor operativo y un chatbot semántico grounded (**RappiOps AI**).

---

## Arquitectura de la Solución

```
Archivo/ (201 CSVs wide-format SignalFx)
   │
   ▼  scripts/etl_process.py (Python 3.11)
   ├─ Excluye metadatos __MACOSX / ._*
   ├─ Unpivot de columnas de timestamp (10s) → serie temporal normalizada
   ├─ Deduplica 4 archivos idénticos y 1,987 timestamps solapados (0 conflictos)
   ├─ Calcula baseline robusto minuto a minuto (mediana P50 por slot HH:MM)
   ├─ Clasifica incidentes P0/P1/P2 y separa 10 ventanas nocturnas vs. 7 gaps intradía
   ▼
src/data/
   ├─ summary.json        (67 KB: KPIs, auditoría ETL, resumen diario/horario, heatmap, incidentes)
   ├─ timeseries_1m.json  (1.0 MB: 11,209 puntos agregados a 1 min para navegación fluida)
   └─ incidents_10s.json  (68 KB: resolución completa de 10s ±20 min en incidentes P0/P1)
   │
   ▼  Next.js App Router + TypeScript + Tailwind CSS + Recharts
   ├─ Dashboard Interactivo (/)
   ├─ Presentación Interactiva + Exportable a PDF (/slides)
   └─ API Serverless (/api/chat)
        ├─ Contexto Determinístico Grounded (src/lib/analytics-engine.ts)
        ├─ Modo Principal: Gemini 2.5 Flash (GEMINI_API_KEY solo server-side)
        └─ Fallback Resiliente: Motor Semántico Determinístico Local (0 alucinaciones)
```

---

## Hallazgos Clave en los Datos

1. **Calidad de Datos (Auditoría ETL):**
   - **69,128** celdas crudas en 201 CSVs → **67,141** observaciones únicas cada 10 segundos (**0 nulos**, **0 conflictos** en los 1,987 solapes).
   - Se identificaron y separaron **10 ventanas nocturnas programadas** (`~00:06 – 06:11`) de **7 gaps intradía reales** (`85.6 min` totales).
2. **Incidente Crítico `INC-01` (P0):**
   - **Martes 10 de febrero, `15:26:50 → 16:39:10` (72.3 min):** desplome de **-70.1%** en hora pico, bajando a **1,600,223** tiendas visibles frente a una línea base esperada de **5,356,331** (~3.76M tiendas visibles afectadas).
3. **Incidente Alto `INC-02` (P1) + Apagón de Telemetría:**
   - **Domingo 8 de febrero, `18:29:30 → 19:00:00` (30.5 min):** caída de **-55.6%** hasta **2,277,694**, seguida inmediatamente de una pérdida total de señal de **59.7 minutos** (`19:00:00 → 19:59:40`).
4. **Patrón Circadiano y Estacionalidad:**
   - Récord histórico: **6,198,472** tiendas visibles el **viernes 6 de febrero a las 16:00:00**.
   - Meseta pico diaria entre **14:00 y 17:59** (~5.2M–5.6M).
   - El **lunes 2 de febrero** registró una oferta sostenidamente ~26–28% inferior a la mediana semanal (coincide con día festivo regional en México).

---

## Cómo Usar y Ejecutar Localmente

### Requisitos
- Node.js 20+
- Python 3.10+ (solo si deseas re-ejecutar el pipeline ETL sobre `Archivo/`)

### 1. Instalar dependencias
```bash
npm install
```

### 2. (Opcional) Configurar Gemini API Key (Tier gratuito en Google AI Studio)
Copia `.env.example` a `.env.local` y agrega tu clave:
```bash
GEMINI_API_KEY=tu_api_key_de_google_ai_studio
GEMINI_MODEL=gemini-2.5-flash
```
> **Nota:** Si `GEMINI_API_KEY` no está configurada (o alcanza límite de cuota), el endpoint `/api/chat` conmuta automáticamente al **Motor Semántico Determinístico Local**, garantizando respuestas precisas y sin alucinaciones el 100% del tiempo.

### 3. (Opcional) Re-ejecutar el pipeline ETL
```bash
python scripts/etl_process.py
```

### 4. Correr en desarrollo o producción
```bash
npm run dev
# o build de producción:
npm run build && npm start
```
- **Dashboard:** `http://localhost:3000`
- **Presentación IA (exportable a PDF):** `http://localhost:3000/slides`

---

## Decisiones de IA y Validación de Ingeniería

- **Antigravity + Gemini como copiloto:** Aceleró el perfilado de los 201 CSVs, el diseño del ETL y la interfaz interactiva.
- **Validación crítica humana:**
  - La primera iteración del detector de anomalías usaba buckets de baseline de 10 minutos y generaba **11 falsos positivos** a las `:00` durante la rampa matutina (09:00–13:00). Se corrigió a **mediana exacta minuto a minuto**, aislando únicamente los 6 incidentes reales.
  - **Cero alucinaciones en el chatbot:** El LLM nunca calcula ni inventa cifras; recibe un bloque JSON determinístico generado por `src/lib/analytics-engine.ts` sobre la ventana consultada y el contexto activo del dashboard.
  - **Seguridad:** Ninguna API key se expone al navegador; todas las llamadas a Gemini ocurren en el servidor (`/api/chat`).

---

## Autor

**Juan Luis Vergara** — Ingeniería de Sistemas y Computación, Universidad Nacional de Colombia.
