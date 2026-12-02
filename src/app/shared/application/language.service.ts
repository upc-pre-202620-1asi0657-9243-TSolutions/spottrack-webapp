import { inject, Injectable, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

export type AppLanguage = 'en' | 'es';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = ['es', 'en'];
const DEFAULT_LANGUAGE: AppLanguage = 'en';
const STORAGE_KEY = 'spottrack-lang';

export function toAppLanguage(code: string | null | undefined): AppLanguage | null {
  const short = (code ?? '').toLowerCase().slice(0, 2);
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(short) ? short as AppLanguage : null;
}

/**
 * UI language. The choice is stored per browser so a reload keeps it, and every language
 * switcher reads the same signal so they never disagree.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);

  readonly language = signal<AppLanguage>(this.storedLanguage() ?? DEFAULT_LANGUAGE);

  /** Applies the stored language; called once when the app starts. */
  init(): void {
    this.translate.setFallbackLang(DEFAULT_LANGUAGE);
    this.apply(this.language());
    // Something else may still call translate.use(); keep the signal in step with it.
    this.translate.onLangChange.subscribe(e => {
      const lang = toAppLanguage(e.lang);
      if (lang && lang !== this.language()) this.language.set(lang);
    });
  }

  use(code: string): void {
    const lang = toAppLanguage(code);
    if (!lang) return;
    this.language.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Storage can be unavailable (private mode); the language still applies for this visit.
    }
    this.apply(lang);
  }

  private apply(lang: AppLanguage): void {
    this.translate.use(lang);
    document.documentElement.lang = lang;
  }

  private storedLanguage(): AppLanguage | null {
    try {
      return toAppLanguage(localStorage.getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }
}
