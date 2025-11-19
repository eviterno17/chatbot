import { Router } from 'express';
import webhookController from '../controllers/webhookController';

const router = Router();

/**
 * Webhook de mensajes entrantes de WhatsApp
 */
router.post('/webhook/whatsapp', (req, res) => {
  webhookController.handleIncomingMessage(req, res);
});

/**
 * Webhook de status de mensajes (opcional)
 */
router.post('/webhook/whatsapp/status', (req, res) => {
  webhookController.handleStatus(req, res);
});

/**
 * Health check
 */
router.get('/health', (req, res) => {
  webhookController.healthCheck(req, res);
});

/**
 * Ruta raíz
 */
router.get('/', (req, res) => {
  res.json({
    name: 'WhatsApp Calendar Chatbot',
    version: '1.0.0',
    status: 'running'
  });
});

export default router;
