#!/bin/bash

# Script para probar el webhook localmente
# Simula un mensaje de WhatsApp de Twilio

PORT=${PORT:-3000}
HOST=${HOST:-localhost}

echo "🧪 Testing WhatsApp Webhook"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Test 1: Mensaje simple
echo "📨 Test 1: Mensaje simple"
curl -X POST "http://${HOST}:${PORT}/webhook/whatsapp" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "From=whatsapp:+5215512345678" \
  -d "To=whatsapp:+14155238886" \
  -d "Body=Hola, quiero agendar una cita" \
  -d "MessageSid=SM1234567890" \
  -d "ProfileName=Juan Pérez"

echo -e "\n"

# Test 2: Múltiples mensajes (buffer test)
echo "📨 Test 2: Múltiples mensajes (testing buffer)"
echo "Enviando 3 mensajes con delay..."

curl -X POST "http://${HOST}:${PORT}/webhook/whatsapp" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "From=whatsapp:+5215512345678" \
  -d "To=whatsapp:+14155238886" \
  -d "Body=Quiero agendar" \
  -d "MessageSid=SM1234567891" \
  -d "ProfileName=Juan Pérez"

sleep 0.5

curl -X POST "http://${HOST}:${PORT}/webhook/whatsapp" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "From=whatsapp:+5215512345678" \
  -d "To=whatsapp:+14155238886" \
  -d "Body=para mañana" \
  -d "MessageSid=SM1234567892" \
  -d "ProfileName=Juan Pérez"

sleep 0.5

curl -X POST "http://${HOST}:${PORT}/webhook/whatsapp" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "From=whatsapp:+5215512345678" \
  -d "To=whatsapp:+14155238886" \
  -d "Body=a las 3pm" \
  -d "MessageSid=SM1234567893" \
  -d "ProfileName=Juan Pérez"

echo -e "\n"

# Test 3: Health check
echo "🏥 Test 3: Health Check"
curl -X GET "http://${HOST}:${PORT}/health"

echo -e "\n\n✅ Tests completados!"
echo "📝 Revisa los logs en: logs/app.log"
