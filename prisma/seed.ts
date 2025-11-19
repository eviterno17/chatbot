import { PrismaClient } from '@prisma/client';
import logger from '../src/utils/logger';

const prisma = new PrismaClient();

async function main() {
  logger.info('Starting database seed...');

  // Limpiar datos existentes (solo en desarrollo)
  if (process.env.NODE_ENV === 'development') {
    logger.info('Cleaning existing data...');
    await prisma.appointment.deleteMany();
    await prisma.user.deleteMany();
    logger.info('Existing data cleaned');
  }

  // Crear usuarios de ejemplo
  const user1 = await prisma.user.create({
    data: {
      phoneNumber: '+5215512345678',
      name: 'Juan Pérez',
      email: 'juan@example.com',
      timezone: 'America/Mexico_City',
      language: 'es',
      reminder24h: true,
      reminder1h: true,
      metadata: {
        source: 'seed',
        testUser: true
      }
    }
  });

  logger.info('User created', { userId: user1.id, phoneNumber: user1.phoneNumber });

  // Crear cita de ejemplo
  const appointment1 = await prisma.appointment.create({
    data: {
      userId: user1.id,
      phoneNumber: user1.phoneNumber,
      date: new Date(Date.now() + 24 * 60 * 60 * 1000), // Mañana
      duration: 30,
      description: 'Consulta general de prueba',
      status: 'CONFIRMED',
      confirmationCode: 'ABC123',
      reminder24hSent: false,
      reminder1hSent: false
    }
  });

  logger.info('Appointment created', {
    appointmentId: appointment1.id,
    confirmationCode: appointment1.confirmationCode
  });

  logger.info('Seed completed successfully!');
}

main()
  .catch((e) => {
    logger.error('Error seeding database', { error: e });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
