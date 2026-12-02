import { ChangeDetectorRef, inject, Pipe, PipeTransform } from '@angular/core';
import { formatDate } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { parseCalendarValue } from '../../application/server-time';

/** Angular locale ids registered in app.config for each UI language. */
export function localeForLang(lang: string | undefined): string {
  return lang?.startsWith('es') ? 'es' : 'en-US';
}

/**
 * Like the `date` pipe, but follows the UI language (month and day names in Spanish when the
 * app is in Spanish). A bare calendar day ("2026-12-23") stays on that day in every time zone.
 */
@Pipe({ name: 'localDate', standalone: true, pure: false })
export class LocalDatePipe implements PipeTransform {
  private readonly translate = inject(TranslateService);
  private lastKey = '';
  private lastValue: string | null = null;

  constructor() {
    const cdr = inject(ChangeDetectorRef);
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe(() => cdr.markForCheck());
  }

  transform(value: string | Date | number | null | undefined, format = 'mediumDate'): string | null {
    const locale = localeForLang(this.translate.getCurrentLang() ?? this.translate.getFallbackLang() ?? undefined);
    const key = `${value instanceof Date ? value.getTime() : value}|${format}|${locale}`;
    if (key === this.lastKey) return this.lastValue;
    const date = parseCalendarValue(value);
    this.lastKey = key;
    this.lastValue = date ? formatDate(date, format, locale) : null;
    return this.lastValue;
  }
}
