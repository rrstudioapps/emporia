export interface Profile {
  name: string;
  email: string;
  company: string;
  jobTitle: string;
  timezone: string;
  language: string;
}

export interface NotificationPrefs {
  weeklyReport: boolean;
  lowStockAlerts: boolean;
  refundAlerts: boolean;
  newOrders: boolean;
  productUpdates: boolean;
  /** Units left at or below which low-stock alerts fire. */
  lowStockThreshold: number;
  channel: 'email' | 'slack' | 'both';
}

export interface ActiveSession {
  id: string;
  device: string;
  location: string;
  lastSeen: string;
  current: boolean;
}

export interface SecuritySettings {
  twoFactorEnabled: boolean;
  sessions: ActiveSession[];
}

export interface PasswordChange {
  current: string;
  next: string;
}
