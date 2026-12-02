import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { apiErrorMessage } from '../../core/api-error-message';
import { AuthShellComponent } from '../../layout/auth-shell/auth-shell.component';

const MIN_PASSWORD_LENGTH = 8;

/** Cadastro inicial — cria a empresa + primeiro RH (`role=owner`). O backend não loga
 * automaticamente (`POST /companies` não devolve sessão), então o sucesso redireciona pro
 * login já com o e-mail preenchido em vez de tentar autenticar aqui. */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, RouterLink, AuthShellComponent],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly companyName = signal('');
  readonly ownerName = signal('');
  readonly ownerEmail = signal('');
  readonly ownerPassword = signal('');
  readonly confirmPassword = signal('');

  readonly submitting = signal(false);
  readonly errorMessage = signal('');

  readonly passwordTooShort = computed(
    () => this.ownerPassword().length > 0 && this.ownerPassword().length < MIN_PASSWORD_LENGTH,
  );
  readonly passwordMismatch = computed(
    () => this.confirmPassword().length > 0 && this.confirmPassword() !== this.ownerPassword(),
  );

  readonly canSubmit = computed(
    () =>
      this.companyName().trim().length > 0 &&
      this.ownerName().trim().length > 0 &&
      this.ownerEmail().trim().length > 0 &&
      this.ownerPassword().length >= MIN_PASSWORD_LENGTH &&
      this.confirmPassword() === this.ownerPassword(),
  );

  onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set('');

    const email = this.ownerEmail().trim();
    this.auth
      .registerCompany({
        companyName: this.companyName().trim(),
        ownerName: this.ownerName().trim(),
        ownerEmail: email,
        ownerPassword: this.ownerPassword(),
      })
      .subscribe({
        next: () => this.router.navigate(['/login'], { queryParams: { registrado: '1', email } }),
        error: (error: unknown) => {
          this.submitting.set(false);
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.errorMessage.set('Não foi possível criar a conta — este e-mail já está cadastrado. Entre com sua conta.');
          } else if (error instanceof HttpErrorResponse && error.status === 400) {
            this.errorMessage.set(apiErrorMessage(error, 'Confira os dados da empresa e tente novamente.'));
          } else if (error instanceof HttpErrorResponse && error.status === 429) {
            this.errorMessage.set('Muitas tentativas. Aguarde um minuto e tente novamente.');
          } else {
            this.errorMessage.set('Não foi possível conectar ao serviço para criar a conta. Tente novamente em instantes.');
          }
        },
      });
  }
}
