import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginComponent } from '../pages/login/login.component';
import { RegisterComponent } from '../pages/register/register.component';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { DataApi } from './data-api';
import { envelopeInterceptor } from './envelope.interceptor';
import { HttpApiService } from './http-api.service';

describe('Authentication form HTTP contract', () => {
  let requests: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent, RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([envelopeInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        { provide: DataApi, useClass: HttpApiService },
      ],
    }).compileComponents();
    requests = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  });

  afterEach(() => {
    // Logout also clears the proactive refresh timer after successful login.
    if (auth.isAuthenticated()) {
      auth.logout();
      requests.expectOne('/api/v1/auth/logout').flush({ success: true, data: null });
    }
    requests.verify();
  });

  function fill<T>(fixture: ComponentFixture<T>, selector: string, value: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function loginForm(): ComponentFixture<LoginComponent> {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    fill(fixture, '#login-email', '  owner@example.test  ');
    fill(fixture, '#login-password', 'demo-password');
    return fixture;
  }

  function registrationForm(): ComponentFixture<RegisterComponent> {
    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    fill(fixture, '#reg-company', '  Empresa fictícia  ');
    fill(fixture, '#reg-name', '  Recrutador fictício  ');
    fill(fixture, '#reg-email', '  owner@example.test  ');
    fill(fixture, '#reg-password', 'demo-password');
    fill(fixture, '#reg-password-confirm', 'demo-password');
    return fixture;
  }

  function submit(fixture: ComponentFixture<unknown>): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('submits login only to authentication and opens the dashboard', () => {
    const fixture = loginForm();
    submit(fixture);
    submit(fixture);
    const request = requests.expectOne('/api/v1/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'owner@example.test', password: 'demo-password' });
    expect(request.request.withCredentials).toBeTrue();
    requests.expectNone('/api/v1/companies');
    request.flush({ success: true, data: { accessToken: 'test-access-token' } });
    expect(auth.isAuthenticated()).toBeTrue();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/dashboard');
  });

  it('creates a company only through registration then opens login without creating a session', () => {
    const fixture = registrationForm();
    submit(fixture);
    const request = requests.expectOne('/api/v1/companies');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      companyName: 'Empresa fictícia', ownerName: 'Recrutador fictício',
      ownerEmail: 'owner@example.test', ownerPassword: 'demo-password',
    });
    requests.expectNone('/api/v1/auth/login');
    request.flush({ success: true, data: { id: 'test-company', name: 'Empresa fictícia' } });
    expect(auth.isAuthenticated()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], {
      queryParams: { registrado: '1', email: 'owner@example.test' },
    });
  });

  it('preserves the current API duplicate-email response with status 400', () => {
    const fixture = registrationForm();
    submit(fixture);
    const message = 'já existe uma conta com este e-mail';
    requests.expectOne('/api/v1/companies').flush({ success: false, error: message }, { status: 400, statusText: 'Bad Request' });
    expect(fixture.componentInstance.errorMessage()).toBe(message);
    expect(fixture.componentInstance.submitting()).toBeFalse();
    expect(auth.isAuthenticated()).toBeFalse();
    expect(router.navigate).not.toHaveBeenCalled();
    requests.expectNone('/api/v1/auth/login');
    requests.expectNone('/api/v1/auth/refresh');
  });

  it('handles a duplicate-email conflict response with status 409', () => {
    const fixture = registrationForm();
    submit(fixture);
    requests.expectOne('/api/v1/companies').flush({ error: 'e-mail já cadastrado' }, { status: 409, statusText: 'Conflict' });
    expect(fixture.componentInstance.errorMessage()).toContain('e-mail já está cadastrado');
    expect(fixture.componentInstance.submitting()).toBeFalse();
  });

  it('shows validation errors without claiming the email already exists', () => {
    const fixture = registrationForm();
    submit(fixture);
    requests.expectOne('/api/v1/companies').flush({ error: 'Dados inválidos.' }, { status: 400, statusText: 'Bad Request' });
    expect(fixture.componentInstance.errorMessage()).toBe('Dados inválidos.');
  });

  for (const status of [0, 404, 503]) {
    it(`does not misdiagnose registration infrastructure failure (${status}) as an existing email`, () => {
      const fixture = registrationForm();
      submit(fixture);
      const request = requests.expectOne('/api/v1/companies');
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush({ error: 'unavailable' }, { status, statusText: 'Unavailable' });
      expect(fixture.componentInstance.errorMessage()).not.toContain('cadastrado');
      expect(fixture.componentInstance.errorMessage()).toContain('Tente novamente');
      expect(fixture.componentInstance.submitting()).toBeFalse();
    });
  }

  it('keeps login errors generic for both incorrect passwords and unknown users', () => {
    const fixture = loginForm();
    for (const email of ['owner@example.test', 'unknown@example.test']) {
      fill(fixture, '#login-email', email);
      submit(fixture);
      requests.expectOne('/api/v1/auth/login').flush({ error: 'Credenciais inválidas.' }, { status: 401, statusText: 'Unauthorized' });
      expect(fixture.componentInstance.errorMessage()).toBe('E-mail ou senha incorretos.');
      expect(auth.isAuthenticated()).toBeFalse();
    }
    requests.expectNone('/api/v1/auth/refresh');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('distinguishes login server failure from incorrect credentials and permits retry', () => {
    const fixture = loginForm();
    submit(fixture);
    requests.expectOne('/api/v1/auth/login').flush({ error: 'internal detail' }, { status: 503, statusText: 'Service Unavailable' });
    expect(fixture.componentInstance.errorMessage()).toContain('Tente novamente');
    expect(fixture.componentInstance.errorMessage()).not.toContain('incorretos');
    expect(fixture.componentInstance.errorMessage()).not.toContain('internal detail');
    expect(fixture.componentInstance.submitting()).toBeFalse();
    submit(fixture);
    requests.expectOne('/api/v1/auth/login').flush({ success: true, data: { accessToken: 'test-access-token' } });
    expect(auth.isAuthenticated()).toBeTrue();
  });

  it('explains rate limiting on login and registration', () => {
    const fixtures = [loginForm(), registrationForm()];
    const endpoints = ['/api/v1/auth/login', '/api/v1/companies'];
    fixtures.forEach((fixture, index) => {
      submit(fixture);
      requests.expectOne(endpoints[index]).flush({ error: 'Too many requests' }, { status: 429, statusText: 'Too Many Requests' });
      expect(fixture.componentInstance.errorMessage()).toContain('Muitas tentativas');
      expect(fixture.componentInstance.submitting()).toBeFalse();
    });
  });
});
