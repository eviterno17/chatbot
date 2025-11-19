# 🏗️ Arquitectura del Sistema

## Visión General

El sistema está diseñado con una arquitectura modular y escalable que separa responsabilidades y permite fácil mantenimiento y expansión.

## Diagrama de Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                        USUARIO                               │
│                     (WhatsApp Client)                        │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                   TWILIO WHATSAPP API                        │
│              (Manejo de mensajes entrantes/salientes)        │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼ HTTP POST Webhook
┌─────────────────────────────────────────────────────────────┐
│                   EXPRESS SERVER                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │         Webhook Controller                          │    │
│  │  - Recibe mensajes de WhatsApp                     │    │
│  │  - Valida payload                                  │    │
│  │  - Extrae información del mensaje                  │    │
│  └──────────────────┬──────────────────────────────────┘    │
└────────────────────┬┴──────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│            MESSAGE BUFFER SERVICE ⭐                         │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  • Agrupa mensajes múltiples del mismo usuario      │   │
│  │  • Timeout configurable (3 segundos)                │   │
│  │  • Detección de palabras clave de finalización     │   │
│  │  • Emisión de evento cuando mensaje está completo  │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼ Event: 'messageComplete'
┌─────────────────────────────────────────────────────────────┐
│              CONVERSATION MANAGER                            │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  • Orquesta el flujo de conversación                │   │
│  │  • Máquina de estados (FSM)                         │   │
│  │  • Coordina servicios                               │   │
│  │  • Manejo de errores y fallbacks                    │   │
│  └──────────────────────────────────────────────────────┘   │
└─────┬────────────┬──────────────┬─────────────┬─────────────┘
      │            │              │             │
      ▼            ▼              ▼             ▼
┌──────────┐ ┌──────────┐  ┌──────────┐  ┌─────────────┐
│ SESSION  │ │  INTENT  │  │  GOOGLE  │  │  WHATSAPP   │
│ MANAGER  │ │  PARSER  │  │ CALENDAR │  │   SERVICE   │
└────┬─────┘ └──────────┘  └────┬─────┘  └──────┬──────┘
     │                           │                │
     ▼                           ▼                ▼
┌─────────┐              ┌──────────────┐  ┌──────────┐
│  REDIS  │              │ GOOGLE API   │  │  TWILIO  │
│         │              │              │  │   API    │
└─────────┘              └──────────────┘  └──────────┘

┌─────────────────────────────────────────────────────────────┐
│                    PERSISTENCE LAYER                         │
│  ┌──────────────┐           ┌──────────────┐                │
│  │   PostgreSQL    │           │  Bull Queue  │                │
│  │              │           │  (Reminders) │                │
│  │ • Users      │           │              │                │
│  │ • Appointments│          │  ┌────────┐  │                │
│  │              │           │  │ Redis  │  │                │
│  └──────────────┘           │  └────────┘  │                │
│                             └──────────────┘                │
└─────────────────────────────────────────────────────────────┘
```

## Componentes Principales

### 1. Message Buffer Service ⭐

**Propósito**: Agrupa múltiples mensajes de WhatsApp en uno solo antes de procesarlos.

**¿Por qué es necesario?**
WhatsApp envía cada línea o mensaje corto como un webhook separado. Si un usuario escribe:
```
"Quiero agendar"
"para mañana"
"a las 3pm"
```

Sin el buffer, recibiríamos 3 requests HTTP separados y procesaríamos cada uno independientemente, lo que resultaría en respuestas confusas.

**Cómo funciona**:

```typescript
class MessageBufferService {
  private buffers: Map<userId, Buffer>
  private timers: Map<userId, Timer>

  addMessage(message) {
    // 1. Agregar mensaje al buffer del usuario
    // 2. Reiniciar timer (3 segundos)
    // 3. Verificar palabras clave de finalización
    // 4. Si se detecta fin → emitir evento
  }

  // Cuando el timer expira o se detecta fin:
  completeBuffer(userId) {
    // 1. Combinar todos los mensajes
    // 2. Emitir evento 'messageComplete'
    // 3. Limpiar buffer
  }
}
```

**Configuración**:
- `MESSAGE_BUFFER_TIMEOUT`: Tiempo de espera (default: 3000ms)
- `MESSAGE_BUFFER_MAX_MESSAGES`: Máximo de mensajes a bufferizar

### 2. Session Manager

**Propósito**: Mantiene el estado de la conversación de cada usuario.

**Almacenamiento**: Redis (rápido, con TTL automático)

**Estructura de Sesión**:
```typescript
interface UserSession {
  userId: string
  phoneNumber: string
  state: ConversationState  // IDLE, COLLECTING_DATE, etc.
  context: {
    currentAppointment?: AppointmentData
    lastIntent?: string
    variables?: {
      selectedDate?: Date
      selectedTime?: Date
      duration?: number
      // ...
    }
  }
  expiresAt: Date  // TTL: 1 hora
}
```

**Estados de Conversación**:
```
IDLE → WAITING_ACTION → COLLECTING_DATE → COLLECTING_TIME
  → COLLECTING_DURATION → COLLECTING_DESCRIPTION → CONFIRMING
