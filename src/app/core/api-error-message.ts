import { HttpErrorResponse } from '@angular/common/http';

/** A API fornece mensagens de negócio em pt-BR. Falhas de infraestrutura usam
 * o fallback da tela, sem apresentar detalhes técnicos ao usuário. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
    const message: unknown = error.error?.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}
