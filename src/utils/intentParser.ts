import chrono from 'chrono-node';
import { Intent } from '../types';
import logger from './logger';

/**
 * IntentParser - Extrae intenciones y entidades de mensajes de usuario
 *
 * Usa expresiones regulares y chrono-node para parseo de lenguaje natural
 */
class IntentParser {
  // Palabras clave para diferentes intenciones
  private readonly intentPatterns = {
    schedule: [
      /agendar/i,
      /reservar/i,
      /cita/i,
      /turno/i,
      /programar/i,
      /hacer una cita/i,
      /nueva cita/i,
      /quiero una cita/i
    ],
    cancel: [
      /cancelar/i,
      /eliminar/i,
      /borrar/i,
      /anular/i,
      /quitar/i
    ],
    reschedule: [
      /reprogramar/i,
      /cambiar/i,
      /mover/i,
      /modificar/i,
      /reagendar/i
    ],
    list: [
      /ver citas/i,
      /mis citas/i,
      /mostrar citas/i,
      /listar/i,
      /consultar/i
    ],
    availability: [
      /disponibilidad/i,
      /horarios disponibles/i,
      /horarios libres/i,
      /cuándo/i,
      /cuando puedo/i,
      /hay hora/i
    ],
    help: [
      /ayuda/i,
      /help/i,
      /qué puedes hacer/i,
      /que puedes hacer/i,
      /opciones/i,
      /menu/i,
      /menú/i
    ],
    greeting: [
      /hola/i,
      /buenos días/i,
      /buenas tardes/i,
      /buenas noches/i,
      /saludos/i
    ],
    affirmative: [
      /^si$/i,
      /^sí$/i,
      /^ok$/i,
      /^okay$/i,
      /^confirmar$/i,
      /^confirmo$/i,
      /^correcto$/i,
      /^exacto$/i,
      /claro/i
    ],
    negative: [
      /^no$/i,
      /cancelar/i,
      /mejor no/i,
      /no quiero/i,
      /negativo/i
    ]
  };

  /**
   * Detecta la intención del mensaje
   */
  public detectIntent(message: string): Intent {
    const normalizedMessage = message.trim();

    // Verificar cada patrón de intención
    for (const [intentName, patterns] of Object.entries(this.intentPatterns)) {
      for (const pattern of patterns) {
        if (pattern.test(normalizedMessage)) {
          logger.debug('Intent detected', {
            intent: intentName,
            message: normalizedMessage.substring(0, 50)
          });

          return {
            name: intentName,
            confidence: 0.9,
            entities: this.extractEntities(normalizedMessage, intentName)
          };
        }
      }
    }

    // Si no se detecta ninguna intención específica
    logger.debug('No specific intent detected', {
      message: normalizedMessage.substring(0, 50)
    });

    return {
      name: 'unknown',
      confidence: 0.1,
      entities: this.extractEntities(normalizedMessage)
    };
  }

  /**
   * Extrae entidades del mensaje (fechas, horas, números, etc.)
   */
  private extractEntities(message: string, intent?: string): Record<string, any> {
    const entities: Record<string, any> = {};

    // Extraer fechas usando chrono-node
    const dates = chrono.parse(message, new Date(), { forwardDate: true });

    if (dates.length > 0) {
      const parsedDate = dates[0];
      entities.date = parsedDate.start.date();

      // Si hay hora específica
      if (parsedDate.start.get('hour') !== undefined) {
        entities.time = {
          hour: parsedDate.start.get('hour'),
          minute: parsedDate.start.get('minute') || 0
        };
      }

      logger.debug('Date entity extracted', {
        originalText: parsedDate.text,
        parsedDate: entities.date
      });
    }

    // Extraer duración (ej: "30 minutos", "1 hora")
    const durationMatch = message.match(/(\d+)\s*(minutos?|horas?)/i);
    if (durationMatch) {
      const value = parseInt(durationMatch[1], 10);
      const unit = durationMatch[2].toLowerCase();

      entities.duration = unit.startsWith('hora')
        ? value * 60
        : value;

      logger.debug('Duration entity extracted', { duration: entities.duration });
    }

    // Extraer código de confirmación (formato: ABC123)
    const codeMatch = message.match(/\b([A-Z0-9]{6})\b/i);
    if (codeMatch && intent === 'cancel') {
      entities.confirmationCode = codeMatch[1].toUpperCase();
      logger.debug('Confirmation code extracted', { code: entities.confirmationCode });
    }

    // Extraer números (para selección de opciones)
    const numberMatch = message.match(/\b(\d+)\b/);
    if (numberMatch) {
      entities.number = parseInt(numberMatch[1], 10);
    }

    return entities;
  }

  /**
   * Extrae una fecha del mensaje
   */
  public extractDate(message: string): Date | null {
    const dates = chrono.parse(message, new Date(), { forwardDate: true });

    if (dates.length > 0) {
      return dates[0].start.date();
    }

    return null;
  }

  /**
   * Extrae una hora del mensaje
   */
  public extractTime(message: string): { hour: number; minute: number } | null {
    // Patrones para diferentes formatos de hora
    const patterns = [
      /(\d{1,2}):(\d{2})/,  // 14:30
      /(\d{1,2})\s*(am|pm)/i,  // 2 pm
      /(\d{1,2})\s*y\s*(\d{2})/i,  // 2 y 30
      /a las (\d{1,2})/i  // a las 14
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);

      if (match) {
        let hour = parseInt(match[1], 10);
        let minute = 0;

        if (match[2] && !isNaN(parseInt(match[2], 10))) {
          minute = parseInt(match[2], 10);
        }

        // Manejo de AM/PM
        if (match[2]?.toLowerCase() === 'pm' && hour < 12) {
          hour += 12;
        } else if (match[2]?.toLowerCase() === 'am' && hour === 12) {
          hour = 0;
        }

        return { hour, minute };
      }
    }

    // Intentar con chrono-node
    const dates = chrono.parse(message);
    if (dates.length > 0 && dates[0].start.get('hour') !== undefined) {
      return {
        hour: dates[0].start.get('hour')!,
        minute: dates[0].start.get('minute') || 0
      };
    }

    return null;
  }

  /**
   * Valida si un mensaje es un número de opción
   */
  public isOptionNumber(message: string): number | null {
    const trimmed = message.trim();

    if (/^\d+$/.test(trimmed)) {
      return parseInt(trimmed, 10);
    }

    return null;
  }

  /**
   * Normaliza un mensaje (limpia y formatea)
   */
  public normalizeMessage(message: string): string {
    return message
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''); // Remover acentos
  }
}

export default new IntentParser();
