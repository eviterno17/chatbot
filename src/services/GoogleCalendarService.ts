import { google, calendar_v3 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import moment from 'moment-timezone';
import config from '../config';
import logger from '../utils/logger';
import { GoogleCalendarSlot, CalendarAvailability, AppointmentData } from '../types';

/**
 * GoogleCalendarService - Integración con Google Calendar API
 *
 * Características:
 * - Verificación de disponibilidad
 * - Creación de eventos
 * - Actualización y cancelación de eventos
 * - Manejo de horarios de negocio
 * - Soporte para zonas horarias
 */
class GoogleCalendarService {
  private oauth2Client: OAuth2Client;
  private calendar: calendar_v3.Calendar;

  constructor() {
    this.oauth2Client = new google.auth.OAuth2(
      config.google.clientId,
      config.google.clientSecret,
      config.google.redirectUri
    );

    // TODO: Implementar flujo completo de OAuth2
    // Por ahora, asume que las credenciales están configuradas
    this.calendar = google.calendar({ version: 'v3', auth: this.oauth2Client });

    logger.info('GoogleCalendarService initialized');
  }

  /**
   * Establece el token de acceso
   */
  public setCredentials(tokens: any): void {
    this.oauth2Client.setCredentials(tokens);
    logger.info('Google Calendar credentials set');
  }

  /**
   * Verifica disponibilidad para una fecha específica
   */
  public async checkAvailability(date: Date, duration: number = 30): Promise<boolean> {
    try {
      const startOfDay = moment(date).tz(config.business.timezone).startOf('day');
      const endOfDay = moment(date).tz(config.business.timezone).endOf('day');

      const response = await this.calendar.events.list({
        calendarId: config.google.calendarId,
        timeMin: startOfDay.toISOString(),
        timeMax: endOfDay.toISOString(),
        singleEvents: true,
        orderBy: 'startTime'
      });

      const events = response.data.items || [];

      // Verificar si la fecha solicitada se solapa con algún evento
      const requestedStart = moment(date);
      const requestedEnd = moment(date).add(duration, 'minutes');

      for (const event of events) {
        if (!event.start?.dateTime || !event.end?.dateTime) continue;

        const eventStart = moment(event.start.dateTime);
        const eventEnd = moment(event.end.dateTime);

        // Verificar solapamiento
        if (
          requestedStart.isBefore(eventEnd) &&
          requestedEnd.isAfter(eventStart)
        ) {
          logger.debug('Time slot not available - overlap detected', {
            requestedStart: requestedStart.format(),
            requestedEnd: requestedEnd.format(),
            eventStart: eventStart.format(),
            eventEnd: eventEnd.format()
          });
          return false;
        }
      }

      // Verificar horario de negocio
      const isBusinessHours = this.isWithinBusinessHours(date);

      return isBusinessHours;
    } catch (error) {
      logger.error('Error checking availability', { error, date });
      throw error;
    }
  }

  /**
   * Obtiene slots disponibles para un día específico
   */
  public async getAvailableSlots(
    date: Date,
    slotDuration: number = 30
  ): Promise<GoogleCalendarSlot[]> {
    try {
      const dateInTz = moment(date).tz(config.business.timezone);
      const startOfDay = dateInTz.clone().hour(config.business.startHour).minute(0).second(0);
      const endOfDay = dateInTz.clone().hour(config.business.endHour).minute(0).second(0);

      // Obtener eventos del día
      const response = await this.calendar.events.list({
        calendarId: config.google.calendarId,
        timeMin: startOfDay.toISOString(),
        timeMax: endOfDay.toISOString(),
        singleEvents: true,
        orderBy: 'startTime'
      });

      const events = response.data.items || [];
      const slots: GoogleCalendarSlot[] = [];

      // Generar slots cada 'slotDuration' minutos
      let currentSlot = startOfDay.clone();

      while (currentSlot.isBefore(endOfDay)) {
        const slotEnd = currentSlot.clone().add(slotDuration, 'minutes');

        // Verificar si el slot está ocupado
        const isOccupied = events.some(event => {
          if (!event.start?.dateTime || !event.end?.dateTime) return false;

          const eventStart = moment(event.start.dateTime);
          const eventEnd = moment(event.end.dateTime);

          return (
            currentSlot.isBefore(eventEnd) &&
            slotEnd.isAfter(eventStart)
          );
        });

        // Verificar si está en el futuro
        const isInFuture = currentSlot.isAfter(moment());

        slots.push({
          start: currentSlot.toDate(),
          end: slotEnd.toDate(),
          available: !isOccupied && isInFuture
        });

        currentSlot = slotEnd;
      }

      return slots;
    } catch (error) {
      logger.error('Error getting available slots', { error, date });
      throw error;
    }
  }

  /**
   * Crea un evento en el calendario
   */
  public async createEvent(appointment: AppointmentData): Promise<string> {
    try {
      const startTime = moment(appointment.date).tz(config.business.timezone);
      const endTime = startTime.clone().add(appointment.duration, 'minutes');

      const event: calendar_v3.Schema$Event = {
        summary: `Cita - ${appointment.phoneNumber}`,
        description: appointment.description,
        start: {
          dateTime: startTime.toISOString(),
          timeZone: config.business.timezone
        },
        end: {
          dateTime: endTime.toISOString(),
          timeZone: config.business.timezone
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 60 },
            { method: 'popup', minutes: 1440 } // 24 horas
          ]
        }
      };

      const response = await this.calendar.events.insert({
        calendarId: config.google.calendarId,
        requestBody: event
      });

      const eventId = response.data.id!;

      logger.info('Calendar event created', {
        eventId,
        appointmentId: appointment.id,
        date: appointment.date
      });

      return eventId;
    } catch (error) {
      logger.error('Error creating calendar event', { error, appointment });
      throw error;
    }
  }

  /**
   * Actualiza un evento en el calendario
   */
  public async updateEvent(
    eventId: string,
    updates: Partial<AppointmentData>
  ): Promise<void> {
    try {
      const event: calendar_v3.Schema$Event = {};

      if (updates.date || updates.duration) {
        const startTime = moment(updates.date).tz(config.business.timezone);
        const endTime = startTime.clone().add(updates.duration || 30, 'minutes');

        event.start = {
          dateTime: startTime.toISOString(),
          timeZone: config.business.timezone
        };
        event.end = {
          dateTime: endTime.toISOString(),
          timeZone: config.business.timezone
        };
      }

      if (updates.description) {
        event.description = updates.description;
      }

      await this.calendar.events.patch({
        calendarId: config.google.calendarId,
        eventId: eventId,
        requestBody: event
      });

      logger.info('Calendar event updated', { eventId, updates });
    } catch (error) {
      logger.error('Error updating calendar event', { error, eventId });
      throw error;
    }
  }

  /**
   * Cancela un evento en el calendario
   */
  public async cancelEvent(eventId: string): Promise<void> {
    try {
      await this.calendar.events.delete({
        calendarId: config.google.calendarId,
        eventId: eventId
      });

      logger.info('Calendar event cancelled', { eventId });
    } catch (error) {
      logger.error('Error cancelling calendar event', { error, eventId });
      throw error;
    }
  }

  /**
   * Verifica si una fecha está dentro del horario de negocio
   */
  private isWithinBusinessHours(date: Date): boolean {
    const dateInTz = moment(date).tz(config.business.timezone);
    const dayOfWeek = dateInTz.day();
    const hour = dateInTz.hour();

    // Verificar día de la semana
    if (!config.business.workingDays.includes(dayOfWeek)) {
      logger.debug('Date outside working days', {
        date: dateInTz.format(),
        dayOfWeek
      });
      return false;
    }

    // Verificar hora
    if (hour < config.business.startHour || hour >= config.business.endHour) {
      logger.debug('Date outside business hours', {
        date: dateInTz.format(),
        hour
      });
      return false;
    }

    // Verificar que sea en el futuro
    if (dateInTz.isBefore(moment())) {
      logger.debug('Date is in the past', { date: dateInTz.format() });
      return false;
    }

    // Verificar tiempo mínimo de anticipación
    const minAdvanceTime = moment().add(config.appointments.minAdvanceHours, 'hours');
    if (dateInTz.isBefore(minAdvanceTime)) {
      logger.debug('Date too soon', {
        date: dateInTz.format(),
        minAdvanceTime: minAdvanceTime.format()
      });
      return false;
    }

    // Verificar tiempo máximo de anticipación
    const maxAdvanceTime = moment().add(config.appointments.maxAdvanceDays, 'days');
    if (dateInTz.isAfter(maxAdvanceTime)) {
      logger.debug('Date too far in future', {
        date: dateInTz.format(),
        maxAdvanceTime: maxAdvanceTime.format()
      });
      return false;
    }

    return true;
  }

  /**
   * Obtiene la disponibilidad para múltiples días
   */
  public async getAvailabilityForDateRange(
    startDate: Date,
    endDate: Date
  ): Promise<CalendarAvailability[]> {
    const availabilities: CalendarAvailability[] = [];
    const current = moment(startDate).tz(config.business.timezone).startOf('day');
    const end = moment(endDate).tz(config.business.timezone).startOf('day');

    while (current.isSameOrBefore(end)) {
      const slots = await this.getAvailableSlots(current.toDate());
      const hasAvailability = slots.some(slot => slot.available);

      availabilities.push({
        date: current.format('YYYY-MM-DD'),
        slots,
        hasAvailability
      });

      current.add(1, 'day');
    }

    return availabilities;
  }
}

export default new GoogleCalendarService();
