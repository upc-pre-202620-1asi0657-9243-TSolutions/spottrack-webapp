import { TestBed } from '@angular/core/testing';
import { ChangeDetectorRef } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { LocalDatePipe, localeForLang } from './local-date.pipe';

describe('LocalDatePipe', () => {
  let pipe: LocalDatePipe;
  let translate: TranslateService;

  beforeAll(() => registerLocaleData(localeEs, 'es'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [LocalDatePipe, { provide: ChangeDetectorRef, useValue: { markForCheck: () => undefined } }],
    });
    translate = TestBed.inject(TranslateService);
    pipe = TestBed.inject(LocalDatePipe);
  });

  it('writes month names in the UI language', () => {
    translate.use('en');
    expect(pipe.transform('2026-12-23', 'longDate')).toBe('December 23, 2026');
    translate.use('es');
    expect(pipe.transform('2026-12-23', 'longDate')).toBe('23 de diciembre de 2026');
  });

  it('keeps a calendar day on the same day in any time zone', () => {
    translate.use('en');
    expect(pipe.transform('2026-11-10', 'd MMM')).toBe('10 Nov');
  });

  it('returns null for missing values', () => {
    expect(pipe.transform(null)).toBeNull();
  });

  it('maps UI languages to registered locales', () => {
    expect(localeForLang('es')).toBe('es');
    expect(localeForLang('en')).toBe('en-US');
    expect(localeForLang(undefined)).toBe('en-US');
  });
});
