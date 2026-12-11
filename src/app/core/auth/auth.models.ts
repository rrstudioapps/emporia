
/** Workspace roles, from most to least privileged. What each one may do is in permissions.ts. */
export type UserRole = 'owner' | 'admin' | 'staff' | 'viewer';

export interface AccountUser {
  id: string;
  name: string;
  email: string;
  company: string;
  role: UserRole;
  avatarUrl?: string;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  user: AccountUser;
}

export interface LoginRequest {
  email: string;
  password: string;
  remember: boolean;
}

export interface RegisterRequest {
  name: string;
  company: string;
  email: string;
  password: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirm {
  token: string;
  password: string;
}
