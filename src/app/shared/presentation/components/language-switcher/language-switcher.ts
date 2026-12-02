import { Component, computed, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { CommonModule } from '@angular/common';
import { LanguageService } from '../../../application/language.service';

export interface Language {
  code: string;
  name: string;
}

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule, MatMenuModule, MatButtonModule],
  templateUrl: './language-switcher.html',
  styleUrl: './language-switcher.css',
})
export class LanguageSwitcher {
  private readonly languageService = inject(LanguageService);

  languages: Language[] = [
    { code: 'es', name: 'Español' },
    { code: 'en', name: 'English' },
  ];

  /** Follows the shared language, so every switcher on screen shows the same choice. */
  private readonly current = computed(() =>
    this.languages.find(l => l.code === this.languageService.language()) ?? this.languages[1]);

  get currentLang(): Language {
    return this.current();
  }

  useLanguage(language: Language) {
    this.languageService.use(language.code);
  }
}
