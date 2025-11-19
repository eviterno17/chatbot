# Migración de MongoDB a PostgreSQL

## ✅ Cambios Realizados

El proyecto ha sido migrado de MongoDB a PostgreSQL usando Prisma ORM por las siguientes razones:

- **Mayor seguridad**: PostgreSQL es más robusto y maduro
- **Integridad referencial**: ACID compliance completo
- **Tipado fuerte**: Prisma genera tipos TypeScript automáticamente
- **Mejor rendimiento**: Índices y queries optimizados

## 📋 Resumen de Cambios

### 1. Dependencias
- ✅ Removido: `mongoose`
- ✅ Agregado: `@prisma/client` y `prisma`

### 2. Base de Datos
- ✅ MongoDB → PostgreSQL 16
- ✅ Esquema migrado a Prisma Schema (`prisma/schema.prisma`)

### 3. Modelos
- ✅ `src/models/Appointment.ts` - Ahora usa Prisma Client
- ✅ `src/models/User.ts` - Ahora usa Prisma Client
- ✅ UUIDs en lugar de ObjectIds
- ✅ Enums para estados de citas
- ✅ Relaciones definidas explícitamente

### 4. Servicios Actualizados
- ✅ `ConversationManager.ts`
- ✅ `reminderQueue.ts`
- ✅ `database.ts` - Nueva implementación con Prisma

### 5. Configuración
- ✅ `.env.example` - `DATABASE_URL` en lugar de `MONGODB_URI`
- ✅ `docker-compose.yml` - PostgreSQL + pgAdmin en lugar de MongoDB + Mongo Express
- ✅ `config/index.ts` - Removida sección de mongodb

## 🚀 Cómo Usar

### Instalación

```bash
# Instalar dependencias
npm install

# Generar Prisma Client
npx prisma generate

# Aplicar migraciones
npx prisma migrate dev --name init
```

### Variables de Entorno

```env
# Antes (MongoDB)
MONGODB_URI=mongodb://localhost:27017/whatsapp_chatbot

# Ahora (PostgreSQL)
DATABASE_URL=postgresql://user:password@localhost:5432/whatsapp_chatbot?schema=public
```

### Docker

```bash
# Iniciar servicios (incluye PostgreSQL)
docker-compose up -d

# Ver logs de PostgreSQL
docker logs whatsapp-chatbot-postgres

# Acceder a pgAdmin
# http://localhost:8082
# Usuario: admin@admin.com
# Password: admin123
```

### Comandos Prisma Útiles

```bash
# Ver base de datos en el browser
npm run prisma:studio

# Aplicar migración
npm run prisma:migrate

# Regenerar cliente
npm run prisma:generate

# Seed de datos de prueba
npm run prisma:seed
```

## 📊 Esquema de Base de Datos

### Tabla: users
```sql
id          UUID PRIMARY KEY
phoneNumber VARCHAR(20) UNIQUE
name        VARCHAR(255)
email       VARCHAR(255) UNIQUE
timezone    VARCHAR(100)
language    VARCHAR(10)
reminder24h BOOLEAN
reminder1h  BOOLEAN
metadata    JSONB
createdAt   TIMESTAMP
updatedAt   TIMESTAMP
```

### Tabla: appointments
```sql
id                UUID PRIMARY KEY
userId            UUID REFERENCES users(id) ON DELETE CASCADE
phoneNumber       VARCHAR(20)
date              TIMESTAMP
duration          INTEGER
description       TEXT
status            appointment_status (ENUM)
googleEventId     VARCHAR(255) UNIQUE
confirmationCode  VARCHAR(6) UNIQUE
reminder24hSent   BOOLEAN
reminder1hSent    BOOLEAN
createdAt         TIMESTAMP
updatedAt         TIMESTAMP
```

### Enum: appointment_status
```sql
PENDING
CONFIRMED
CANCELLED
COMPLETED
```

## 🔍 Diferencias Clave

### Antes (Mongoose)
```typescript
import Appointment from '../models/Appointment';

const appointment = new Appointment({
  userId,
  phoneNumber,
  date,
  duration,
  description,
  status: 'confirmed'
});

appointment.generateConfirmationCode();
await appointment.save();
```

### Ahora (Prisma)
```typescript
import AppointmentModel, { AppointmentStatus } from '../models/Appointment';

const appointment = await AppointmentModel.create({
  userId,
  phoneNumber,
  date,
  duration,
  description,
  status: AppointmentStatus.CONFIRMED
});
// confirmationCode se genera automáticamente
```

## ✨ Ventajas de Prisma

1. **Type Safety Total**
   - Tipos generados automáticamente
   - Autocomplete en IDE
   - Errores en tiempo de compilación

2. **Migraciones Automáticas**
   - Versionadas y rastreables
   - Rollback fácil
   - Historial completo

3. **Queries Optimizados**
   - Lazy loading automático
   - Prevención de N+1 queries
   - Eager loading cuando es necesario

4. **Prisma Studio**
   - UI web para ver/editar datos
   - Muy útil para desarrollo

5. **Relaciones Explícitas**
   - CASCADE deletes configurados
   - Integridad referencial garantizada

## 🛠️ Troubleshooting

### Error: "Can't reach database server"
```bash
# Verificar que PostgreSQL esté corriendo
docker ps | grep postgres

# Reiniciar PostgreSQL
docker-compose restart postgres
```

### Error: "Schema does not exist"
```bash
# Aplicar migraciones
npx prisma migrate dev
```

### Reset completo de base de datos
```bash
# ⚠️ CUIDADO: Borra todos los datos
npx prisma migrate reset

# Re-aplicar migraciones y seed
npx prisma migrate dev
npm run prisma:seed
```

## 📚 Recursos

- [Prisma Docs](https://www.prisma.io/docs)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)
- [Migración de Mongoose a Prisma](https://www.prisma.io/docs/guides/migrate-to-prisma/migrate-from-mongoose)
