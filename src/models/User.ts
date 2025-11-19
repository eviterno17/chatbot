import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  phoneNumber: string;
  name?: string;
  email?: string;
  timezone?: string;
  preferences?: {
    language?: string;
    reminderPreferences?: {
      twentyFourHour?: boolean;
      oneHour?: boolean;
    };
  };
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    name: {
      type: String
    },
    email: {
      type: String,
      sparse: true
    },
    timezone: {
      type: String,
      default: 'America/Mexico_City'
    },
    preferences: {
      language: {
        type: String,
        default: 'es'
      },
      reminderPreferences: {
        twentyFourHour: {
          type: Boolean,
          default: true
        },
        oneHour: {
          type: Boolean,
          default: true
        }
      }
    },
    metadata: {
      type: Schema.Types.Mixed
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model<IUser>('User', UserSchema);
