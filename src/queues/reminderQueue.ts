import Queue from 'bull';
import moment from 'moment-timezone';
import config from '../config';
import logger from '../utils/logger';
import WhatsAppService from '../services/WhatsAppService';
import Appointment from '../models/Appointment';
import { ReminderJob } from '../types';

/**
 * ReminderQueue - Sistema de cola para envío de recordatorios
 *
 * Usa Bull para programar y procesar recordatorios de citas
 */
class ReminderQueue {
  private queue: Queue.Queue<ReminderJob>;

  constructor() {
    this.queue = new Queue<ReminderJob>('appointment-reminders', {
      redis: {
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        db: config.redis.db
      }
    });

    this.setupProcessors();
    this.setupEventHandlers();

    logger.info('ReminderQueue initialized');
  }

  /**
   * Configura los procesadores de la cola
   */
  private setupProcessors(): void {
    this.queue.process(async (job) => {
      const { appointmentId, phoneNumber, appointmentDate, type } = job.data;

      logger.info('Processing reminder job', {
        jobId: job.id,
        appointmentId,
        type
      });

      try {
        // Verificar que la cita siga confirmada
        const appointment = await Appointment.findById(appointmentId);

        if (!appointment || appointment.status !== 'confirmed') {
          logger.info('Appointment not found or not confirmed, skipping reminder', {
            appointmentId,
            status: appointment?.status
          });
          return;
        }

        // Verificar que el recordatorio no haya sido enviado
        if (type === '24h' && appointment.remindersSent?.twentyFourHour) {
          logger.info('24h reminder already sent, skipping', { appointmentId });
          return;
        }

        if (type === '1h' && appointment.remindersSent?.oneHour) {
          logger.info('1h reminder already sent, skipping', { appointmentId });
          return;
        }

        // Enviar recordatorio
        const timeUntil = type === '24h' ? 'en 24 horas' : 'en 1 hora';

        await WhatsAppService.sendReminder(
          phoneNumber,
          {
            date: moment(appointmentDate).format('DD/MM/YYYY'),
            time: moment(appointmentDate).format('HH:mm'),
            description: appointment.description
          },
          timeUntil
        );

        // Marcar recordatorio como enviado
        if (type === '24h') {
          appointment.remindersSent = {
            ...appointment.remindersSent,
            twentyFourHour: true
          };
        } else {
          appointment.remindersSent = {
            ...appointment.remindersSent,
            oneHour: true
          };
        }

        await appointment.save();

        logger.info('Reminder sent successfully', {
          appointmentId,
          type
        });

      } catch (error) {
        logger.error('Error processing reminder job', {
          jobId: job.id,
          appointmentId,
          error
        });
        throw error;
      }
    });
  }

  /**
   * Configura los event handlers de la cola
   */
  private setupEventHandlers(): void {
    this.queue.on('completed', (job) => {
      logger.debug('Reminder job completed', { jobId: job.id });
    });

    this.queue.on('failed', (job, err) => {
      logger.error('Reminder job failed', {
        jobId: job.id,
        error: err
      });
    });

    this.queue.on('error', (error) => {
      logger.error('Queue error', { error });
    });
  }

  /**
   * Programa recordatorios para una cita
   */
  public async scheduleReminders(
    appointmentId: string,
    phoneNumber: string,
    appointmentDate: Date
  ): Promise<void> {
    const appointmentMoment = moment(appointmentDate);
    const now = moment();

    // Recordatorio 24 horas antes
    if (config.reminders.twentyFourHourEnabled) {
      const twentyFourHoursBefore = appointmentMoment.clone().subtract(24, 'hours');

      if (twentyFourHoursBefore.isAfter(now)) {
        const delay = twentyFourHoursBefore.diff(now);

        await this.queue.add(
          {
            appointmentId,
            phoneNumber,
            appointmentDate,
            type: '24h'
          },
          {
            delay,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 2000
            },
            removeOnComplete: true
          }
        );

        logger.info('24h reminder scheduled', {
          appointmentId,
          scheduledFor: twentyFourHoursBefore.toISOString(),
          delayMs: delay
        });
      }
    }

    // Recordatorio 1 hora antes
    if (config.reminders.oneHourEnabled) {
      const oneHourBefore = appointmentMoment.clone().subtract(1, 'hour');

      if (oneHourBefore.isAfter(now)) {
        const delay = oneHourBefore.diff(now);

        await this.queue.add(
          {
            appointmentId,
            phoneNumber,
            appointmentDate,
            type: '1h'
          },
          {
            delay,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 2000
            },
            removeOnComplete: true
          }
        );

        logger.info('1h reminder scheduled', {
          appointmentId,
          scheduledFor: oneHourBefore.toISOString(),
          delayMs: delay
        });
      }
    }
  }

  /**
   * Cancela todos los recordatorios de una cita
   */
  public async cancelReminders(appointmentId: string): Promise<void> {
    const jobs = await this.queue.getJobs(['delayed', 'waiting']);

    for (const job of jobs) {
      if (job.data.appointmentId === appointmentId) {
        await job.remove();
        logger.info('Reminder cancelled', {
          jobId: job.id,
          appointmentId,
          type: job.data.type
        });
      }
    }
  }

  /**
   * Obtiene estadísticas de la cola
   */
  public async getStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
  }> {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
      this.queue.getDelayedCount()
    ]);

    return { waiting, active, completed, failed, delayed };
  }

  /**
   * Limpia trabajos completados o fallados
   */
  public async cleanQueue(): Promise<void> {
    await this.queue.clean(24 * 60 * 60 * 1000, 'completed'); // 24 horas
    await this.queue.clean(7 * 24 * 60 * 60 * 1000, 'failed'); // 7 días
    logger.info('Queue cleaned');
  }

  /**
   * Cierra la cola
   */
  public async close(): Promise<void> {
    await this.queue.close();
    logger.info('ReminderQueue closed');
  }
}

export default new ReminderQueue();
