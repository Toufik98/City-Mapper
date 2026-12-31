import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { retryOnce } from './retry-once';

describe('retryOnce', () => {
  let server: HttpTestingController;
  const seen: unknown[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    seen.length = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([retryOnce])), provideHttpClientTesting()] });
    server = TestBed.inject(HttpTestingController);
    TestBed.inject(HttpClient).post('/route', {}).subscribe({ next: (answer) => seen.push(answer), error: (e) => seen.push(e.status) });
  });

  afterEach(() => {
    server.verify();
    vi.useRealTimers();
  });

  const cut = () => server.expectOne('/route').error(new ProgressEvent('error'));

  it('asks once more, after a pause, when no answer came', () => {
    cut();
    server.expectNone('/route');
    vi.advanceTimersByTime(500);
    server.expectOne('/route').flush('found');
    expect(seen).toEqual(['found']);
  });

  it('gives up after the second silence', () => {
    cut();
    vi.advanceTimersByTime(500);
    cut();
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([0]);
  });

  it('takes an error from the server as final', () => {
    server.expectOne('/route').flush('', { status: 503, statusText: 'Unavailable' });
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([503]);
  });
});
