import { PrismaClient, User as PrismaUser } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * User Model - Usando Prisma con PostgreSQL
 *
 * Funciones helper para trabajar con usuarios
 */

export type User = PrismaUser;

/**
 * Crea un nuevo usuario
 */
export async function createUser(data: {
  phoneNumber: string;
  name?: string;
  email?: string;
  timezone?: string;
  language?: string;
  reminder24h?: boolean;
  reminder1h?: boolean;
  metadata?: any;
}): Promise<User> {
  return prisma.user.create({
    data: {
      phoneNumber: data.phoneNumber,
      name: data.name,
      email: data.email,
      timezone: data.timezone || 'America/Mexico_City',
      language: data.language || 'es',
      reminder24h: data.reminder24h !== undefined ? data.reminder24h : true,
      reminder1h: data.reminder1h !== undefined ? data.reminder1h : true,
      metadata: data.metadata
    }
  });
}

/**
 * Busca un usuario por número de teléfono
 */
export async function findByPhoneNumber(phoneNumber: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: {
      phoneNumber
    }
  });
}

/**
 * Busca un usuario por ID
 */
export async function findById(id: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: { id }
  });
}

/**
 * Busca un usuario por email
 */
export async function findByEmail(email: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: { email }
  });
}

/**
 * Actualiza un usuario
 */
export async function updateUser(
  id: string,
  data: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<User> {
  return prisma.user.update({
    where: { id },
    data
  });
}

/**
 * Actualiza preferencias de recordatorios
 */
export async function updateReminderPreferences(
  id: string,
  preferences: {
    reminder24h?: boolean;
    reminder1h?: boolean;
  }
): Promise<User> {
  return prisma.user.update({
    where: { id },
    data: preferences
  });
}

/**
 * Obtiene o crea un usuario
 */
export async function getOrCreateUser(
  phoneNumber: string,
  defaultData?: Partial<User>
): Promise<User> {
  let user = await findByPhoneNumber(phoneNumber);

  if (!user) {
    user = await createUser({
      phoneNumber,
      ...defaultData
    });
  }

  return user;
}

/**
 * Elimina un usuario y todas sus citas (CASCADE)
 */
export async function deleteUser(id: string): Promise<User> {
  return prisma.user.delete({
    where: { id }
  });
}

/**
 * Exportar el cliente de Prisma
 */
export { prisma };

export default {
  create: createUser,
  findById,
  findByPhoneNumber,
  findByEmail,
  update: updateUser,
  updateReminderPreferences,
  getOrCreate: getOrCreateUser,
  delete: deleteUser,
  prisma
};
