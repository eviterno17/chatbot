import { Request, Response } from 'express';
import { WhatsAppMessage } from '../types';
import MessageBufferService from '../services/MessageBufferService';
import ConversationManager from '../services/ConversationManager';
import logger from '../utils/logger';

/**
 * WebhookController - Maneja los webhooks de Twilio WhatsApp
 */
class WebhookController {
  /**
   * Maneja mensajes entrantes de WhatsApp
   */
  public async handleIncomingMessage(req: Request, res: Response): Promise<void> {
    try {
      logger.debug('Incoming webhook request', {
        body: req.body
      });

      // Extraer datos del webhook de Twilio
      const {
        From: from,
        To: to,
        Body: body,
        MessageSid: messageId,
        ProfileName: profileName
      } = req.body;

      if (!from || !body) {
        logger.warn('Invalid webhook payload', { body: req.body });
        res.status(400).json({ error: 'Invalid payload' });
        return;
      }

      // Crear objeto de mensaje
      const message: WhatsAppMessage = {
        from,
        to,
        body,
        timestamp: new Date(),
        messageId,
        profileName
      };

      // Agregar mensaje al buffer
      MessageBufferService.addMessage(message);

      // Responder a Twilio inmediatamente
      res.status(200).send('OK');

      logger.info('Webhook processed', {
        from,
        messageLength: body.length
      });

    } catch (error) {
      logger.error('Error handling webhook', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Maneja el evento de status (opcional)
   */
  public async handleStatus(req: Request, res: Response): Promise<void> {
    try {
      logger.debug('Status webhook', { body: req.body });

      const { MessageSid, MessageStatus } = req.body;

      logger.info('Message status update', {
        messageSid: MessageSid,
        status: MessageStatus
      });

      res.status(200).send('OK');

    } catch (error) {
      logger.error('Error handling status webhook', { error });
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Health check endpoint
   */
  public async healthCheck(req: Request, res: Response): Promise<void> {
    try {
      const stats = MessageBufferService.getStats();

      res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        messageBuffer: stats
      });

    } catch (error) {
      logger.error('Health check failed', { error });
      res.status(500).json({
        status: 'unhealthy',
        error: 'Internal server error'
      });
    }
  }
}

// Configurar el listener para mensajes completos
MessageBufferService.on('messageComplete', async ({ userId, combinedMessage, metadata }) => {
  try {
    logger.info('Processing complete message', {
      userId,
      messageCount: metadata.messageCount,
      messageLength: combinedMessage.length
    });

    // Extraer número de teléfono del userId
    const phoneNumber = `whatsapp:+${userId}`;

    // Procesar mensaje a través del ConversationManager
    await ConversationManager.processMessage(
      userId,
      phoneNumber,
      combinedMessage
    );

  } catch (error) {
    logger.error('Error processing complete message', {
      userId,
      error
    });
  }
});

export default new WebhookController();
