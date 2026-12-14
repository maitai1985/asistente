# Nexo Asistente

Asistente virtual moderno, personalizable y adaptable (*responsive*) con soporte multimotor (**Ollama**, **Hermes**, **APIs externas compatibles con OpenAI** y **Gemini**), dictado y comandos por voz, lectura en voz alta en tiempo real, adjuntos de texto/código, almacenamiento local del historial y exportación en múltiples formatos.

---

## Características principales

### 1. Conexión multimotor y streaming en tiempo real
- **Ollama**: Conexión directa a servidores locales (`http://localhost:11434`) o remotos con autodetección de modelos instalados.
- **Hermes**: Soporte dual tanto para **Hermes Agent / OpenAI v1** (`http://localhost:8000/v1`) como para **Hermes vía Ollama**, con soporte opcional de token Bearer.
- **API Externa (OpenAI-compatible)**: Plantillas rápidas para **OpenAI**, **OpenRouter**, **Groq** y **LM Studio**, cabeceras personalizadas opcionales (por ejemplo `HTTP-Referer`) y clave API almacenada únicamente en el navegador (`localStorage`).
- **Gemini (integrado en servidor)**: Streaming de respuestas mediante `@google/genai` a través de ruta segura en Express (`gemini-4-hydrogen` y `gemini-3.1-flash-lite`) sin exponer claves en el cliente.
- **Proxy CORS opcional en servidor**: Para servidores Ollama, Hermes o APIs remotas con restricciones CORS, con validación de destino en el backend.
- **Parámetros ajustables**: Selector de *prompt* del sistema (con plantillas rápidas), temperatura, máximo de tokens y tamaño de ventana de contexto.

### 2. Voz y lectura en tiempo real
- **Dictado por micrófono**: Reconocimiento de voz continuo e intermedio mediante Web Speech API (`es-ES`, `es-MX`, `es-AR`, `en-US`, `pt-BR`, `fr-FR`) con envío automático opcional al finalizar la frase.
- **Lectura en tiempo real (TTS)**: Síntesis de voz por frases conforme llegan los fragmentos del *streaming*, omitiendo bloques de código para una locución natural, con selector de voz del sistema, velocidad, tono, botón de **prueba de voz en ajustes** y barra flotante para pausar, reanudar o detener.
- **Comandos de voz directos**:
  - `"Nuevo chat"` — Crea una nueva conversación.
  - `"Limpiar chat"` — Vacía los mensajes de la conversación actual.
  - `"Modo oscuro"` / `"Modo claro"` / `"Modo automático"` — Cambia el tema visual.
  - `"Exportar chat"` — Abre el modal de exportación.
  - `"Abrir configuración"` — Abre el cajón de ajustes.
  - `"Leer último mensaje"` — Reproduce en voz alta la última respuesta.
  - `"Detener lectura"` — Silencia la reproducción TTS.
  - `"Activar lectura automática"` — Alterna la lectura en tiempo real.

### 3. Interfaz moderna, productiva y responsive
- **Diseño adaptable**: Barra lateral colapsable (cerrada por defecto en móviles), altura dinámica (`100dvh`) con áreas seguras (`viewport-fit=cover`), botones táctiles accesibles, tarjetas de inicio adaptables y paneles modales adaptados a pantallas pequeñas.
- **Adjuntos de archivos**: Adjunta hasta 4 archivos de texto o código (`.txt`, `.md`, `.json`, `.csv`, `.ts`, `.tsx`, `.js`, `.py`, `.html`, `.css`, `.sql`, `.yaml`, `.log`, hasta 200 KB cada uno) directamente al mensaje.
- **Desplazamiento inteligente y atajos de teclado**:
  - Auto-scroll inteligente durante el *streaming* sin interrumpir la lectura manual y botón flotante **"Ir al final"**.
  - `Ctrl / Cmd + K` — Nueva conversación.
  - `Ctrl / Cmd + ,` — Abrir o cerrar ajustes.
  - `Escape` — Cerrar modales activos o detener la generación en curso.
- **Personalización visual coherente**:
  - Nombre y emblema del asistente configurables (`Prisma 3D`, `Orbital`, `Vector`, `Onda`, `Inicial`).
  - **Modo oscuro automático**: Sigue la preferencia del sistema operativo y opcionalmente el horario nocturno (`20:00 – 07:00`), o modo manual claro/oscuro.
  - **5 colores de acento**: Cobalto, Mint, Ámbar, Violeta y Titanio aplicados de forma global en la interfaz.
  - **Estilos de chat**: *Burbujas* o *Editorial*, además de 3 escalas tipográficas (*Chico*, *Normal*, *Amplio*).
- **Renderizado enriquecido**: Markdown completo (`react-markdown` + `remark-gfm`) con tablas desplazables, bloques de código con botón de copia rápida, edición/reenvío de mensajes, regeneración de la última respuesta y botón para vaciar el chat activo.

