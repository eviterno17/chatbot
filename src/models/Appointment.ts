import mongoose, { Schema, Document } from 'mongoose';
import { AppointmentData } from '../types';

export interface IAppointment extends Omit<AppointmentData, 'id'>, Document {}

const AppointmentSchema = new Schema<IAppointment>(
  {
    userId: {
      type: String,
      required: true,
      index: true
    },
    phoneNumber: {
      type: String,
      required: true,
      index: true
    },
    date: {
      type: Date,
      required: true,
      index: true
    },
    duration: {
      type: Number,
      required: true,
      default: 30
    },
    description: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'completed'],
      default: 'pending',
      index: true
    },
    googleEventId: {
      type: String,
      sparse: true
    },
    confirmationCode: {
      type: String,
      unique: true,
      sparse: true
    },
    remindersSent: {
      twentyFourHour: {
        type: Boolean,
        default: false
      },
      oneHour: {
        type: Boolean,
        default: false
      }
    }
  },
  {
    timestamps: true
  }
);

// Índices compuestos para consultas eficientes
AppointmentSchema.index({ userId: 1, date: 1 });
AppointmentSchema.index({ phoneNumber: 1, status: 1 });
AppointmentSchema.index({ date: 1, status: 1 });

// Método para generar código de confirmación
AppointmentSchema.methods.generateConfirmationCode = function(): string {
  const code = Math.random().toString(36).substring(2, 8).toUpperCase();
  this.confirmationCode = code;
  return code;
};

// Método estático para buscar por código de confirmación
AppointmentSchema.statics.findByConfirmationCode = function(code: string) {
  return this.findOne({ confirmationCode: code.toUpperCase() });
};

export default mongoose.model<IAppointment>('Appointment', AppointmentSchema);
