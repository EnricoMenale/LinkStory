import { describe, expect, it } from 'vitest';
import {
  sanitizePlainText,
  validatePassword,
  validatePointsPerWin,
  validateRegistrationInput,
  validateUsername,
} from '../src/lib/validation';

describe('Validazione Username, Password e Chat solo testo', () => {
  it('accetta username validi (inizia con lettera, >= 3 lettere, numeri/simboli ammessi, nessuno spazio)', () => {
    expect(validateUsername('abc').valid).toBe(true);
    expect(validateUsername('Marco99').valid).toBe(true);
    expect(validateUsername('A1b_2c!').valid).toBe(true);
    expect(validateUsername('giulia.rossi-2026').valid).toBe(true);
  });

  it('rifiuta username non validi', () => {
    // Non inizia con lettera
    expect(validateUsername('1abc').valid).toBe(false);
    expect(validateUsername('_marco').valid).toBe(false);
    // Meno di 3 lettere
    expect(validateUsername('a12345').valid).toBe(false);
    expect(validateUsername('ab_99').valid).toBe(false);
    // Contiene spazi
    expect(validateUsername('mario rossi').valid).toBe(false);
    // Vuoto
    expect(validateUsername('   ').valid).toBe(false);
  });

  it('valida la lunghezza minima della password (>= 6 caratteri)', () => {
    expect(validatePassword('12345').valid).toBe(false);
    expect(validatePassword('ab12!').valid).toBe(false);
    expect(validatePassword('689951').valid).toBe(true);
    expect(validatePassword('P@ssw0rd!').valid).toBe(true);
  });

  it('valida la registrazione completa', () => {
    expect(
      validateRegistrationInput({
        firstName: 'Luca',
        lastName: 'Verdi',
        username: 'luca_v1',
        password: 'secret1',
      }).valid
    ).toBe(true);

    expect(
      validateRegistrationInput({
        firstName: '',
        lastName: 'Verdi',
        username: 'luca_v1',
        password: 'secret1',
      }).valid
    ).toBe(false);
  });

  it('blocca allegati multimediali (data URI) e sanitizza HTML nella chat', () => {
    expect(sanitizePlainText('data:image/png;base64,iVBORw0KGgo=').valid).toBe(false);
    expect(sanitizePlainText('data:audio/mp3;base64,AAAA').valid).toBe(false);
    expect(sanitizePlainText('data:video/mp4;base64,BBBB').valid).toBe(false);

    const cleaned = sanitizePlainText('<b>Grande partita!</b>');
    expect(cleaned.valid).toBe(true);
    expect(cleaned.text).toBe('Grande partita!');
  });

  it('valida i punti per vittoria come intero positivo', () => {
    expect(validatePointsPerWin(1).valid).toBe(true);
    expect(validatePointsPerWin(2).valid).toBe(true);
    expect(validatePointsPerWin(5).valid).toBe(true);
    expect(validatePointsPerWin(0).valid).toBe(false);
    expect(validatePointsPerWin(-2).valid).toBe(false);
    expect(validatePointsPerWin(1.5).valid).toBe(false);
  });
});
