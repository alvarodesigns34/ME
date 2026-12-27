# ME — Sistema Operativo Personal

Aplicación web progresiva (PWA) personal diseñada con estética **Liquid Glass** inspirada en Apple / iOS, optimizada prioritariamente para **iPhone (Safari PWA)** y adaptada a **iPad** y **ordenador**.

## Arquitectura

- **Frontend**: React 19 + TypeScript + Vite 6 + CSS modular (`tokens.css`, `glass.css`, `layout.css`, `components.css`).
- **PWA**: `vite-plugin-pwa` (Workbox Service Worker, manifiesto, iconos iOS, pantalla `offline.html`, gestión de actualizaciones).
- **Backend y Base de Datos**: Supabase (PostgreSQL 17, Auth, Row Level Security en todas las tablas, Storage privado `me-attachments`).
- **Inteligencia Artificial**: API de Mistral (`mistral-small-2603` / Mistral Small 4 por defecto, configurable con `MISTRAL_MODEL`) ejecutada únicamente en servidor mediante la Edge Function `supabase/functions/me-assistant`.
- **Despliegue**: GitHub Actions → GitHub Pages.

## Módulos conectados

1. **Inicio**: Dashboard personalizable (reordenar y ocultar módulos), saludo, prioridades del día, balance financiero mensual, proyectos activos, renovaciones próximas, objetivos, ideas y actividad reciente.
2. **Ideas**: Captura ultrarrápida, estados, prioridades, categorías, etiquetas, archivo y conversión directa a proyecto conservando la información original.
3. **Proyectos, Tareas (Hoy) y Objetivos**:
   - Proyectos con portada visual, hitos, tareas relacionadas, notas, ideas vinculadas, historial de actividad y progreso real calculado.
   - Tareas diarias con vista *Hoy*, próximas, historial completado y recurrencia automática.
   - Objetivos a medio/largo plazo conectados a hitos, proyectos y tareas.
4. **Finanzas**: Ingresos y gastos manuales reales, categorías personalizadas, administrador de suscripciones con normalización mensual/anual separada de pagos realizados, gráficos interactivos y calendario de próximos pagos.
5. **Actividad y Estadísticas**: Línea temporal, calendario interactivo, adjuntos privados en Storage y estadísticas reales unificadas.
6. **Asistente ME (Mistral)**: Consultas sobre datos reales del usuario autenticado y confirmación explícita antes de cualquier cambio de datos.

## Configuración segura

1. Copia `.env.example` a `.env.local` (nunca subas `.env.local` a Git).
2. Define únicamente variables públicas en el frontend:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Aplica la migración SQL de `supabase/migrations/20261227000001_initial_me_schema.sql` en tu proyecto Supabase independiente de ME.
4. Despliega la Edge Function `supabase/functions/me-assistant` y añade el secreto privado directamente en Supabase:
   - `MISTRAL_API_KEY` (nunca en GitHub ni en el frontend).
   - Opcional: `MISTRAL_MODEL` (por defecto `mistral-small-2603`).
5. En GitHub → Settings → Secrets and variables → Actions → **Variables**, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, y activa GitHub Pages con origen **GitHub Actions**.

## Scripts

```bash
npm run dev            # Servidor de desarrollo
npm run typecheck      # Comprobación estricta de TypeScript
npm test               # Suite de pruebas automatizadas (Vitest)
npm run security:check # Comprobación de ausencia de secretos/datos personales
npm run build          # Compilación de producción PWA
```