import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';

const PAUSE_MS = 1000;

/**
 * Asks once more when no answer came at all, as when a phone goes from Wi-Fi to its mobile network.
 * An error the server answered is final. Every request of the application only reads or computes: repeating
 * it is safe. Whoever stops listening, for a newer search, also cancels the second request.
 */
export const retryOnce: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    retry({
      count: 1,
      delay: (error) => (error instanceof HttpErrorResponse && error.status === 0 ? timer(PAUSE_MS) : throwError(() => error)),
    }),
  );