### 4. Historial local y exportación multiformato
- **Persistencia local**: Conversaciones y ajustes guardados automáticamente en `localStorage`, con buscador instantáneo, **fijado de chats arriba (`Fijadas`)**, renombrado, borrado e indicador de espacio ocupado.
- **Exportación en 5 formatos**:
  - **Markdown (`.md`)**
  - **JSON (`.json`)**
  - **HTML autónomo (`.html`)** con formato para bloques de código y soporte automático de tema claro/oscuro
  - **Texto plano (`.txt`)**
  - **CSV (`.csv`)** compatible con Excel/Google Sheets
- **Copia de seguridad completa**: Exportación e importación de todo el historial de conversaciones en un archivo JSON de respaldo.

---

## Requisitos e instalación

- **Node.js** 18+ (recomendado Node.js 22)
- **npm**

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Copia `.env.example` a `.env` y ajusta tus variables si deseas habilitar el motor Gemini integrado:

```env
GEMINI_API_KEY="TU_CLAVE_DE_GEMINI"
APP_URL="http://localhost:3000"
```

> Nota: Si solo utilizas **Ollama**, **Hermes** o una **API externa**, no necesitas configurar `GEMINI_API_KEY`.

### 3. Ejecutar en desarrollo

```bash
npm run dev
```

La aplicación y la API se iniciarán en `http://localhost:3000`.

### 4. Compilar y ejecutar en producción

```bash
npm run build
NODE_ENV=production npx tsx server.ts
```

### 5. Ejecutar con Docker

El proyecto incluye un `Dockerfile` listo para construir y servir la aplicación en el puerto `3000`:

```bash
docker build -t nexo-asistente .
docker run -p 3000:3000 -e GEMINI_API_KEY="TU_CLAVE_DE_GEMINI" nexo-asistente
```

### Otros scripts disponibles

- `npm run lint` — Comprueba tipos de TypeScript (`tsc --noEmit`).
- `npm run preview` — Previsualiza el bundle compilado con Vite.
- `npm run clean` — Elimina `dist` y artefactos compilados.

---

## Conectar Ollama o Hermes en local

Si accedes desde un navegador a tu instancia local de Ollama (`http://localhost:11434`), asegúrate de habilitar los orígenes CORS permitidos al iniciar Ollama:

```bash
OLLAMA_ORIGINS="*" ollama serve
```

Si conectas un servidor remoto con CORS restringido (tanto para Ollama, Hermes o APIs externas), activa la opción **"Usar proxy del servidor"** en el panel **Configuración → Motores y API** para enrutar las peticiones a través de `/api/proxy/chat` y `/api/proxy/models`.

---

## Endpoints del servidor (`server.ts`)

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica el estado del servidor y si `GEMINI_API_KEY` está configurada. |
| `POST` | `/api/gemini/chat` | Streaming SSE hacia Gemini usando `@google/genai` en el servidor. |
| `POST` | `/api/proxy/chat` | Proxy de streaming hacia endpoints externos Ollama, Hermes u OpenAI-compatibles. |
| `POST` | `/api/proxy/models` | Proxy de consulta para probar la conexión y listar modelos disponibles. |

---

## Estructura del proyecto

```text
├── Dockerfile                 # Imagen Docker basada en Node 22 Alpine
├── server.ts                  # Servidor Express + Vite middleware y proxy CORS / Gemini
├── index.html                 # Punto de entrada HTML, fuentes y tema inicial sin parpadeo
├── metadata.json              # Metadatos y permisos de micrófono de la aplicación
├── package.json               # Dependencias y scripts del proyecto
├── tsconfig.json              # Configuración de TypeScript
├── vite.config.ts             # Configuración de Vite y copia de assets en build
├── src/
│   ├── main.tsx               # Arranque de React
│   ├── App.tsx                # Interfaz principal de chat, adjuntos, streaming y voz
│   ├── index.css              # Estilos globales con Tailwind CSS v4 y variables de acento
│   ├── types/
│   │   └── chat.ts            # Tipos TypeScript para mensajes, conversaciones y ajustes
│   ├── services/
│   │   ├── aiClient.ts        # Cliente unificado de streaming y test para todos los motores
│   │   ├── storage.ts         # Persistencia en localStorage y presets de prompts
│   │   ├── voiceService.ts    # Síntesis TTS en tiempo real y parser de comandos de voz
│   │   └── exportChat.ts      # Generadores de exportación (MD, JSON, HTML, TXT, CSV)
│   └── components/
│       ├── AssistantAvatar.tsx# Emblemas visuales y avatar del asistente
│       ├── Sidebar.tsx        # Barra lateral con buscador, chats fijados e historial
│       ├── SettingsDrawer.tsx # Panel de configuración de motores, interfaz y voz
│       ├── ExportModal.tsx    # Modal de exportación y copias de seguridad JSON
│       └── MarkdownMessage.tsx# Renderizado de Markdown y bloques de código
└── README.md
```

---

## Stack tecnológico

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons, `react-markdown`, `remark-gfm`
- **Backend**: Node.js, Express, Vite 8, `@google/genai`
- **APIs de navegador**: Web Speech API (`SpeechRecognition` + `speechSynthesis`), `localStorage`, Fetch Streams (`ReadableStream`)
