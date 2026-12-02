import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { LanguageService, toAppLanguage } from './language.service';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => { data.delete(k); },
    setItem: (k: string, v: string) => { data.set(k, String(v)); },
  };
}

describe('LanguageService', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('starts in English when nothing was chosen', () => {
    const service = TestBed.inject(LanguageService);
    service.init();
    expect(service.language()).toBe('en');
    expect(TestBed.inject(TranslateService).getCurrentLang()).toBe('en');
  });

  it('remembers the chosen language for the next visit', () => {
    TestBed.inject(LanguageService).use('es');
    expect(localStorage.getItem('spottrack-lang')).toBe('es');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    const reloaded = TestBed.inject(LanguageService);
    reloaded.init();
    expect(reloaded.language()).toBe('es');
    expect(TestBed.inject(TranslateService).getCurrentLang()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('ignores unsupported languages', () => {
    const service = TestBed.inject(LanguageService);
    service.use('fr');
    expect(service.language()).toBe('en');
    expect(toAppLanguage('es-PE')).toBe('es');
    expect(toAppLanguage('fr')).toBeNull();
  });
});
