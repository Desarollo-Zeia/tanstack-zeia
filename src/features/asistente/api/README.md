# Asistente IA — API

Servicio aparte (`zeia-ia/api_cliente.py`). Base URL en `VITE_CHAT_API_URL`
(por defecto `http://127.0.0.1:8010/api/cliente`). Header `Authorization: Token <token del login>`.

| Método | Ruta | Body | Respuesta |
|--------|------|------|-----------|
| GET | `/health` | – | `{ ok: true }` |
| GET | `/me` | – | `{ user: {id, nombre}, empresas: [{id, name}], sugerencias: string[] }` |
| POST | `/chat` | `{ message, session_id? }` | `{ session_id, answer (Markdown), charts[], error: null \| 'incompleto' }` |
| POST | `/reset` | `{ session_id }` | `{ ok: true }` |

- Respuesta síncrona de 20–120 s: timeout del cliente 180 s (`CHAT_TIMEOUT_MS`).
- Mensaje de 1 a 2000 caracteres. 30 preguntas por hora. Sesión de 120 min sin uso, en memoria del servidor.
- Errores `{ detail }`: 400 mensaje inválido · 401 token · 403 sin acceso · 404 sesión vencida · 429 límite · 502 modelo · 503 base.
- `charts[]`: `{ chart_type: 'line'|'bar'|'area'|'pie', title, x: string[], series: [{name, data}], y_unit }`.
- CORS: el origen del front debe estar en `CLIENTE_CORS_ORIGINS` del backend.
