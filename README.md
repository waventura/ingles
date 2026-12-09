# 📘 Inglés B1 & B2 Prácticas — Auto-Sync con Google Classroom + Vercel

Sitio web interactivo de estudio de inglés (B1, B2, Question Bank con cronómetro de 45s, Flashcards con audio TTS y Quiz) conectado a **Google Classroom** para actualizarse automáticamente en **Vercel** cada vez que suban contenido nuevo a tu clase.

## 🧱 Arquitectura

```text
Google Classroom (Anuncios, Tareas, Materiales, Docs/Slides)
        │
        ▼  (cada hora, gratis)
Google Apps Script (scripts/Code.gs)
        │  └── Gemini AI (opcional, capa gratuita):
        │      genera resúmenes en español, flashcards, quiz y preguntas de speaking
        ▼
GitHub (waventura/ingles -> data/classroom.json)
        │
        ▼  (deploy automático en ~5-10s)
Vercel (tu sitio en vivo)
```

### Estructura del proyecto
- `index.html` — Interfaz principal responsive (Tailwind CSS + nueva pestaña **📚 Classroom**).
- `js/app.js` — Lógica interactiva (TTS, cronómetro, progreso en `localStorage`, carga dinámica de JSON).
- `data/base-content.json` — Todo el contenido base de B1, B2, Q-Bank (20 preguntas), Flashcards y Quiz (28 preguntas).
- `data/classroom.json` — Archivo actualizado automáticamente por Google Apps Script con las publicaciones de Classroom y el contenido generado por IA.
- `scripts/Code.gs` y `scripts/appsscript.json` — Script de sincronización para Google Apps Script.
- `vercel.json` — Configuración de Vercel con cabeceras sin caché obsoleta para `/data/*`.

---

## 🚀 Paso 1: Subir el sitio a Vercel (2 minutos)

1. Entra a [vercel.com](https://vercel.com) e inicia sesión con tu cuenta de GitHub.
2. Haz clic en **Add New… → Project**.
3. Importa el repositorio **`waventura/ingles`**.
4. Deja las opciones por defecto (**Framework Preset: Other**, sin comando de build) y haz clic en **Deploy**.
5. ¡Listo! Cada vez que cambie `data/classroom.json` en GitHub, Vercel desplegará tu sitio actualizado automáticamente.

---

## 🔑 Paso 2: Crear tu Token de GitHub (1 minuto)

El script de Google Apps Script necesita permiso para actualizar `data/classroom.json` en tu repositorio:

1. Ve a GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Ponle nombre (ej. `classroom-sync-ingles`) y selecciona **Only select repositories → `waventura/ingles`**.
3. En **Repository permissions**, activa:
   - **Contents**: `Read and write`
4. Genera el token y cópialo (empieza con `github_pat_...`).

---

## 🤖 Paso 3: Obtener tu API Key de Gemini (Opcional, gratis)

Para que cada publicación nueva de Classroom genere automáticamente resúmenes en español, flashcards, preguntas de quiz y ejercicios de speaking:

1. Entra a [Google AI Studio](https://aistudio.google.com/apikey).
2. Haz clic en **Create API Key** y cópiala.

*(Si no configuras esta clave, la sincronización igual funcionará mostrando los anuncios, tareas y archivos adjuntos de Classroom.)*

---

## ⚙️ Paso 4: Configurar Google Apps Script (3 minutos)

1. Entra a [script.google.com](https://script.google.com) con la **misma cuenta de Google** con la que estás inscrito en tu Google Classroom.
2. Haz clic en **Nuevo proyecto** y ponle de nombre `Ingles Classroom Sync`.
3. Copia todo el contenido de [`scripts/Code.gs`](scripts/Code.gs) y pégalo en el archivo `Code.gs` del editor.
4. En el menú izquierdo, junto a **Servicios**, haz clic en **`+`** y agrega estos dos servicios:
   - **Google Classroom API** (`Classroom`)
   - **Drive API** (`Drive`)
5. En el editor, selecciona la función **`listarMisCursos`** en la barra superior y haz clic en **▶ Ejecutar** (acepta los permisos de tu cuenta de Google).
6. En el registro de ejecución verás el **`ID`** de tu clase de inglés. Cópialo.
7. Ve a **Configuración del proyecto (⚙️)** → baja hasta **Propiedades de secuencia de comandos** → **Agregar propiedad de secuencia de comandos** y agrega:

| Propiedad | Valor |
| :--- | :--- |
| `GITHUB_TOKEN` | Tu token de GitHub del Paso 2 |
| `GITHUB_OWNER` | `waventura` |
| `GITHUB_REPO` | `ingles` |
| `GITHUB_BRANCH` | `main` |
| `COURSE_ID` | El ID de tu curso de inglés del paso 6 |
| `GEMINI_API_KEY` | *(Opcional)* Tu API key de Gemini del Paso 3 |

8. Vuelve al editor, selecciona **`sincronizarClassroom`** y haz clic en **▶ Ejecutar** para hacer la primera sincronización.
9. Por último, selecciona **`configurarTriggerAutomatico`** y haz clic en **▶ Ejecutar** una sola vez.

¡Listo! Desde ese momento, cada hora Google Apps Script revisará tu Classroom; si hay contenido nuevo, lo analizará con Gemini AI, actualizará `data/classroom.json` en GitHub y Vercel publicará los cambios automáticamente.
