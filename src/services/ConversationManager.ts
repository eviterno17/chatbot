import moment from 'moment-timezone';
import { ConversationState, BotResponse, AppointmentData } from '../types';
import SessionManager from './SessionManager';
import GoogleCalendarService from './GoogleCalendarService';
import WhatsAppService from './WhatsAppService';
import intentParser from '../utils/intentParser';
import logger from '../utils/logger';
import config from '../config';
import Appointment from '../models/Appointment';
import User from '../models/User';

/**
 * ConversationManager - Orquesta el flujo de conversación del chatbot
 *
 * Maneja los diferentes estados de la conversación y coordina
 * entre los servicios de calendario, WhatsApp y sesiones
 */
class ConversationManager {
  /**
   * Procesa un mensaje completo del usuario
   */
  public async processMessage(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<void> {
    try {
      logger.info('Processing message', {
        userId,
        messageLength: message.length
      });

      // Obtener o crear sesión
      const session = await SessionManager.getOrCreateSession(userId, phoneNumber);

      // Obtener o crear usuario
      await this.getOrCreateUser(phoneNumber);

      // Detectar intención
      const intent = intentParser.detectIntent(message);

      logger.debug('Processing intent', {
        userId,
        state: session.state,
        intent: intent.name,
        confidence: intent.confidence
      });

      // Procesar según el estado actual
      let response: BotResponse;

      switch (session.state) {
        case ConversationState.IDLE:
        case ConversationState.WAITING_ACTION:
          response = await this.handleIdleState(userId, phoneNumber, message, intent);
          break;

        case ConversationState.COLLECTING_DATE:
          response = await this.handleCollectingDate(userId, phoneNumber, message);
          break;

        case ConversationState.COLLECTING_TIME:
          response = await this.handleCollectingTime(userId, phoneNumber, message);
          break;

        case ConversationState.COLLECTING_DURATION:
          response = await this.handleCollectingDuration(userId, phoneNumber, message);
          break;

        case ConversationState.COLLECTING_DESCRIPTION:
          response = await this.handleCollectingDescription(userId, phoneNumber, message);
          break;

        case ConversationState.CONFIRMING:
          response = await this.handleConfirming(userId, phoneNumber, message);
          break;

        case ConversationState.CANCELING:
          response = await this.handleCanceling(userId, phoneNumber, message);
          break;

        default:
          response = {
            message: 'Lo siento, ocurrió un error. Iniciando nueva conversación.',
            nextState: ConversationState.IDLE
          };
      }

      // Enviar respuesta
      await WhatsAppService.sendMessage(phoneNumber, response.message);

      // Actualizar estado si es necesario
      if (response.nextState) {
        await SessionManager.updateState(userId, response.nextState);
      }

      logger.info('Message processed successfully', {
        userId,
        nextState: response.nextState
      });

    } catch (error) {
      logger.error('Error processing message', { userId, phoneNumber, error });

      // Enviar mensaje de error al usuario
      await WhatsAppService.sendErrorMessage(phoneNumber);

      // Resetear sesión
      await SessionManager.resetSession(userId);
    }
  }

  /**
   * Maneja el estado IDLE/WAITING_ACTION
   */
  private async handleIdleState(
    userId: string,
    phoneNumber: string,
    message: string,
    intent: any
  ): Promise<BotResponse> {
    switch (intent.name) {
      case 'greeting':
        const user = await User.findOne({ phoneNumber });
        await WhatsAppService.sendWelcomeMessage(phoneNumber, user?.name);
        return {
          message: '',
          nextState: ConversationState.WAITING_ACTION
        };

      case 'schedule':
        await SessionManager.updateContext(userId, {
          currentAppointment: {
            userId,
            phoneNumber,
            status: 'pending'
          } as AppointmentData
        });

        return {
          message: '📅 Perfecto, vamos a agendar tu cita.\n\n¿Para qué día te gustaría agendar? (ej: mañana, viernes, 25 de diciembre)',
          nextState: ConversationState.COLLECTING_DATE
        };

      case 'list':
        return await this.handleListAppointments(userId, phoneNumber);

      case 'cancel':
        if (intent.entities?.confirmationCode) {
          return await this.handleCancelWithCode(
            userId,
            phoneNumber,
            intent.entities.confirmationCode
          );
        }

        return {
          message: 'Para cancelar una cita, por favor envía el código de confirmación.\n\nEjemplo: "cancelar ABC123"',
          nextState: ConversationState.CANCELING
        };

      case 'availability':
        return {
          message: '📅 ¿Para qué día quieres consultar disponibilidad?',
          nextState: ConversationState.COLLECTING_DATE
        };

      case 'help':
        return {
          message: `🤖 *Comandos disponibles:*

• "agendar" - Programar nueva cita
• "mis citas" - Ver citas programadas
• "cancelar [código]" - Cancelar cita
• "disponibilidad" - Ver horarios disponibles

¿En qué puedo ayudarte?`,
          nextState: ConversationState.WAITING_ACTION
        };

      default:
        return {
          message: 'No entendí tu solicitud. Escribe "ayuda" para ver los comandos disponibles.',
          nextState: ConversationState.WAITING_ACTION
        };
    }
  }

  /**
   * Maneja la recolección de fecha
   */
  private async handleCollectingDate(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const date = intentParser.extractDate(message);

    if (!date) {
      return {
        message: '❌ No pude entender la fecha. Por favor intenta de nuevo.\n\nEjemplos:\n• "mañana"\n• "viernes"\n• "15 de marzo"\n• "2024-03-15"',
        nextState: ConversationState.COLLECTING_DATE
      };
    }

    // Validar que la fecha esté en el futuro
    if (moment(date).isBefore(moment(), 'day')) {
      return {
        message: '❌ La fecha debe ser futura. Por favor selecciona otra fecha.',
        nextState: ConversationState.COLLECTING_DATE
      };
    }

    // Validar que sea día laborable
    const dayOfWeek = moment(date).day();
    if (!config.business.workingDays.includes(dayOfWeek)) {
      const workingDaysNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
      const allowedDays = config.business.workingDays.map(d => workingDaysNames[d]).join(', ');

      return {
        message: `❌ Solo atendemos: ${allowedDays}.\n\nPor favor selecciona otra fecha.`,
        nextState: ConversationState.COLLECTING_DATE
      };
    }

    // Guardar fecha en el contexto
    await SessionManager.setVariable(userId, 'selectedDate', date.toISOString());

    // Mostrar horarios disponibles
    const slots = await GoogleCalendarService.getAvailableSlots(date);
    const availableSlots = slots.filter(s => s.available);

    if (availableSlots.length === 0) {
      return {
        message: '❌ No hay horarios disponibles para ese día.\n\n¿Quieres probar con otra fecha?',
        nextState: ConversationState.COLLECTING_DATE
      };
    }

    // Formatear slots para mostrar
    const formattedDate = moment(date).format('DD/MM/YYYY');
    let slotsMessage = `📅 *Horarios disponibles para ${formattedDate}:*\n\n`;

    availableSlots.slice(0, 10).forEach((slot, index) => {
      const time = moment(slot.start).format('HH:mm');
      slotsMessage += `${index + 1}. ${time}\n`;
    });

    slotsMessage += '\n_Responde con el número del horario que prefieres o escribe la hora (ej: 14:30)_';

    await SessionManager.setVariable(userId, 'availableSlots', availableSlots);

    return {
      message: slotsMessage,
      nextState: ConversationState.COLLECTING_TIME
    };
  }

  /**
   * Maneja la recolección de hora
   */
  private async handleCollectingTime(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const selectedDate = await SessionManager.getVariable(userId, 'selectedDate');
    const availableSlots = await SessionManager.getVariable(userId, 'availableSlots');

    // Verificar si es un número (selección de opción)
    const optionNumber = intentParser.isOptionNumber(message);

    let selectedSlot;

    if (optionNumber && availableSlots) {
      const index = optionNumber - 1;
      if (index >= 0 && index < availableSlots.length) {
        selectedSlot = availableSlots[index];
      }
    } else {
      // Intentar extraer hora del mensaje
      const time = intentParser.extractTime(message);

      if (time && selectedDate) {
        const dateTime = moment(selectedDate)
          .hour(time.hour)
          .minute(time.minute)
          .second(0)
          .millisecond(0)
          .toDate();

        // Verificar disponibilidad
        const isAvailable = await GoogleCalendarService.checkAvailability(
          dateTime,
          config.appointments.defaultDuration
        );

        if (isAvailable) {
          selectedSlot = {
            start: dateTime,
            end: moment(dateTime).add(config.appointments.defaultDuration, 'minutes').toDate()
          };
        }
      }
    }

    if (!selectedSlot) {
      return {
        message: '❌ Horario no válido o no disponible. Por favor selecciona uno de los horarios mostrados.',
        nextState: ConversationState.COLLECTING_TIME
      };
    }

    // Guardar hora seleccionada
    await SessionManager.setVariable(userId, 'selectedTime', selectedSlot.start);

    return {
      message: '⏱️ ¿Cuánto tiempo necesitas? (en minutos)\n\nEjemplos: "30", "60", "1 hora"',
      nextState: ConversationState.COLLECTING_DURATION
    };
  }

  /**
   * Maneja la recolección de duración
   */
  private async handleCollectingDuration(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const intent = intentParser.detectIntent(message);
    let duration = intent.entities?.duration;

    // Si no se detectó duración, intentar extraer número
    if (!duration) {
      const numberMatch = message.match(/(\d+)/);
      if (numberMatch) {
        duration = parseInt(numberMatch[1], 10);
      }
    }

    if (!duration || duration < 15 || duration > 240) {
      return {
        message: '❌ Duración no válida. Por favor ingresa un valor entre 15 y 240 minutos.',
        nextState: ConversationState.COLLECTING_DURATION
      };
    }

    await SessionManager.setVariable(userId, 'duration', duration);

    return {
      message: '📝 Por último, ¿cuál es el motivo de la cita?',
      nextState: ConversationState.COLLECTING_DESCRIPTION
    };
  }

  /**
   * Maneja la recolección de descripción
   */
  private async handleCollectingDescription(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const selectedTime = await SessionManager.getVariable(userId, 'selectedTime');
    const duration = await SessionManager.getVariable(userId, 'duration');

    await SessionManager.setVariable(userId, 'description', message);

    // Crear resumen para confirmación
    const formattedDate = moment(selectedTime).format('DD/MM/YYYY');
    const formattedTime = moment(selectedTime).format('HH:mm');

    const confirmationMessage = `✅ *Por favor confirma tu cita:*

📅 Fecha: ${formattedDate}
🕐 Hora: ${formattedTime}
⏱️ Duración: ${duration} minutos
📝 Motivo: ${message}

¿Es correcto? Responde "sí" para confirmar o "no" para cancelar.`;

    return {
      message: confirmationMessage,
      nextState: ConversationState.CONFIRMING
    };
  }

  /**
   * Maneja la confirmación de la cita
   */
  private async handleConfirming(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const intent = intentParser.detectIntent(message);

    if (intent.name === 'negative') {
      await SessionManager.resetSession(userId);
      return {
        message: '❌ Cita cancelada. ¿Deseas agendar otra?',
        nextState: ConversationState.IDLE
      };
    }

    if (intent.name !== 'affirmative') {
      return {
        message: '❓ Por favor responde "sí" para confirmar o "no" para cancelar.',
        nextState: ConversationState.CONFIRMING
      };
    }

    // Crear la cita
    try {
      const selectedTime = new Date(await SessionManager.getVariable(userId, 'selectedTime'));
      const duration = await SessionManager.getVariable(userId, 'duration');
      const description = await SessionManager.getVariable(userId, 'description');

      const appointment = new Appointment({
        userId,
        phoneNumber,
        date: selectedTime,
        duration,
        description,
        status: 'confirmed'
      });

      // Generar código de confirmación
      appointment.generateConfirmationCode();

      // Crear evento en Google Calendar
      const googleEventId = await GoogleCalendarService.createEvent({
        id: appointment._id.toString(),
        userId,
        phoneNumber,
        date: selectedTime,
        duration,
        description,
        status: 'confirmed'
      });

      appointment.googleEventId = googleEventId;

      await appointment.save();

      // Enviar confirmación
      await WhatsAppService.sendAppointmentConfirmation(phoneNumber, {
        date: moment(selectedTime).format('DD/MM/YYYY'),
        time: moment(selectedTime).format('HH:mm'),
        duration,
        confirmationCode: appointment.confirmationCode!
      });

      // Resetear sesión
      await SessionManager.resetSession(userId);

      logger.info('Appointment created successfully', {
        appointmentId: appointment._id,
        userId,
        date: selectedTime
      });

      return {
        message: '',
        nextState: ConversationState.IDLE
      };

    } catch (error) {
      logger.error('Error creating appointment', { userId, error });

      return {
        message: '❌ Hubo un error al crear la cita. Por favor intenta de nuevo más tarde.',
        nextState: ConversationState.IDLE
      };
    }
  }

  /**
   * Lista las citas del usuario
   */
  private async handleListAppointments(
    userId: string,
    phoneNumber: string
  ): Promise<BotResponse> {
    const appointments = await Appointment.find({
      phoneNumber,
      status: { $in: ['pending', 'confirmed'] },
      date: { $gte: new Date() }
    })
      .sort({ date: 1 })
      .limit(10);

    if (appointments.length === 0) {
      return {
        message: '📅 No tienes citas programadas.\n\n¿Deseas agendar una?',
        nextState: ConversationState.WAITING_ACTION
      };
    }

    let message = '📅 *Tus próximas citas:*\n\n';

    appointments.forEach((apt, index) => {
      const date = moment(apt.date).format('DD/MM/YYYY');
      const time = moment(apt.date).format('HH:mm');

      message += `${index + 1}. ${date} a las ${time}\n`;
      message += `   📝 ${apt.description}\n`;
      message += `   🔑 Código: ${apt.confirmationCode}\n\n`;
    });

    return {
      message,
      nextState: ConversationState.WAITING_ACTION
    };
  }

  /**
   * Cancela una cita con código
   */
  private async handleCancelWithCode(
    userId: string,
    phoneNumber: string,
    code: string
  ): Promise<BotResponse> {
    const appointment = await Appointment.findByConfirmationCode(code);

    if (!appointment) {
      return {
        message: '❌ No se encontró ninguna cita con ese código.',
        nextState: ConversationState.IDLE
      };
    }

    if (appointment.phoneNumber !== phoneNumber) {
      return {
        message: '❌ Esta cita no te pertenece.',
        nextState: ConversationState.IDLE
      };
    }

    // Cancelar en Google Calendar
    if (appointment.googleEventId) {
      try {
        await GoogleCalendarService.cancelEvent(appointment.googleEventId);
      } catch (error) {
        logger.error('Error cancelling calendar event', { error });
      }
    }

    // Actualizar estado
    appointment.status = 'cancelled';
    await appointment.save();

    const date = moment(appointment.date).format('DD/MM/YYYY HH:mm');

    await WhatsAppService.sendCancellationConfirmation(phoneNumber, date);

    return {
      message: '',
      nextState: ConversationState.IDLE
    };
  }

  /**
   * Maneja el estado CANCELING
   */
  private async handleCanceling(
    userId: string,
    phoneNumber: string,
    message: string
  ): Promise<BotResponse> {
    const intent = intentParser.detectIntent(message);

    if (intent.entities?.confirmationCode) {
      return await this.handleCancelWithCode(
        userId,
        phoneNumber,
        intent.entities.confirmationCode
      );
    }

    return {
      message: '❌ Por favor envía un código de confirmación válido.\n\nEjemplo: ABC123',
      nextState: ConversationState.CANCELING
    };
  }

  /**
   * Obtiene o crea un usuario
   */
  private async getOrCreateUser(phoneNumber: string) {
    let user = await User.findOne({ phoneNumber });

    if (!user) {
      user = new User({ phoneNumber });
      await user.save();
      logger.info('New user created', { phoneNumber });
    }

    return user;
  }
}

export default new ConversationManager();