```

### 3. Conversation Manager

**Propósito**: Cerebro del chatbot - orquesta toda la lógica conversacional.

**Responsabilidades**:
- Procesar mensajes completos del buffer
- Determinar acción basada en estado actual e intención
- Coordinar servicios (Calendar, WhatsApp, DB)
- Manejar transiciones de estado
- Gestionar errores y fallbacks

**Flujo de Procesamiento**:

```typescript
async processMessage(userId, phoneNumber, message) {
  // 1. Obtener sesión actual
  const session = await SessionManager.getOrCreateSession(...)

  // 2. Detectar intención
  const intent = intentParser.detectIntent(message)

  // 3. Procesar según estado
  switch (session.state) {
    case IDLE:
      return handleIdleState(intent)

    case COLLECTING_DATE:
      return handleCollectingDate(message)

    // ...
  }

  // 4. Enviar respuesta
  await WhatsAppService.sendMessage(...)

  // 5. Actualizar estado
  await SessionManager.updateState(...)
}
```

### 4. Intent Parser

**Propósito**: Extraer intenciones y entidades del texto del usuario.

**Técnicas utilizadas**:
- Regex patterns para intenciones comunes
- chrono-node para parseo de fechas naturales
- Pattern matching para números, horas, etc.

**Entidades extraídas**:
- Fechas ("mañana", "15 de marzo", "próximo viernes")
- Horas ("3pm", "15:30", "a las 2")
- Duración ("30 minutos", "1 hora")
- Códigos de confirmación
- Números (para selección de opciones)

### 5. Google Calendar Service

**Propósito**: Interfaz con Google Calendar API.

**Funcionalidades**:
- ✅ Verificar disponibilidad para una fecha/hora
- ✅ Obtener slots disponibles para un día
- ✅ Crear eventos
- ✅ Actualizar eventos
- ✅ Cancelar eventos
- ✅ Validar horarios de negocio

**Validaciones implementadas**:
```typescript
isWithinBusinessHours(date) {
  // ✓ Día de la semana laborable
  // ✓ Hora dentro del horario (9am-6pm)
  // ✓ Fecha en el futuro
  // ✓ Anticipación mínima (2 horas)
  // ✓ Anticipación máxima (30 días)
}
```

### 6. WhatsApp Service

**Propósito**: Interfaz con Twilio WhatsApp API.

**Métodos principales**:
```typescript
- sendMessage(to, message)
- sendFormattedMessage(to, sections)
- sendMessageWithOptions(to, message, options)
- sendAppointmentConfirmation(...)
- sendReminder(...)
- sendErrorMessage(...)
```

**Formateo de mensajes**:
- ✅ Markdown para bold (*texto*)
- ✅ Italic para footers (_texto_)
- ✅ Emojis para mejor UX
- ✅ Listas numeradas para opciones

### 7. Reminder Queue

**Propósito**: Sistema de colas para envío programado de recordatorios.

**Tecnología**: Bull (queue library sobre Redis)

**Tipos de recordatorios**:
- 24 horas antes de la cita
- 1 hora antes de la cita

**Flujo**:
```typescript
// Al crear una cita:
await ReminderQueue.scheduleReminders(
  appointmentId,
  phoneNumber,
  appointmentDate
)

// Bull programa los jobs con delay calculado
// Cuando llega el momento:
async processReminderJob(job) {
  // 1. Verificar que la cita siga confirmada
  // 2. Verificar que no se haya enviado
  // 3. Enviar mensaje de WhatsApp
  // 4. Marcar como enviado
}
```

## Flujo Completo de Agendamiento

### 1. Usuario envía mensaje inicial

```
Usuario: "Quiero agendar una cita para mañana"
```

**Procesamiento**:
1. Webhook recibe mensaje → `WebhookController`
2. Se agrega al buffer → `MessageBufferService`
3. Timeout de 3s espera más mensajes
4. Al expirar, emite evento `messageComplete`

### 2. Procesamiento del mensaje

```
ConversationManager recibe mensaje completo
→ Obtiene sesión (IDLE)
→ Detecta intent: "schedule"
→ Extrae entidad: fecha = "mañana"
```

### 3. Verificación de disponibilidad

```
GoogleCalendarService.getAvailableSlots(mañana)
→ Consulta Google Calendar API
→ Retorna slots disponibles
→ Filtra por horario de negocio
```

### 4. Presentación de opciones

```
WhatsAppService.sendMessage(
  "📅 Horarios disponibles:
   1. 09:00
   2. 10:00
   3. 11:00"
)

