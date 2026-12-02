import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor session recovery', () => {
  let http: HttpClient;
  let requests: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;
  let receivedError: HttpErrorResponse | undefined;
  const operation = '/api/v1/users/member-id';
  const refresh = '/api/v1/auth/refresh';
  const body = { password: 'incorrect-password' };

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['accessToken', 'refresh', 'forceLogout']);
    auth.accessToken.and.returnValue('old-token');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    auth.refresh.and.callFake(() => http.post<{ accessToken: string }>(refresh, {}));
    receivedError = undefined;
  });

  afterEach(() => requests.verify());

  function startOperation(): void {
    http.delete(operation, { body }).subscribe({ error: (error) => { receivedError = error; } });
    requests.expectOne(operation).flush({ error: 'token expirado' }, { status: 401, statusText: 'Unauthorized' });
  }

  it('preserves the session and the second error when password confirmation fails', () => {
    startOperation();
    requests.expectOne(refresh).flush({ accessToken: 'new-token' });
    const retry = requests.expectOne(operation);
    expect(retry.request.method).toBe('DELETE');
    expect(retry.request.body).toEqual(body);
    expect(retry.request.withCredentials).toBeTrue();
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    retry.flush({ error: 'senha incorreta' }, { status: 401, statusText: 'Unauthorized' });
    expect(receivedError?.error.error).toBe('senha incorreta');
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(auth.forceLogout).not.toHaveBeenCalled();
    requests.expectNone(refresh);
  });

  it('logs out once when the refresh token is rejected', () => {
    startOperation();
    requests.expectOne(refresh).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.forceLogout).toHaveBeenCalledTimes(1);
    requests.expectNone(operation);
  });

  for (const status of [0, 503]) {
    it(`keeps the session on transient refresh failure (${status})`, () => {
      startOperation();
      const request = requests.expectOne(refresh);
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush({}, { status, statusText: 'Service Unavailable' });
      expect(receivedError?.status).toBe(status);
      expect(auth.forceLogout).not.toHaveBeenCalled();
      requests.expectNone(operation);
    });
  }

  it('retries a protected operation successfully with the new token', () => {
    startOperation();
    requests.expectOne(refresh).flush({ accessToken: 'new-token' });
    requests.expectOne(operation).flush({ success: true });
    expect(receivedError).toBeUndefined();
    expect(auth.forceLogout).not.toHaveBeenCalled();
  });
});
