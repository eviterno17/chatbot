import { PrismaClient } from '@prisma/client';
import logger from './logger';

/**
 * Database Service - PostgreSQL con Prisma
 *
 * Singleton para manejar la conexión a PostgreSQL
 */
class Database {
  private static instance: Database;
  private prisma: PrismaClient;
  private connected: boolean = false;

  private constructor() {
    this.prisma = new PrismaClient({
      log: [
        { level: 'warn', emit: 'event' },
        { level: 'error', emit: 'event' }
      ]
    });

    // Event listeners para logging
    this.prisma.$on('warn' as never, (e: any) => {
      logger.warn('Prisma warning', { event: e });
    });

    this.prisma.$on('error' as never, (e: any) => {
      logger.error('Prisma error', { event: e });
    });
  }

  public static getInstance(): Database {
    if (!Database.instance) {
      Database.instance = new Database();
    }
    return Database.instance;
  }

  /**
   * Conecta a la base de datos
   */
  public async connect(): Promise<void> {
    try {
      // Prisma se conecta automáticamente, pero vamos a verificar la conexión
      await this.prisma.$connect();

      // Test de conexión
      await this.prisma.$queryRaw`SELECT 1`;

      this.connected = true;

      logger.info('PostgreSQL connected successfully via Prisma', {
        database: process.env.DATABASE_URL?.split('@')[1]?.split('/')[1] || 'unknown'
      });

    } catch (error) {
      logger.error('Failed to connect to PostgreSQL', { error });
      this.connected = false;
      throw error;
    }
  }

  /**
   * Desconecta de la base de datos
   */
  public async disconnect(): Promise<void> {
    try {
      await this.prisma.$disconnect();
      this.connected = false;
      logger.info('PostgreSQL disconnected successfully');
    } catch (error) {
      logger.error('Error disconnecting from PostgreSQL', { error });
      throw error;
    }
  }

  /**
   * Verifica si está conectado
   */
  public isConnected(): boolean {
    return this.connected;
  }

  /**
   * Obtiene el cliente de Prisma
   */
  public getClient(): PrismaClient {
    return this.prisma;
  }

  /**
   * Health check
   */
  public async healthCheck(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      logger.error('Database health check failed', { error });
      return false;
    }
  }
}

export default Database.getInstance();
