import { Observable } from 'rxjs';
import { OnboardingData } from './onboarding.models';

/** Contract for the post-signup setup wizard. Bound in onboarding.routes.ts. */
export abstract class OnboardingApi {
  /** Saves the workspace setup and sends the invitations. */
  abstract complete(data: OnboardingData): Observable<void>;
}
