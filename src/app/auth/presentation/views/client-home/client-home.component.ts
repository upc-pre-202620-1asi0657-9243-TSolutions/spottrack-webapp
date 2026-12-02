import { Component, computed, inject, OnInit } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthStore } from '../../../application/auth.store';
import { ProfileStore } from '../../../application/profile.store';

/** First name of the profile, or the part of the email before the @ while it loads. */
export function greetingName(firstName: string | null | undefined, email: string | null | undefined): string {
  const first = (firstName ?? '').trim();
  if (first) return first;
  return (email ?? '').split('@')[0];
}

@Component({
  selector: 'app-client-home',
  standalone: true,
  imports: [TranslateModule, MatIconModule],
  templateUrl: './client-home.component.html',
  styleUrl:    './client-home.component.scss',
})
export class ClientHomeComponent implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly profileStore = inject(ProfileStore);

  readonly name = computed(() =>
    greetingName(this.profileStore.profile()?.firstName, this.auth.currentUser()?.email));

  ngOnInit(): void {
    this.profileStore.loadClientProfile();
  }
}
