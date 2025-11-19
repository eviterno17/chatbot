import { PrismaClient, Appointment as PrismaAppointment, AppointmentStatus } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Appointment Model - Usando Prisma con PostgreSQL
 *
 * Funciones helper para trabajar con citas
 */

export type Appointment = PrismaAppointment;
export { AppointmentStatus };

/**
 * Genera un código de confirmación único de 6 caracteres
 */
export function generateConfirmationCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Crea una nueva cita
 */
export async function createAppointment(data: {
  userId: string;
  phoneNumber: string;
  date: Date;
  duration: number;
  description: string;
  status?: AppointmentStatus;
  googleEventId?: string;
}): Promise<Appointment> {
  const confirmationCode = generateConfirmationCode();

  return prisma.appointment.create({
    data: {
      ...data,
      confirmationCode,
      status: data.status || AppointmentStatus.PENDING
    }
  });
}

/**
 * Busca una cita por código de confirmación
 */
export async function findByConfirmationCode(code: string): Promise<Appointment | null> {
  return prisma.appointment.findUnique({
    where: {
      confirmationCode: code.toUpperCase()
    }
  });
}

/**
 * Busca una cita por ID
 */
export async function findById(id: string): Promise<Appointment | null> {
  return prisma.appointment.findUnique({
    where: { id }
  });
}

/**
 * Actualiza una cita
 */
export async function updateAppointment(
  id: string,
  data: Partial<Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<Appointment> {
  return prisma.appointment.update({
    where: { id },
    data
  });
}

/**
 * Busca citas por número de teléfono
 */
export async function findByPhoneNumber(
  phoneNumber: string,
  options?: {
    status?: AppointmentStatus[];
    fromDate?: Date;
    limit?: number;
  }
): Promise<Appointment[]> {
  return prisma.appointment.findMany({
    where: {
      phoneNumber,
      ...(options?.status && { status: { in: options.status } }),
      ...(options?.fromDate && { date: { gte: options.fromDate } })
    },
    orderBy: {
      date: 'asc'
    },
    take: options?.limit
  });
}

/**
 * Busca citas por userId
 */
export async function findByUserId(
  userId: string,
  options?: {
    status?: AppointmentStatus[];
    fromDate?: Date;
    limit?: number;
  }
): Promise<Appointment[]> {
  return prisma.appointment.findMany({
    where: {
      userId,
      ...(options?.status && { status: { in: options.status } }),
      ...(options?.fromDate && { date: { gte: options.fromDate } })
    },
    orderBy: {
      date: 'asc'
    },
    take: options?.limit
  });
}

/**
 * Marca recordatorios como enviados
 */
export async function markReminderSent(
  id: string,
  type: '24h' | '1h'
): Promise<Appointment> {
  return prisma.appointment.update({
    where: { id },
    data: {
      ...(type === '24h' && { reminder24hSent: true }),
      ...(type === '1h' && { reminder1hSent: true })
    }
  });
}

/**
 * Cancela una cita
 */
export async function cancelAppointment(id: string): Promise<Appointment> {
  return prisma.appointment.update({
    where: { id },
    data: {
      status: AppointmentStatus.CANCELLED
    }
  });
}

/**
 * Exportar el cliente de Prisma para uso directo si es necesario
 */
export { prisma };

export default {
  create: createAppointment,
  findById,
  findByConfirmationCode,
  findByPhoneNumber,
  findByUserId,
  update: updateAppointment,
  cancel: cancelAppointment,
  markReminderSent,
  prisma
};
