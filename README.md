# 🤖 WhatsApp Calendar Chatbot

Sistema completo de chatbot para WhatsApp con integración de Google Calendar para agendamiento inteligente de citas.

## ✨ Características Principales

### 🎯 Funcionalidades Core
- **Agendamiento de Citas**: Programación inteligente de citas con validación de disponibilidad
- **Integración Google Calendar**: Sincronización bidireccional en tiempo real
- **Buffer de Mensajes Inteligente**: Sistema único que agrupa múltiples mensajes con timeout configurable
- **Gestión de Sesiones**: Manejo de estado conversacional con Redis
- **Recordatorios Automáticos**: Notificaciones 24h y 1h antes de cada cita
- **NLP Básico**: Comprensión de lenguaje natural para fechas, horas e intenciones

### 🔧 Características Técnicas
- **Message Buffering**: Captura múltiples mensajes de WhatsApp y los procesa juntos
- **Rate Limiting**: Cumplimiento de límites de API de WhatsApp
- **Queue System**: Bull para procesamiento asíncrono de recordatorios
- **Session Management**: Redis para persistencia de sesiones
- **Error Handling**: Sistema robusto de manejo de errores
- **Logging**: Winston para logs estructurados
- **TypeScript**: 100% tipado estático
- **Validaciones**: Joi para validación de datos

## 📋 Requisitos Previos

- Node.js >= 16.x
- PostgreSQL >= 14.x
- Redis >= 6.x
- Cuenta de Twilio con WhatsApp activado
- Google Cloud Project con Calendar API habilitado

## 🚀 Instalación

### 1. Clonar el repositorio
```bash
git clone <repository-url>
cd chatbot
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
```bash
cp .env.example .env
```

Edita el archivo `.env` con tus credenciales:

```env
# Twilio WhatsApp
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886

# Google Calendar
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_CALENDAR_ID=primary

# PostgreSQL
DATABASE_URL=postgresql://localhost:27017/whatsapp_chatbot

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Configuración de Negocio
BUSINESS_START_HOUR=9
BUSINESS_END_HOUR=18
BUSINESS_DAYS=1,2,3,4,5
TIMEZONE=America/Mexico_City

# Message Buffer (característica principal)
MESSAGE_BUFFER_TIMEOUT=3000
MESSAGE_BUFFER_MAX_MESSAGES=10
```

### 4. Configurar Google Calendar API

#### Obtener credenciales:
1. Ve a [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un nuevo proyecto o selecciona uno existente
3. Habilita la Google Calendar API
4. Ve a "Credenciales" → "Crear credenciales" → "ID de cliente de OAuth 2.0"
5. Configura la pantalla de consentimiento
6. Agrega `http://localhost:3000/oauth2callback` como URI de redirección
7. Descarga las credenciales y agrega al `.env`

### 5. Configurar Twilio WhatsApp

