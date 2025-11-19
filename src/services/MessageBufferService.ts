import { EventEmitter } from 'events';
import { WhatsAppMessage, BufferedMessage } from '../types';
import logger from '../utils/logger';
import config from '../config';

/**
 * MessageBufferService - Maneja múltiples mensajes de WhatsApp con timeout
 *
 * Características:
 * - Buffer de mensajes por usuario con timeout configurable
 * - Detección automática de fin de mensaje
 * - Palabras clave de finalización
 * - Emisión de eventos cuando el mensaje está completo
 */
class MessageBufferService extends EventEmitter {
  private buffers: Map<string, BufferedMessage>;
  private timers: Map<string, NodeJS.Timeout>;
  private readonly timeout: number;
  private readonly maxMessages: number;

  // Palabras clave que indican que el usuario terminó de escribir
  private readonly completionKeywords = [
    'listo',
    'ok',
    'confirmar',
    'si',
    'sí',
    'enviar',
    'agendar',
    'reservar',
    'ya',
    'eso es todo',
    'nada más',
    'gracias'
  ];

  constructor() {
    super();
    this.buffers = new Map();
    this.timers = new Map();
    this.timeout = config.messageBuffer.timeout;
    this.maxMessages = config.messageBuffer.maxMessages;

    logger.info('MessageBufferService initialized', {
      timeout: this.timeout,
      maxMessages: this.maxMessages
    });
  }

  /**
   * Agrega un mensaje al buffer del usuario
   */
  public addMessage(message: WhatsAppMessage): void {
    const userId = this.extractUserId(message.from);

    logger.debug('Adding message to buffer', {
      userId,
      messageLength: message.body.length,
      timestamp: message.timestamp
    });

    // Obtener o crear buffer para el usuario
    let buffer = this.buffers.get(userId);

    if (!buffer) {
      buffer = {
        messages: [],
        userId,
        startTime: new Date(),
        lastMessageTime: new Date(),
        isComplete: false
      };
      this.buffers.set(userId, buffer);
    }

    // Agregar mensaje al buffer
    buffer.messages.push(message);
    buffer.lastMessageTime = new Date();

    // Verificar si el mensaje indica finalización
    const isCompletionMessage = this.isCompletionMessage(message.body);

    // Verificar si se alcanzó el máximo de mensajes
    const maxReached = buffer.messages.length >= this.maxMessages;

    if (isCompletionMessage || maxReached) {
      logger.info('Message completion detected', {
        userId,
        reason: isCompletionMessage ? 'completion_keyword' : 'max_messages',
        totalMessages: buffer.messages.length
      });

      this.completeBuffer(userId);
      return;
    }

    // Reiniciar timer
    this.resetTimer(userId);
  }

  /**
   * Verifica si el mensaje contiene palabras clave de finalización
   */
  private isCompletionMessage(messageBody: string): boolean {
    const normalized = messageBody.toLowerCase().trim();

    // Verificar palabras clave exactas
    if (this.completionKeywords.includes(normalized)) {
      return true;
    }

    // Verificar si el mensaje termina con alguna palabra clave
    return this.completionKeywords.some(keyword =>
      normalized.endsWith(keyword) || normalized.endsWith(`${keyword}.`) || normalized.endsWith(`${keyword}!`)
    );
  }

  /**
   * Reinicia el timer para un usuario
   */
  private resetTimer(userId: string): void {
    // Cancelar timer existente
    const existingTimer = this.timers.get(userId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Crear nuevo timer
    const timer = setTimeout(() => {
      logger.debug('Buffer timeout reached', { userId });
      this.completeBuffer(userId);
    }, this.timeout);

    this.timers.set(userId, timer);
  }

  /**
   * Completa el buffer y emite el evento con todos los mensajes
   */
  private completeBuffer(userId: string): void {
    const buffer = this.buffers.get(userId);

    if (!buffer || buffer.isComplete) {
      return;
    }

    buffer.isComplete = true;

    // Cancelar timer
    const timer = this.timers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(userId);
    }

    // Combinar todos los mensajes
    const combinedMessage = this.combineMessages(buffer.messages);

    logger.info('Buffer completed', {
      userId,
      totalMessages: buffer.messages.length,
      combinedLength: combinedMessage.length,
      duration: Date.now() - buffer.startTime.getTime()
    });

    // Emitir evento con el mensaje completo
    this.emit('messageComplete', {
      userId,
      messages: buffer.messages,
      combinedMessage,
      metadata: {
        messageCount: buffer.messages.length,
        startTime: buffer.startTime,
        endTime: buffer.lastMessageTime
      }
    });

    // Limpiar buffer
    this.buffers.delete(userId);
  }

  /**
   * Combina múltiples mensajes en uno solo
   */
  private combineMessages(messages: WhatsAppMessage[]): string {
    return messages
      .map(msg => msg.body.trim())
      .filter(body => body.length > 0)
      .join(' ');
  }

  /**
   * Extrae el ID del usuario del número de teléfono
   */
  private extractUserId(phoneNumber: string): string {
    // Remover prefijo "whatsapp:" si existe
    return phoneNumber.replace('whatsapp:', '').replace(/\+/g, '');
  }

  /**
   * Obtiene el buffer actual de un usuario (útil para debugging)
   */
  public getBuffer(userId: string): BufferedMessage | undefined {
    return this.buffers.get(userId);
  }

  /**
   * Fuerza la finalización de un buffer (útil para testing o casos especiales)
   */
  public forceComplete(userId: string): void {
    logger.warn('Forcing buffer completion', { userId });
    this.completeBuffer(userId);
  }

  /**
   * Limpia todos los buffers (útil para shutdown)
   */
  public clearAll(): void {
    logger.info('Clearing all buffers', { count: this.buffers.size });

    // Cancelar todos los timers
    this.timers.forEach(timer => clearTimeout(timer));
    this.timers.clear();

    // Limpiar buffers
    this.buffers.clear();
  }

  /**
   * Obtiene estadísticas del servicio
   */
  public getStats(): {
    activeBuffers: number;
    activeTimers: number;
  } {
    return {
      activeBuffers: this.buffers.size,
      activeTimers: this.timers.size
    };
  }
}

export default new MessageBufferService();
