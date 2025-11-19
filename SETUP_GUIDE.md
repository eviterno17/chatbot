# 🚀 Guía de Configuración Completa

Esta guía te ayudará a configurar el chatbot de WhatsApp paso a paso.

## 📋 Tabla de Contenidos

1. [Prerrequisitos](#prerrequisitos)
2. [Configuración de Twilio WhatsApp](#configuración-de-twilio-whatsapp)
3. [Configuración de Google Calendar](#configuración-de-google-calendar)
4. [Configuración de PostgreSQL](#configuración-de-postgresql)
5. [Configuración de Redis](#configuración-de-redis)
6. [Variables de Entorno](#variables-de-entorno)
7. [Pruebas](#pruebas)

---

## 1. Prerrequisitos

### Instalar Node.js

```bash
# Verificar instalación
node --version  # Debe ser >= 16.x
npm --version

# Instalar (si es necesario)
# macOS/Linux
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
nvm use 18

# Windows
# Descargar de: https://nodejs.org/
```

### Instalar PostgreSQL

```bash
# macOS
brew tap postgresql/brew
brew install postgresql-community@7.0
brew services start postgresql-community@7.0

# Linux (Ubuntu/Debian)
sudo apt-get install -y postgresql

# Verificar
mongosh
```

### Instalar Redis

```bash
# macOS
brew install redis
brew services start redis

# Linux (Ubuntu/Debian)
sudo apt-get install redis-server
sudo systemctl start redis

# Verificar
redis-cli ping  # Debe responder: PONG
```

---

## 2. Configuración de Twilio WhatsApp

### Paso 1: Crear cuenta de Twilio

1. Ve a [Twilio Console](https://www.twilio.com/console)
2. Regístrate o inicia sesión
3. Ve a la sección "Messaging" → "Try it out" → "Send a WhatsApp message"

### Paso 2: Configurar WhatsApp Sandbox (Testing)

1. En Twilio Console, ve a: Messaging → Try it out → Send a WhatsApp message
2. Sigue las instrucciones para unir el sandbox:
   - Envía un mensaje de WhatsApp al número de Twilio
   - Mensaje: "join [tu-código]"
3. Guarda:
   - **Account SID**: `ACxxxxxxxxxxxxxxxxxxxxx`
   - **Auth Token**: `tu_auth_token`
   - **WhatsApp Number**: `whatsapp:+14155238886`

### Paso 3: Configurar Webhook

**Opción A: Desarrollo Local (usando ngrok)**

```bash
# Instalar ngrok
npm install -g ngrok

# Exponer puerto 3000
ngrok http 3000

# Copiar la URL HTTPS (ej: https://abc123.ngrok.io)
```

**Opción B: Servidor en Producción**

Usa tu dominio público (ej: `https://tudominio.com`)

**Configurar en Twilio:**

1. En Twilio Console → Messaging → Settings → WhatsApp Sandbox Settings
2. Configura el webhook:
   - **When a message comes in**: `https://tu-url.com/webhook/whatsapp`
   - **HTTP Method**: POST
3. Guarda los cambios

### Paso 4: Probar la conexión

```bash
# Enviar mensaje de prueba a tu número de WhatsApp
curl -X POST https://api.twilio.com/2010-04-01/Accounts/YOUR_ACCOUNT_SID/Messages.json \
  --data-urlencode "From=whatsapp:+14155238886" \
  --data-urlencode "To=whatsapp:+5215512345678" \
  --data-urlencode "Body=Hola desde el chatbot!" \
  -u YOUR_ACCOUNT_SID:YOUR_AUTH_TOKEN
```

---

## 3. Configuración de Google Calendar

### Paso 1: Crear proyecto en Google Cloud

1. Ve a [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un nuevo proyecto
   - Nombre: "WhatsApp Chatbot"
   - Click en "Create"

### Paso 2: Habilitar Google Calendar API

1. En el menú lateral → "APIs & Services" → "Library"
2. Busca "Google Calendar API"
3. Click "Enable"

### Paso 3: Crear credenciales OAuth 2.0

1. Ve a "APIs & Services" → "Credentials"
2. Click "Create Credentials" → "OAuth client ID"
3. Primero configura la pantalla de consentimiento:
   - User Type: External
   - App name: WhatsApp Chatbot
   - User support email: tu email
   - Developer contact: tu email
   - Scopes: Agregar `../auth/calendar`
4. Crear OAuth client ID:
   - Application type: Web application
   - Name: WhatsApp Chatbot Client
   - Authorized redirect URIs:
     - `http://localhost:3000/oauth2callback`
     - `https://tudominio.com/oauth2callback` (producción)
5. Descargar JSON de credenciales
6. Copiar:
   - **Client ID**: `123456789.apps.googleusercontent.com`
   - **Client Secret**: `GOCSPX-xxxxxxxxxxxxx`

### Paso 4: Obtener token de acceso

```bash
# Ejecutar script de configuración
npm run setup:google

# Seguir las instrucciones en pantalla
# El script guardará el token en token.json
```

O manualmente:

```typescript
// Ejecutar:
ts-node scripts/setup-google-oauth.ts

// Seguir las instrucciones en consola
```

### Paso 5: Verificar acceso

El script mostrará tus calendarios disponibles. Copia el ID del calendario que quieres usar:

```
📅 Calendarios disponibles:
  - Mi Calendario (primary)
  - Trabajo (trabajo@gmail.com)
```

Usa `primary` o el email específico en `GOOGLE_CALENDAR_ID`.

---

## 4. Configuración de PostgreSQL

### Local

```bash
# Iniciar PostgreSQL
postgres --dbpath=/data/db

# O con servicios del sistema
brew services start postgresql-community  # macOS
sudo systemctl start postgres             # Linux
```

### PostgreSQL Atlas (Cloud)

1. Ve a [PostgreSQL Atlas](https://www.postgresql.com/cloud/atlas)
2. Crea una cuenta gratuita
3. Crea un cluster (Free tier M0)
4. Configura acceso:
   - Database Access: Crea un usuario y contraseña
   - Network Access: Permite tu IP (0.0.0.0/0 para desarrollo)
5. Obtén la connection string:
   - Click "Connect" → "Connect your application"
   - Copia la URI: `postgresql+srv://user:pass@cluster.postgresql.net/whatsapp_chatbot`

---

## 5. Configuración de Redis

### Local

```bash
# Iniciar Redis
redis-server

# O con servicios del sistema
brew services start redis      # macOS
sudo systemctl start redis     # Linux

# Verificar
redis-cli ping  # Respuesta: PONG
```

### Redis Cloud (Producción)

1. Ve a [Redis Cloud](https://redis.com/try-free/)
2. Crea cuenta gratuita
3. Crea una base de datos
4. Obtén credenciales:
   - Host
   - Port
   - Password

---

## 6. Variables de Entorno

### Crear archivo .env

```bash
cp .env.example .env
```

### Configurar todas las variables

```env
# ========================================
# SERVER
# ========================================
NODE_ENV=development
PORT=3000
HOST=localhost

# ========================================
# TWILIO WHATSAPP
# ========================================
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=tu_auth_token_aqui
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
WEBHOOK_URL=https://tu-ngrok-url.ngrok.io/webhook/whatsapp

# ========================================
# GOOGLE CALENDAR
# ========================================
GOOGLE_CLIENT_ID=123456789.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxx
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_CALENDAR_ID=primary

# ========================================
# REDIS
# ========================================
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# ========================================
# MONGODB
# ========================================
DATABASE_URL=postgresql://localhost:27017/whatsapp_chatbot

# ========================================
# MESSAGE BUFFER (Configuración importante!)
# ========================================
MESSAGE_BUFFER_TIMEOUT=3000          # 3 segundos
MESSAGE_BUFFER_MAX_MESSAGES=10       # Máximo 10 mensajes

# ========================================
# BUSINESS CONFIGURATION
# ========================================
BUSINESS_START_HOUR=9                # 9 AM
BUSINESS_END_HOUR=18                 # 6 PM
BUSINESS_DAYS=1,2,3,4,5             # Lun-Vie (0=Dom, 6=Sáb)
TIMEZONE=America/Mexico_City

# ========================================
# APPOINTMENTS
# ========================================
DEFAULT_APPOINTMENT_DURATION=30      # 30 minutos
MIN_ADVANCE_BOOKING_HOURS=2         # Mínimo 2 horas de anticipación
MAX_ADVANCE_BOOKING_DAYS=30         # Máximo 30 días adelante

# ========================================
# REMINDERS
# ========================================
REMINDER_24H_ENABLED=true
REMINDER_1H_ENABLED=true

# ========================================
# RATE LIMITING
# ========================================
RATE_LIMIT_WINDOW_MS=60000          # 1 minuto
RATE_LIMIT_MAX_REQUESTS=30          # 30 requests por minuto

# ========================================
# LOGGING
# ========================================
LOG_LEVEL=debug                      # debug | info | warn | error
LOG_FILE_PATH=./logs/app.log
```

---

## 7. Pruebas

### Paso 1: Instalar dependencias

```bash
npm install
```

### Paso 2: Iniciar servicios

```bash
# Terminal 1: PostgreSQL
postgres

# Terminal 2: Redis
redis-server

# Terminal 3: Aplicación
npm run dev
```

### Paso 3: Verificar servicios

```bash
# Health check
curl http://localhost:3000/health

# Debe responder:
{
  "status": "healthy",
  "timestamp": "2025-11-19T00:00:00.000Z",
  "messageBuffer": {
    "activeBuffers": 0,
    "activeTimers": 0
  }
}
```

### Paso 4: Probar webhook

```bash
# Usar el script de prueba
./scripts/test-webhook.sh

# O manualmente
curl -X POST http://localhost:3000/webhook/whatsapp \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "From=whatsapp:+5215512345678" \
  -d "To=whatsapp:+14155238886" \
  -d "Body=Hola" \
  -d "MessageSid=SM123" \
  -d "ProfileName=Test"
```

### Paso 5: Probar desde WhatsApp real

1. Asegúrate de que ngrok está corriendo
2. El webhook está configurado en Twilio
3. Envía un mensaje al número de Twilio
4. Revisa los logs: `tail -f logs/app.log`

---

## 🎉 ¡Listo!

Tu chatbot está configurado y funcionando. Ahora puedes:

- ✅ Enviar mensajes desde WhatsApp
- ✅ Agendar citas
- ✅ Ver disponibilidad
- ✅ Recibir confirmaciones

## 🐛 Troubleshooting

### PostgreSQL no conecta

```bash
# Verificar que está corriendo
ps aux | grep postgres

# Reiniciar
brew services restart postgresql-community
```

### Redis no conecta

```bash
# Verificar
redis-cli ping

# Reiniciar
brew services restart redis
```

### Webhook no recibe mensajes

1. Verifica ngrok: `ngrok http 3000`
2. Verifica webhook en Twilio Console
3. Revisa logs: `tail -f logs/app.log`

### Google Calendar no funciona

```bash
# Re-ejecutar configuración OAuth
npm run setup:google
```

---

## 📚 Próximos Pasos

- [ ] Configurar dominio propio
- [ ] SSL/TLS con Let's Encrypt
- [ ] Deployment a producción
- [ ] Monitoreo y alertas
- [ ] Backup de base de datos

## 💡 Tips

- Usa `NODE_ENV=production` en producción
- Configura `LOG_LEVEL=info` en producción
- Habilita autenticación en PostgreSQL y Redis
- Usa dominios con HTTPS en producción
- Implementa rate limiting adicional si es necesario
