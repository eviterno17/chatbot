import dotenv from 'dotenv';
import { Config } from '../types';

dotenv.config();

const config: Config = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || 'localhost',
    env: process.env.NODE_ENV || 'development',
  },
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    whatsappNumber: process.env.TWILIO_WHATSAPP_NUMBER || '',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || '0', 10),
  },
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/whatsapp_chatbot',
  },
  messageBuffer: {
    timeout: parseInt(process.env.MESSAGE_BUFFER_TIMEOUT || '3000', 10),
    maxMessages: parseInt(process.env.MESSAGE_BUFFER_MAX_MESSAGES || '10', 10),
  },
  business: {
    startHour: parseInt(process.env.BUSINESS_START_HOUR || '9', 10),
    endHour: parseInt(process.env.BUSINESS_END_HOUR || '18', 10),
    workingDays: (process.env.BUSINESS_DAYS || '1,2,3,4,5')
      .split(',')
      .map(d => parseInt(d, 10)),
    timezone: process.env.TIMEZONE || 'America/Mexico_City',
  },
  appointments: {
    defaultDuration: parseInt(process.env.DEFAULT_APPOINTMENT_DURATION || '30', 10),
    minAdvanceHours: parseInt(process.env.MIN_ADVANCE_BOOKING_HOURS || '2', 10),
    maxAdvanceDays: parseInt(process.env.MAX_ADVANCE_BOOKING_DAYS || '30', 10),
  },
  reminders: {
    twentyFourHourEnabled: process.env.REMINDER_24H_ENABLED === 'true',
    oneHourEnabled: process.env.REMINDER_1H_ENABLED === 'true',
  },
};

export default config;