SessionManager.updateState(COLLECTING_TIME)
SessionManager.setVariable('availableSlots', slots)
```

### 5. Usuario selecciona hora

```
Usuario: "2"

ConversationManager (estado: COLLECTING_TIME)
→ Extrae selección: opción 2 = 10:00
→ Valida disponibilidad aún existe
→ Pide duración
```

### 6. Confirmación y creación

```
Usuario: "Sí"

ConversationManager (estado: CONFIRMING)
→ Crea appointment en PostgreSQL
→ Crea evento en Google Calendar
→ Genera código de confirmación
→ Programa recordatorios (Bull Queue)
→ Envía confirmación a WhatsApp
→ Resetea sesión a IDLE
```

## Escalabilidad y Performance

### Optimizaciones Implementadas

1. **Message Buffering**
   - ✅ Reduce procesamiento innecesario
   - ✅ Mejora comprensión del contexto
   - ✅ Menor carga en APIs

2. **Session Caching (Redis)**
   - ✅ Acceso ultra-rápido a sesiones
   - ✅ TTL automático (no requiere limpieza)
   - ✅ Reduce consultas a PostgreSQL

3. **Queue System (Bull)**
   - ✅ Procesamiento asíncrono
   - ✅ Retry automático con backoff
   - ✅ No bloquea flujo principal

4. **Database Indexing**
   - ✅ Índices compuestos en queries frecuentes
   - ✅ Sparse indexes para campos opcionales

### Límites y Consideraciones

| Componente | Límite | Notas |
|------------|--------|-------|
| Twilio WhatsApp | 60 msg/hora (sandbox) | 1000 msg/seg en producción |
| Google Calendar API | 1M requests/día | Rarely exceeded |
| Redis | Memoria disponible | ~1MB por 10K sesiones |
| PostgreSQL | Basado en plan | M0 (free): 512MB |

## Seguridad

### Medidas Implementadas

1. **Autenticación**
   - ✅ Validación de webhooks de Twilio
   - ✅ OAuth2 para Google Calendar
   - ✅ Variables de entorno para credenciales

2. **Validación de Datos**
   - ✅ Joi schemas para inputs
   - ✅ Sanitización de mensajes
   - ✅ Rate limiting

3. **Privacidad**
   - ✅ TTL en sesiones (auto-expire)
   - ✅ No se almacenan mensajes completos
   - ✅ Logs sin PII

## Monitoreo y Observabilidad

### Logging (Winston)

```typescript
logger.info('Appointment created', {
  appointmentId,
  userId,
  date
})
```

**Niveles**:
- `error`: Errores críticos
- `warn`: Advertencias
- `info`: Eventos importantes
- `debug`: Debugging detallado

### Health Checks

```bash
GET /health
```

Retorna:
```json
{
  "status": "healthy",
  "messageBuffer": {
    "activeBuffers": 3,
    "activeTimers": 3
  }
}
```

## Extensibilidad

### Agregar nuevas intenciones

```typescript
// 1. Agregar patrón en intentParser.ts
reschedule: [/reprogramar/i, /cambiar/i]

// 2. Agregar handler en ConversationManager
case 'reschedule':
  return await handleReschedule(...)

// 3. Agregar estado si es necesario
enum ConversationState {
  // ...
  RESCHEDULING
}
```

### Agregar nuevos servicios

```typescript
// Ejemplo: SMS notifications
class SMSService {
  async sendSMS(to, message) {
    // Implementación
  }
}

// Usar en ConversationManager
await SMSService.sendSMS(...)
```

## Mejoras Futuras Posibles

- [ ] NLP avanzado con ML (Dialogflow, Rasa)
- [ ] Multi-idioma
- [ ] Dashboard de administración
- [ ] Analytics y métricas
- [ ] WebSockets para actualizaciones en tiempo real
- [ ] Integración con más calendarios (Outlook, etc.)
- [ ] Pagos integrados (Stripe)
- [ ] Videollamadas integradas
