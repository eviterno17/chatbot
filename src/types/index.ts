export interface WhatsAppMessage {
  from: string;
  to: string;
  body: string;
  timestamp: Date;
  messageId: string;
  profileName?: string;
}

export interface BufferedMessage {
  messages: WhatsAppMessage[];
  userId: string;
  startTime: Date;
  lastMessageTime: Date;
  isComplete: boolean;
}

export enum ConversationState {
  IDLE = 'IDLE',
  WAITING_ACTION = 'WAITING_ACTION',
  COLLECTING_DATE = 'COLLECTING_DATE',
  COLLECTING_TIME = 'COLLECTING_TIME',
  COLLECTING_DURATION = 'COLLECTING_DURATION',
  COLLECTING_DESCRIPTION = 'COLLECTING_DESCRIPTION',
  CONFIRMING = 'CONFIRMING',
  CANCELING = 'CANCELING',
  RESCHEDULING = 'RESCHEDULING'
}

export interface UserSession {
  userId: string;
  phoneNumber: string;
  state: ConversationState;
  context: {
    currentAppointment?: AppointmentData;
    lastIntent?: string;
    variables?: Record<string, any>;
  };
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export interface AppointmentData {
  id?: string;
  userId: string;
  phoneNumber: string;
  date: Date;
  duration: number; // minutes
  description: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  googleEventId?: string;
  confirmationCode?: string;
  remindersSent?: {
    twentyFourHour?: boolean;
    oneHour?: boolean;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

export interface GoogleCalendarSlot {
  start: Date;
  end: Date;
  available: boolean;
}

export interface Intent {
  name: string;
  confidence: number;
  entities?: Record<string, any>;
}

export interface BotResponse {
  message: string;
  nextState?: ConversationState;
  options?: string[];
  metadata?: Record<string, any>;
}

export interface CalendarAvailability {
  date: string;
  slots: GoogleCalendarSlot[];
  hasAvailability: boolean;
}

export interface ReminderJob {
  appointmentId: string;
  phoneNumber: string;
  appointmentDate: Date;
  type: '24h' | '1h';
}

export interface Config {
  server: {
    port: number;
    host: string;
    env: string;
  };
  twilio: {
    accountSid: string;
    authToken: string;
    whatsappNumber: string;
  };
  google: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    calendarId: string;
  };
  redis: {
    host: string;
    port: number;
    password?: string;
    db: number;
  };
  mongodb: {
    uri: string;
  };
  messageBuffer: {
    timeout: number;
    maxMessages: number;
  };
  business: {
    startHour: number;
    endHour: number;
    workingDays: number[];
    timezone: string;
  };
  appointments: {
    defaultDuration: number;
    minAdvanceHours: number;
    maxAdvanceDays: number;
  };
  reminders: {
    twentyFourHourEnabled: boolean;
    oneHourEnabled: boolean;
  };
}
