import express, { Express } from 'express';
import config from './config';
import logger from './utils/logger';
import database from './utils/database';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { requestLogger } from './middlewares/requestLogger';
import reminderQueue from './queues/reminderQueue';
import MessageBufferService from './services/MessageBufferService';
import SessionManager from './services/SessionManager';

/**
 * WhatsApp Calendar Chatbot
 *
 * Sistema completo de chatbot para WhatsApp con integración de Google Calendar
 */
class Application {
  private app: Express;

  constructor() {
    this.app = express();
    this.setupMiddlewares();
    this.setupRoutes();
    this.setupErrorHandlers();
  }

  /**
   * Configura middlewares
   */
  private setupMiddlewares(): void {
    // Body parser
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Request logging
    this.app.use(requestLogger);

    // CORS (si es necesario)
    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      next();
    });
  }

  /**
   * Configura rutas
   */
  private setupRoutes(): void {
    this.app.use('/', routes);
  }

  /**
   * Configura error handlers
   */
  private setupErrorHandlers(): void {
    this.app.use(notFoundHandler);
    this.app.use(errorHandler);
  }

  /**
   * Inicia el servidor y servicios
   */
  public async start(): Promise<void> {
    try {
      // Conectar a MongoDB
      logger.info('Connecting to MongoDB...');
      await database.connect();

      // Crear directorio de logs si no existe
      const fs = require('fs');
      const path = require('path');
      const logsDir = path.join(__dirname, '../logs');
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }

      // Iniciar servidor HTTP
      this.app.listen(config.server.port, config.server.host, () => {
        logger.info('Server started successfully', {
          host: config.server.host,
          port: config.server.port,
          env: config.server.env
        });

        logger.info('WhatsApp Calendar Chatbot is ready!', {
          messageBufferTimeout: config.messageBuffer.timeout,
          businessHours: `${config.business.startHour}:00 - ${config.business.endHour}:00`,
          timezone: config.business.timezone
        });

        this.printStartupInfo();
      });

      // Manejar señales de terminación
      this.setupGracefulShutdown();

    } catch (error) {
      logger.error('Failed to start application', { error });
      process.exit(1);
    }
  }

  /**
   * Imprime información de inicio
   */
  private printStartupInfo(): void {
    console.log('\n');
    console.log('╔════════════════════════════════════════════════════╗');
    console.log('║   WhatsApp Calendar Chatbot                       ║');
    console.log('╟────────────────────────────────────────────────────╢');
    console.log(`║   Server: http://${config.server.host}:${config.server.port.toString().padEnd(25)}║`);
    console.log(`║   Environment: ${config.server.env.padEnd(34)}║`);
    console.log('╟────────────────────────────────────────────────────╢');
    console.log('║   Endpoints:                                       ║');
    console.log(`║   • POST /webhook/whatsapp (Incoming messages)     ║`);
    console.log(`║   • GET  /health (Health check)                    ║`);
    console.log('╟────────────────────────────────────────────────────╢');
    console.log('║   Features:                                        ║');
    console.log('║   ✓ Message buffering with timeout                 ║');
    console.log('║   ✓ Google Calendar integration                    ║');
    console.log('║   ✓ Session management (Redis)                     ║');
    console.log('║   ✓ Appointment scheduling                         ║');
    console.log('║   ✓ Automated reminders                            ║');
    console.log('║   ✓ Natural language processing                    ║');
    console.log('╚════════════════════════════════════════════════════╝');
    console.log('\n');
  }

  /**
   * Configura graceful shutdown
   */
  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, starting graceful shutdown...`);

      try {
        // Cerrar servicios
        MessageBufferService.clearAll();
        await SessionManager.disconnect();
        await reminderQueue.close();
        await database.disconnect();

        logger.info('Graceful shutdown completed');
        process.exit(0);

      } catch (error) {
        logger.error('Error during shutdown', { error });
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Promise Rejection', {
        reason,
        promise
      });
    });

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', { error });
      process.exit(1);
    });
  }
}

// Iniciar aplicación
const app = new Application();
app.start();

export default app;
