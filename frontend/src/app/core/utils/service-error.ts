import { HttpErrorResponse } from '@angular/common/http';

/** Tells a visitor who is offline from a service that is down. */
export function serviceError(error: unknown): 'NETWORK' | 'SERVER' {
  return error instanceof HttpErrorResponse && error.status === 0 ? 'NETWORK' : 'SERVER';
}
