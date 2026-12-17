# Asistente IA de energía: qué tiene que hacer el backend

**Para:** backend (repo `energy`) y base de datos.
**Base:** fase 3 de `propuesta-facturas-backend.md`.

## Tareas

1. **API:** cuatro endpoints (recibir la pregunta, consultar la respuesta, ver una conversación y el estado del servicio), con permisos y un límite de 30 preguntas por hora por usuario.
2. **Base de datos:**
   - dos tablas nuevas, una de conversaciones y otra de mensajes, que se borran a los 90 días;
   - un caché compartido (Redis o una tabla), que necesita el límite por usuario;
   - el registro del módulo de permiso `asistente`, asignado por usuario.
3. **Celery:** una cola propia con su worker, para que las preguntas no frenen a los gateways.
4. **Agente:** el prompt con reglas de privacidad, hasta 18 rondas con el modelo y la validación del JSON de respuesta antes de guardarlo.
5. **Herramientas fijas en vez de SQL libre:** sedes, estructura, últimas lecturas, consumo, comparación de puntos, potencia y alertas. El estimado del ciclo queda apagado por ahora.
6. **Cálculo:** una función de kWh y kW por punto con la misma regla de la facturación.
7. **Modelo de IA:** OpenRouter por defecto, con la clave en el `.env` del servidor.
8. **API de tableros:** agregar el campo `is_main`.
9. **Antes de abrirlo a clientes:** revisar los contadores que se reinician y los equipos que reportan en vatios, y pasar las pruebas de permisos y de ataques.

## Entrega

- Un entorno de pruebas.
- Usuarios de prueba.
- Respuestas JSON de ejemplo.
- Los endpoints documentados en Swagger.

## Por decidir

- Proveedor de IA: OpenRouter o Bedrock.
- Cómo calcular los kWh cuando el contador se reinicia.
- Si `consumption-distribution` pasa a calcular igual que el asistente.
- Si el staff de ZEIA puede consultar todas las empresas.
- Cuánto tiempo se guardan las conversaciones.
