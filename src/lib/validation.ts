import type { RegisterInput, UpdateProfileInput } from '../types/models';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validazione Username:
 * - Deve iniziare con una lettera maiuscola o minuscola (^[A-Za-z])
 * - Deve contenere almeno 3 lettere ([A-Za-z])
 * - Può contenere numeri e caratteri speciali, ma nessuno spazio
 */
export function validateUsername(raw: string): ValidationResult {
  const username = raw.trim();
  if (!username) {
    return { valid: false, error: 'Inserisci uno username.' };
  }
  if (/\s/.test(username)) {
    return { valid: false, error: 'Lo username non può contenere spazi.' };
  }
  if (!/^[A-Za-z]/.test(username)) {
    return {
      valid: false,
      error: 'Lo username deve iniziare con una lettera (A-Z o a-z).',
    };
  }
  const letters = username.match(/[A-Za-z]/g) ?? [];
  if (letters.length < 3) {
    return {
      valid: false,
      error: 'Lo username deve contenere almeno 3 lettere.',
    };
  }
  if (username.length > 40) {
    return {
      valid: false,
      error: 'Lo username non può superare i 40 caratteri.',
    };
  }
  return { valid: true };
}

/**
 * Validazione Password:
 * - Almeno 6 caratteri
 * - Qualsiasi combinazione di lettere, numeri e caratteri speciali
 */
export function validatePassword(password: string): ValidationResult {
  if (!password || password.length < 6) {
    return {
      valid: false,
      error: 'La password deve contenere almeno 6 caratteri.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      error: 'La password non può superare i 128 caratteri.',
    };
  }
  return { valid: true };
}

export function validateProfileInput(input: UpdateProfileInput): ValidationResult {
  if (!input.firstName.trim()) {
    return { valid: false, error: 'Inserisci il tuo Nome.' };
  }
  if (!input.lastName.trim()) {
    return { valid: false, error: 'Inserisci il tuo Cognome.' };
  }
  if (input.firstName.trim().length > 60 || input.lastName.trim().length > 60) {
    return {
      valid: false,
      error: 'Nome e Cognome non possono superare i 60 caratteri.',
    };
  }
  return validateUsername(input.username);
}

export function validateRegistrationInput(input: RegisterInput): ValidationResult {
  if (!input.firstName.trim()) {
    return { valid: false, error: 'Inserisci il tuo Nome.' };
  }
  if (!input.lastName.trim()) {
    return { valid: false, error: 'Inserisci il tuo Cognome.' };
  }
  const usernameCheck = validateUsername(input.username);
  if (!usernameCheck.valid) {
    return usernameCheck;
  }
  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid) {
    return passwordCheck;
  }
  return { valid: true };
}

/**
 * Sanitizzazione testo puro per chat e commenti:
 * - Blocca data URI multimediali (immagini, audio, video, allegati)
 * - Rimuove tag HTML per sicurezza XSS
 */
export function sanitizePlainText(raw: string, maxLength = 800): ValidationResult & { text?: string } {
  const trimmed = raw.replace(/\r\n/g, '\n').trim();
  if (!trimmed) {
    return { valid: false, error: 'Il messaggio non può essere vuoto.' };
  }
  if (/^data:(image|audio|video|application)\//i.test(trimmed)) {
    return {
      valid: false,
      error: 'La chat accetta solo messaggi di testo. Allegati, foto, audio e video non sono consentiti.',
    };
  }
  // Rimuove eventuali tag HTML mantenendo il testo leggibile
  const stripped = trimmed.replace(/<[^>]*>/g, '').trim();
  if (!stripped) {
    return { valid: false, error: 'Inserisci del testo valido (HTML non consentito).' };
  }
  if (stripped.length > maxLength) {
    return {
      valid: false,
      error: `Il messaggio non può superare i ${maxLength} caratteri.`,
    };
  }
  return { valid: true, text: stripped };
}

export function validatePointsPerWin(value: number): ValidationResult {
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    return {
      valid: false,
      error: 'I punti per vittoria devono essere un numero intero positivo (da 1 a 100).',
    };
  }
  return { valid: true };
}