1. Crea una cuenta en [Twilio](https://www.twilio.com/)
2. Activa WhatsApp en tu cuenta
3. Configura el webhook en Twilio:
   - URL: `https://tu-dominio.com/webhook/whatsapp`
   - Método: POST
4. Agrega las credenciales al `.env`

### 6. Iniciar servicios

```bash
# PostgreSQL (si no está corriendo)
postgres

# Redis (si no está corriendo)
redis-server

# Desarrollo
npm run dev

# Producción
npm run build
npm start
```

## 🏗️ Arquitectura

```
┌─────────────┐
│  WhatsApp   │
└──────┬──────┘
       │
       ▼
┌──────────────────┐
│  Twilio Webhook  │
└──────┬───────────┘
       │
       ▼
┌──────────────────────────┐
│  Message Buffer Service  │ ◄─── ⏱️ Timeout configurable
│  (Agrupa mensajes)       │      (3 segundos default)
└──────┬───────────────────┘
       │
       ▼
┌──────────────────────┐
│  Session Manager     │ ◄──── Redis
│  (Estado usuario)    │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────────┐
│  Conversation Manager    │
│  (Lógica de negocio)     │
└──────┬───────────────────┘
       │
       ├────────────────┐
       │                │
       ▼                ▼
┌─────────────┐  ┌─────────────────┐
│   Google    │  │   PostgreSQL       │
│  Calendar   │  │  (Appointments) │
└─────────────┘  └─────────────────┘
       │
       ▼
┌─────────────────┐
│  Reminder Queue │ ◄──── Bull + Redis
│  (Recordatorios)│
└─────────────────┘
```

## 💡 Sistema de Buffer de Mensajes

### ¿Por qué es importante?

WhatsApp envía cada mensaje como un webhook separado. Si un usuario escribe:
```
"Quiero agendar"
"para mañana"
"a las 3pm"
```

El sistema recibirá 3 webhooks separados. El **Message Buffer Service** soluciona esto:

### Funcionamiento

1. **Recepción**: Cada mensaje se agrega a un buffer por usuario
2. **Timer**: Se inicia un countdown (default: 3 segundos)
3. **Reset**: Cada nuevo mensaje reinicia el timer
4. **Detección de Fin**:
   - ⏱️ Si pasan 3 segundos sin nuevos mensajes
   - 🔑 Si detecta palabras clave: "listo", "ok", "confirmar"
   - 📊 Si se alcanza el máximo de mensajes (10)
5. **Procesamiento**: Combina todos los mensajes y procesa juntos

### Configuración

```typescript
// .env
MESSAGE_BUFFER_TIMEOUT=3000        // 3 segundos
MESSAGE_BUFFER_MAX_MESSAGES=10     // Máximo 10 mensajes

// Palabras clave personalizables en:
// src/services/MessageBufferService.ts
```

### Ejemplo Real

```
Usuario escribe:
[0s]  "Hola"
[0.5s] "quiero una cita"
[1s]   "para el viernes"
[1.5s] "a las 2pm"
[4.5s] ⏰ TIMEOUT

Sistema combina: "Hola quiero una cita para el viernes a las 2pm"
→ Procesa como un solo mensaje
```

## 📱 Flujo de Conversación

### 1. Agendamiento de Cita

```
Usuario: "Hola, quiero agendar una cita"
Bot: "📅 ¿Para qué día te gustaría agendar?"

Usuario: "Mañana"
Bot: "📅 Horarios disponibles para 20/11/2025:
     1. 09:00
     2. 10:00
     3. 11:00
     ...
     Responde con el número del horario"

Usuario: "2"
Bot: "⏱️ ¿Cuánto tiempo necesitas?"

Usuario: "30 minutos"
Bot: "📝 ¿Cuál es el motivo de la cita?"

Usuario: "Consulta general"
Bot: "✅ Por favor confirma tu cita:
     📅 Fecha: 20/11/2025
     🕐 Hora: 10:00
     ⏱️ Duración: 30 minutos
     📝 Motivo: Consulta general

     ¿Es correcto?"

Usuario: "Sí"
Bot: "✅ Cita Confirmada
     🔑 Código: ABC123"
```

### 2. Cancelación

```
Usuario: "Cancelar ABC123"
Bot: "❌ Cita Cancelada
     Tu cita del 20/11/2025 10:00 ha sido cancelada."
```

### 3. Ver Citas

```
Usuario: "Mis citas"
Bot: "📅 Tus próximas citas:
     1. 20/11/2025 a las 10:00
        📝 Consulta general
        🔑 Código: ABC123"
```

## 🔍 Estados de Conversación

El sistema maneja los siguientes estados:

- `IDLE`: Sin conversación activa
- `WAITING_ACTION`: Esperando acción del usuario
- `COLLECTING_DATE`: Recopilando fecha
- `COLLECTING_TIME`: Recopilando hora
- `COLLECTING_DURATION`: Recopilando duración
- `COLLECTING_DESCRIPTION`: Recopilando motivo
- `CONFIRMING`: Esperando confirmación
- `CANCELING`: Procesando cancelación

## 🧪 Testing

```bash
# Ejecutar tests
npm test

# Con coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

## 📊 Monitoreo

### Health Check
```bash
curl http://localhost:3000/health
```

Respuesta:
```json
{
  "status": "healthy",
  "timestamp": "2025-11-19T00:00:00.000Z",
  "messageBuffer": {
    "activeBuffers": 3,
    "activeTimers": 3
  }
}
```

### Logs

Los logs se guardan en `./logs/`:
- `app.log`: Todos los logs
- `error.log`: Solo errores

Formato JSON estructurado:
```json
{
  "timestamp": "2025-11-19 12:00:00",
  "level": "info",
  "message": "Message processed successfully",
  "userId": "1234567890",
  "service": "whatsapp-chatbot"
}
```

## 🔐 Seguridad

- ✅ Variables de entorno para credenciales
- ✅ Validación de webhooks de Twilio
- ✅ Rate limiting implementado
- ✅ Sanitización de inputs
- ✅ Sesiones con expiración
- ✅ Logs sin información sensible

## 🚀 Deployment

### Docker (Recomendado)

```bash
# Build
docker build -t whatsapp-chatbot .

# Run
docker-compose up -d
```

### PM2 (Producción)

```bash
npm install -g pm2

# Iniciar
pm2 start dist/index.js --name whatsapp-chatbot

# Logs
pm2 logs whatsapp-chatbot

# Monitoreo
pm2 monit
```

### Variables de Entorno en Producción

```bash
# Webhook URL pública
WEBHOOK_URL=https://tu-dominio.com/webhook/whatsapp

# Configuración de producción
NODE_ENV=production
LOG_LEVEL=info

# Redis y PostgreSQL con autenticación
REDIS_PASSWORD=tu_password_seguro
DATABASE_URL=postgresql://user:pass@host:port/db
```

## 📈 Optimizaciones Implementadas

### 1. Message Buffering
- ✅ Reduce llamadas a la API
- ✅ Mejora UX al procesar mensajes completos
- ✅ Configurable por usuario/caso de uso

### 2. Session Caching
- ✅ Redis para sesiones rápidas
- ✅ TTL automático (1 hora)
- ✅ Reduce consultas a PostgreSQL

### 3. Queue System
- ✅ Bull para recordatorios asíncronos
- ✅ Retry automático con backoff exponencial
- ✅ No bloquea el flujo principal

### 4. Database Indexing
- ✅ Índices compuestos en Appointment
- ✅ Queries optimizados
- ✅ Sparse indexes para campos opcionales

## 🤔 Consideraciones Adicionales Implementadas

### Manejo de Zona Horaria
- ✅ moment-timezone para conversiones
- ✅ Configurable por usuario
- ✅ Respeta horario de negocio

### NLP y Parsing
- ✅ chrono-node para parseo de fechas naturales
- ✅ Múltiples formatos soportados
- ✅ Fallbacks inteligentes

### Validaciones
- ✅ Horario de negocio
- ✅ Días laborables
- ✅ Anticipación mínima/máxima
- ✅ Conflictos de calendario

### Escalabilidad
- ✅ Arquitectura modular
- ✅ Servicios independientes
- ✅ Fácil de horizontalizar
- ✅ Queue system para carga

## 📚 Estructura del Proyecto

```
chatbot/
├── src/
│   ├── config/              # Configuración
│   ├── controllers/         # Controladores HTTP
│   ├── middlewares/         # Express middlewares
│   ├── models/             # Modelos PostgreSQL
│   ├── queues/             # Bull queues
│   ├── routes/             # Rutas Express
│   ├── services/           # Lógica de negocio
│   │   ├── MessageBufferService.ts    ⭐ Buffer de mensajes
│   │   ├── SessionManager.ts           # Sesiones Redis
│   │   ├── GoogleCalendarService.ts    # Calendar API
│   │   ├── WhatsAppService.ts          # Twilio API
│   │   └── ConversationManager.ts      # Flujo conversacional
│   ├── types/              # TypeScript types
│   ├── utils/              # Utilidades
│   │   ├── intentParser.ts            # NLP básico
│   │   ├── logger.ts                  # Winston logger
│   │   └── database.ts                # PostgreSQL connection
│   └── index.ts            # Entry point
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

## 🐛 Troubleshooting

### Mensajes no se procesan
- ✅ Verificar webhook en Twilio
- ✅ Revisar logs: `tail -f logs/app.log`
- ✅ Verificar conectividad Redis/PostgreSQL

### Recordatorios no se envían
- ✅ Verificar queue: `GET /admin/queue/stats`
- ✅ Revisar configuración de zona horaria
- ✅ Verificar credenciales de Twilio

### Google Calendar no sincroniza
- ✅ Verificar OAuth tokens válidos
- ✅ Revisar permisos de Calendar API
- ✅ Verificar zona horaria configurada

## 🤝 Contribuir

1. Fork el proyecto
2. Crea una rama: `git checkout -b feature/nueva-funcionalidad`
3. Commit: `git commit -m 'Agregar nueva funcionalidad'`
4. Push: `git push origin feature/nueva-funcionalidad`
5. Pull Request

## 📝 Licencia

MIT License - ver LICENSE para más detalles

## 👤 Autor

Tu nombre - [@tutwitter](https://twitter.com/tutwitter)

## 🙏 Agradecimientos

- Twilio por la API de WhatsApp
- Google por Calendar API
- Comunidad de TypeScript
- Todos los contribuidores

---

**⭐ Si te gusta el proyecto, dale una estrella!**
