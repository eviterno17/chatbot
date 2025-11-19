import Redis from 'ioredis';
import { UserSession, ConversationState } from '../types';
import config from '../config';
import logger from '../utils/logger';

/**
 * SessionManager - Gestiona sesiones de usuario con Redis
 *
 * Características:
 * - Almacenamiento persistente de sesiones
 * - Expiración automática de sesiones
 * - Manejo de estado conversacional
 * - Contexto de conversación
 */
class SessionManager {
  private redis: Redis;
  private readonly SESSION_PREFIX = 'session:';
  private readonly SESSION_TTL = 3600; // 1 hora en segundos

  constructor() {
    this.redis = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      db: config.redis.db,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      }
    });

    this.redis.on('connect', () => {
      logger.info('Redis connected successfully');
    });

    this.redis.on('error', (error) => {
      logger.error('Redis connection error', { error });
    });

    logger.info('SessionManager initialized');
  }

  /**
   * Crea o actualiza una sesión de usuario
   */
  public async createSession(userId: string, phoneNumber: string): Promise<UserSession> {
    const now = new Date();
    const session: UserSession = {
      userId,
      phoneNumber,
      state: ConversationState.IDLE,
      context: {},
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + this.SESSION_TTL * 1000)
    };

    await this.saveSession(session);

    logger.info('Session created', { userId, phoneNumber });

    return session;
  }

  /**
   * Obtiene la sesión de un usuario
   */
  public async getSession(userId: string): Promise<UserSession | null> {
    try {
      const key = this.getKey(userId);
      const data = await this.redis.get(key);

      if (!data) {
        return null;
      }

      const session: UserSession = JSON.parse(data);

      // Convertir strings de fecha a objetos Date
      session.createdAt = new Date(session.createdAt);
      session.updatedAt = new Date(session.updatedAt);
      session.expiresAt = new Date(session.expiresAt);

      return session;
    } catch (error) {
      logger.error('Error getting session', { userId, error });
      return null;
    }
  }

  /**
   * Obtiene o crea una sesión
   */
  public async getOrCreateSession(userId: string, phoneNumber: string): Promise<UserSession> {
    let session = await this.getSession(userId);

    if (!session) {
      session = await this.createSession(userId, phoneNumber);
    }

    return session;
  }

  /**
   * Actualiza el estado de la conversación
   */
  public async updateState(userId: string, state: ConversationState): Promise<void> {
    const session = await this.getSession(userId);

    if (!session) {
      logger.warn('Attempting to update state for non-existent session', { userId });
      return;
    }

    session.state = state;
    session.updatedAt = new Date();

    await this.saveSession(session);

    logger.debug('Session state updated', { userId, state });
  }

  /**
   * Actualiza el contexto de la sesión
   */
  public async updateContext(
    userId: string,
    updates: Partial<UserSession['context']>
  ): Promise<void> {
    const session = await this.getSession(userId);

    if (!session) {
      logger.warn('Attempting to update context for non-existent session', { userId });
      return;
    }

    session.context = {
      ...session.context,
      ...updates
    };
    session.updatedAt = new Date();

    await this.saveSession(session);

    logger.debug('Session context updated', { userId, updates });
  }

  /**
   * Guarda una variable en el contexto
   */
  public async setVariable(userId: string, key: string, value: any): Promise<void> {
    const session = await this.getSession(userId);

    if (!session) {
      logger.warn('Attempting to set variable for non-existent session', { userId });
      return;
    }

    if (!session.context.variables) {
      session.context.variables = {};
    }

    session.context.variables[key] = value;
    session.updatedAt = new Date();

    await this.saveSession(session);

    logger.debug('Session variable set', { userId, key, value });
  }

  /**
   * Obtiene una variable del contexto
   */
  public async getVariable(userId: string, key: string): Promise<any> {
    const session = await this.getSession(userId);

    if (!session || !session.context.variables) {
      return undefined;
    }

    return session.context.variables[key];
  }

  /**
   * Elimina una sesión
   */
  public async deleteSession(userId: string): Promise<void> {
    const key = this.getKey(userId);
    await this.redis.del(key);

    logger.info('Session deleted', { userId });
  }

  /**
   * Reinicia una sesión (vuelve a estado IDLE y limpia contexto)
   */
  public async resetSession(userId: string): Promise<void> {
    const session = await this.getSession(userId);

    if (!session) {
      return;
    }

    session.state = ConversationState.IDLE;
    session.context = {};
    session.updatedAt = new Date();

    await this.saveSession(session);

    logger.info('Session reset', { userId });
  }

  /**
   * Guarda la sesión en Redis
   */
  private async saveSession(session: UserSession): Promise<void> {
    const key = this.getKey(session.userId);
    const data = JSON.stringify(session);

    await this.redis.setex(key, this.SESSION_TTL, data);
  }

  /**
   * Genera la clave de Redis para una sesión
   */
  private getKey(userId: string): string {
    return `${this.SESSION_PREFIX}${userId}`;
  }

  /**
   * Extiende la expiración de una sesión
   */
  public async extendSession(userId: string): Promise<void> {
    const key = this.getKey(userId);
    await this.redis.expire(key, this.SESSION_TTL);

    logger.debug('Session extended', { userId });
  }

  /**
   * Obtiene todas las sesiones activas (útil para debugging)
   */
  public async getAllSessions(): Promise<UserSession[]> {
    const keys = await this.redis.keys(`${this.SESSION_PREFIX}*`);
    const sessions: UserSession[] = [];

    for (const key of keys) {
      const data = await this.redis.get(key);
      if (data) {
        sessions.push(JSON.parse(data));
      }
    }

    return sessions;
  }

  /**
   * Limpia todas las sesiones (útil para testing)
   */
  public async clearAllSessions(): Promise<void> {
    const keys = await this.redis.keys(`${this.SESSION_PREFIX}*`);

    if (keys.length > 0) {
      await this.redis.del(...keys);
    }

    logger.info('All sessions cleared', { count: keys.length });
  }

  /**
   * Cierra la conexión a Redis
   */
  public async disconnect(): Promise<void> {
    await this.redis.quit();
    logger.info('SessionManager disconnected');
  }
}

export default new SessionManager();
