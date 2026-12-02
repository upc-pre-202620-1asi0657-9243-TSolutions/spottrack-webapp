import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthStore } from '../../../application/auth.store';
import { LanguageSwitcher } from '../../../../shared/presentation/components/language-switcher/language-switcher';
import { ThemeToggle } from '../../../../shared/presentation/components/theme-toggle/theme-toggle';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, TranslateModule, MatIconModule, LanguageSwitcher, RouterLink, ThemeToggle],
  templateUrl: './login.html',
  styleUrl:    './login.scss',
})
export class LoginComponent {
  private auth   = inject(AuthStore);
  private router = inject(Router);

  readonly loginError = this.auth.loginError;

  email    = '';
  password = '';
  showPass = false;

  constructor() {
    effect(() => {
      // Wait for the role: right after sign-in the token exists before the user details arrive.
      if (this.auth.isAuthenticated() && this.auth.currentUser()) {
        this.router.navigate([this.auth.homeRoute()]);
      }
    });
  }

  onSubmit(): void {
    this.auth.login(this.email, this.password);
  }

  onInputChange(): void {
    this.auth.clearError();
  }

  goToRegister(): void {
    this.router.navigate(['/register']);
  }

  fillAdmin(): void {
    this.email    = 'admin@spottrack.com';
    this.password = 'demo1234';
    this.auth.clearError();
  }

  fillClient(): void {
    this.email    = 'cliente@email.com';
    this.password = 'demo1234';
    this.auth.clearError();
  }
}
