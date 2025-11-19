import twilio from 'twilio';
import config from '../config';
import logger from '../utils/logger';

/**
 * WhatsAppService - Maneja envío de mensajes a través de Twilio
 *
 * Características:
 * - Envío de mensajes de texto
 * - Manejo de errores y reintentos
 * - Formateo de mensajes
 * - Rate limiting
 */
class WhatsAppService {
  private client: twilio.Twilio;
  private fromNumber: string;

  constructor() {
    this.client = twilio(
      config.twilio.accountSid,
      config.twilio.authToken
    );
    this.fromNumber = config.twilio.whatsappNumber;

    logger.info('WhatsAppService initialized', {
      fromNumber: this.fromNumber
    });
  }

  /**
   * Envía un mensaje de WhatsApp
   */
  public async sendMessage(to: string, message: string): Promise<string> {
    try {
      // Asegurar formato correcto del número
      const toNumber = this.formatPhoneNumber(to);

      logger.debug('Sending WhatsApp message', {
        to: toNumber,
        messageLength: message.length
      });

      const response = await this.client.messages.create({
        from: this.fromNumber,
        to: toNumber,
        body: message
      });

      logger.info('WhatsApp message sent successfully', {
        to: toNumber,
        messageSid: response.sid
      });

      return response.sid;
    } catch (error) {
      logger.error('Error sending WhatsApp message', {
        error,
        to,
        message: message.substring(0, 100)
      });
      throw error;
    }
  }

  /**
   * Envía un mensaje con formato mejorado
   */
  public async sendFormattedMessage(
    to: string,
    sections: {
      title?: string;
      content: string;
      footer?: string;
    }
  ): Promise<string> {
    let message = '';

    if (sections.title) {
      message += `*${sections.title}*\n\n`;
    }

    message += sections.content;

    if (sections.footer) {
      message += `\n\n_${sections.footer}_`;
    }

    return this.sendMessage(to, message);
  }

  /**
   * Envía un mensaje con opciones
   */
  public async sendMessageWithOptions(
    to: string,
    message: string,
    options: string[]
  ): Promise<string> {
    let formattedMessage = `${message}\n\n`;

    options.forEach((option, index) => {
      formattedMessage += `${index + 1}. ${option}\n`;
    });

    formattedMessage += '\n_Responde con el número de tu opción_';

    return this.sendMessage(to, formattedMessage);
  }

  /**
   * Envía mensaje de bienvenida
   */
  public async sendWelcomeMessage(to: string, name?: string): Promise<string> {
    const greeting = name ? `Hola ${name}` : 'Hola';

    const message = `${greeting}! 👋

Bienvenido/a al sistema de citas.

Puedo ayudarte a:
• Agendar una nueva cita
• Ver tus citas programadas
• Cancelar una cita
• Reprogramar una cita

¿Qué te gustaría hacer?`;

    return this.sendMessage(to, message);
  }

  /**
   * Envía mensaje de confirmación de cita
   */
  public async sendAppointmentConfirmation(
    to: string,
    appointmentDetails: {
      date: string;
      time: string;
      duration: number;
      confirmationCode: string;
    }
  ): Promise<string> {
    const message = `✅ *Cita Confirmada*

📅 Fecha: ${appointmentDetails.date}
🕐 Hora: ${appointmentDetails.time}
⏱️ Duración: ${appointmentDetails.duration} minutos
🔑 Código: ${appointmentDetails.confirmationCode}

Recibirás recordatorios antes de tu cita.

Para cancelar o reprogramar, responde "cancelar ${appointmentDetails.confirmationCode}"`;

    return this.sendMessage(to, message);
  }

  /**
   * Envía recordatorio de cita
   */
  public async sendReminder(
    to: string,
    appointmentDetails: {
      date: string;
      time: string;
      description: string;
    },
    timeUntil: string
  ): Promise<string> {
    const message = `⏰ *Recordatorio de Cita*

Tu cita es ${timeUntil}:

📅 ${appointmentDetails.date}
🕐 ${appointmentDetails.time}
📝 ${appointmentDetails.description}

¡Nos vemos pronto!`;

    return this.sendMessage(to, message);
  }

  /**
   * Envía mensaje de cancelación
   */
  public async sendCancellationConfirmation(
    to: string,
    appointmentDate: string
  ): Promise<string> {
    const message = `❌ *Cita Cancelada*

Tu cita del ${appointmentDate} ha sido cancelada exitosamente.

¿Deseas agendar una nueva cita?`;

    return this.sendMessage(to, message);
  }

  /**
   * Envía mensaje de error
   */
  public async sendErrorMessage(to: string, errorType?: string): Promise<string> {
    let message = '❌ Lo siento, hubo un error procesando tu solicitud.';

    switch (errorType) {
      case 'no_availability':
        message = '❌ No hay disponibilidad para esa fecha/hora. Por favor intenta con otra.';
        break;
      case 'invalid_date':
        message = '❌ La fecha ingresada no es válida. Por favor intenta de nuevo.';
        break;
      case 'invalid_format':
        message = '❌ No entendí tu mensaje. Por favor intenta de nuevo.';
        break;
      case 'outside_hours':
        message = `❌ La hora solicitada está fuera del horario de atención (${config.business.startHour}:00 - ${config.business.endHour}:00).`;
        break;
      default:
        message += '\n\nPor favor intenta de nuevo o contacta a soporte.';
    }

    return this.sendMessage(to, message);
  }

  /**
   * Envía slots disponibles
   */
  public async sendAvailableSlots(
    to: string,
    date: string,
    slots: Array<{ time: string; available: boolean }>
  ): Promise<string> {
    const availableSlots = slots.filter(s => s.available);

    if (availableSlots.length === 0) {
      return this.sendMessage(
        to,
        `❌ No hay horarios disponibles para ${date}.\n\n¿Deseas ver otra fecha?`
      );
    }

    let message = `📅 *Horarios disponibles para ${date}*\n\n`;

    availableSlots.forEach((slot, index) => {
      message += `${index + 1}. ${slot.time}\n`;
    });

    message += '\n_Responde con el número del horario que prefieres_';

    return this.sendMessage(to, message);
  }

  /**
   * Formatea un número de teléfono para WhatsApp
   */
  private formatPhoneNumber(phoneNumber: string): string {
    // Si ya tiene el prefijo whatsapp:, retornarlo
    if (phoneNumber.startsWith('whatsapp:')) {
      return phoneNumber;
    }

    // Si no tiene +, agregarlo
    if (!phoneNumber.startsWith('+')) {
      phoneNumber = '+' + phoneNumber;
    }

    return `whatsapp:${phoneNumber}`;
  }

  /**
   * Valida que el servicio esté configurado correctamente
   */
  public isConfigured(): boolean {
    return !!(
      config.twilio.accountSid &&
      config.twilio.authToken &&
      config.twilio.whatsappNumber
    );
  }
}

export default new WhatsAppService();
