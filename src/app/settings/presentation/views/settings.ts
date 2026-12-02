import { Component, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { NotificationPreferencesStore } from '../../application/notification-preferences.store';
import { AuthApiService } from '../../../auth/infrastructure/auth-api.service';
import { isValidEmail } from '../../../shared/application/email';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule, TranslateModule, MatIconModule],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class SettingsComponent {
  readonly notificationPreferencesStore = inject(NotificationPreferencesStore);
  private readonly authApi              = inject(AuthApiService);

  notifyOnCritical = true;
  notifyOnWarning = true;
  notificationEmailInput = '';
  readonly notificationEmailError = signal<string | null>(null);

  staffEmailInput    = '';
  staffPasswordInput = '';
  readonly staffCreating = signal(false);
  readonly staffError    = signal<string | null>(null);
  readonly staffSuccess  = signal<string | null>(null);

  constructor() {
    // Seed the editable draft fields once the real preferences load.
    effect(() => {
      const prefs = this.notificationPreferencesStore.preferences();
      if (prefs) {
        this.notifyOnCritical = prefs.notifyOnCritical;
        this.notifyOnWarning = prefs.notifyOnWarning;
        this.notificationEmailInput = prefs.notificationEmail ?? '';
      }
    });
  }

  saveNotificationPreferences(): void {
    const email = this.notificationEmailInput.trim();
    this.notificationEmailError.set(null);
    if (email && !isValidEmail(email)) {
      this.notificationEmailError.set('settings.notifications.errors.invalidEmail');
      return;
    }
    this.notificationPreferencesStore.save(this.notifyOnCritical, this.notifyOnWarning, email || null);
  }

  createStaffAccount(): void {
    const username = this.staffEmailInput.trim();
    const password = this.staffPasswordInput;

    this.staffError.set(null);
    this.staffSuccess.set(null);

    if (!isValidEmail(username)) {
      this.staffError.set('settings.staffAccounts.errors.invalidEmail');
      return;
    }
    if (password.length < 8 || password.length > 72) {
      this.staffError.set('settings.staffAccounts.errors.passwordLength');
      return;
    }

    this.staffCreating.set(true);
    this.authApi.signUpStaff({ username, password, roles: ['ROLE_ADMIN'] }).subscribe({
      next: () => {
        this.staffCreating.set(false);
        this.staffEmailInput = '';
        this.staffPasswordInput = '';
        this.staffSuccess.set('settings.staffAccounts.success');
      },
      error: (err: unknown) => {
        this.staffCreating.set(false);
        // A taken email is the one failure the admin can fix; anything else gets the generic message.
        const conflict = err instanceof HttpErrorResponse && (err.status === 409 || /already/i.test(err.error?.details ?? err.error?.message ?? ''));
        this.staffError.set(conflict ? 'settings.staffAccounts.errors.emailTaken' : 'settings.staffAccounts.errors.failed');
      },
    });
  }
}
