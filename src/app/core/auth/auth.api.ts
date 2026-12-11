import { Observable } from 'rxjs';
import {
  AuthSession,
  LoginRequest,
  PasswordResetConfirm,
  PasswordResetRequest,
  RegisterRequest,
} from './auth.models';

/**
 * Auth backend contract. The app depends on this abstract class only;
 * the concrete implementation (mock or HTTP) is chosen in core/api/provide-api.ts.
 */
export abstract class AuthApi {
  abstract login(request: LoginRequest): Observable<AuthSession>;
  abstract register(request: RegisterRequest): Observable<AuthSession>;
  abstract logout(): Observable<void>;
  /** Sends a reset link by email. Succeeds even for unknown addresses (no account enumeration). */
  abstract requestPasswordReset(request: PasswordResetRequest): Observable<void>;
  /** Sets a new password using the token from the reset link. */
  abstract resetPassword(request: PasswordResetConfirm): Observable<void>;
}
