import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { LanguageSwitcher } from '../../../../shared/presentation/components/language-switcher/language-switcher';
import { AuthStore } from '../../../application/auth.store';
import { PasswordStore } from '../../../application/password.store';
import { ProfileStore } from '../../../application/profile.store';
import { ActiveGymStore } from '../../../application/active-gym.store';
import { GymListStore } from '../../../../gym/application/gym-list.store';
import { MembershipStore } from '../../../../membership/application/membership.store';
import { AdminGymStore } from '../../../../gym/application/admin-gym.store';
import { EquipmentStore } from '../../../../gym/application/equipment.store';
import { WhitelistStore } from '../../../../gym/application/whitelist.store';
import { BranchStore } from '../../../../gym/application/branch.store';
import { MonitoringStore } from '../../../../monitoring/application/monitoring.store';
import { ContextMenuDirective } from '../../../../shared/presentation/directives/context-menu.directive';
import { ContextMenuItem } from '../../../../shared/application/context-menu.service';
import { GymSwitcherComponent } from '../../components/gym-switcher/gym-switcher';
import { Theme, ThemeService } from '../../../../shared/application/theme.service';
import { changePasswordError } from '../../../domain/model/password-policy';
import { LocalDatePipe } from '../../../../shared/presentation/pipes/local-date.pipe';

@Component({
  selector: 'app-profile',
  standalone: true,
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
  imports: [LanguageSwitcher, MatIconModule, TranslateModule, ContextMenuDirective, FormsModule, RouterLink, GymSwitcherComponent, LocalDatePipe],
})
export class ProfileComponent implements OnInit {
  private authStore      = inject(AuthStore);
  private router         = inject(Router);
  readonly pwdStore       = inject(PasswordStore);
  readonly profileStore   = inject(ProfileStore);
  readonly activeGymStore = inject(ActiveGymStore);
  readonly gymListStore   = inject(GymListStore);
  readonly membershipStore = inject(MembershipStore);
  readonly adminGymStore  = inject(AdminGymStore);
  readonly equipmentStore = inject(EquipmentStore);
  readonly whitelistStore = inject(WhitelistStore);
  readonly branchStore    = inject(BranchStore);
  readonly monitoringStore = inject(MonitoringStore);
  readonly themeService    = inject(ThemeService);

  readonly themes: Theme[] = ['light', 'dark'];

  readonly pageMenu: ContextMenuItem[] = [
    { label: 'Logout', icon: 'logout', action: () => this.logout() },
  ];

  private readonly gymId = computed(() => this.adminGymStore.primaryGym()?.gymId ?? null);

  // Account info form (client or admin) — seeded from profile() once it loads.
  accountFirstName   = '';
  accountLastName    = '';
  accountPhoneNumber = '';
  accountDni         = '';

  readonly saving      = this.profileStore.saving;
  readonly saveError   = this.profileStore.saveError;
  readonly saveSuccess = this.profileStore.saveSuccess;

  constructor() {
    effect(() => {
      const id = this.gymId();
      if (id) {
        this.whitelistStore.load(id);
        this.branchStore.load(id);
      }
    });

    effect(() => {
      const p = this.profile();
      if (!p) return;
      this.accountFirstName   = p.firstName ?? '';
      this.accountLastName    = p.lastName ?? '';
      this.accountPhoneNumber = p.phoneNumber ?? '';
      this.accountDni         = p.dni ?? '';
    });
  }

  saveAccountInfo(): void {
    const firstName   = this.accountFirstName.trim();
    const lastName    = this.accountLastName.trim();
    const phoneNumber = this.accountPhoneNumber.trim();
    const dni         = this.accountDni.trim();
    if (!firstName || !lastName || !phoneNumber || !dni) return;
    if (this.isAdmin()) {
      this.profileStore.updateAdminProfile(firstName, lastName, phoneNumber, dni);
    } else {
      this.profileStore.updateClientProfile(firstName, lastName, phoneNumber, dni);
    }
  }

  logout() {
    this.authStore.logout();
    this.router.navigate(['/login']);
  }

  goBack(): void {
    this.router.navigate([this.authStore.homeRoute()]);
  }

  readonly currentUser  = this.authStore.currentUser;
  readonly isAdmin      = this.authStore.isAdmin;
  readonly isTechnician = this.authStore.isTechnician;

  /** i18n prefix of the role shown in the page title and badge. */
  readonly roleKey = computed(() =>
    this.isAdmin() ? 'admin' : this.isTechnician() ? 'technician' : 'client');

  readonly profile        = this.profileStore.profile;

  readonly initials = computed(() => {
    const p = this.profile();
    const name = p?.fullName || [p?.firstName, p?.lastName].filter(Boolean).join(' ') || this.currentUser()?.email || '';
    return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'U';
  });

  /** Save is enabled once every editable field has a value and something actually changed. */
  canSave(): boolean {
    const p = this.profile();
    const values = [this.accountFirstName, this.accountLastName, this.accountPhoneNumber].map(v => v.trim());
    if (values.some(v => !v) || !this.accountDni.trim()) return false;
    return !p || values[0] !== (p.firstName ?? '') || values[1] !== (p.lastName ?? '') || values[2] !== (p.phoneNumber ?? '');
  }
  readonly profileLoading = this.profileStore.loading;

  ngOnInit(): void {
    if (this.isAdmin()) {
      this.profileStore.loadAdminProfile();
      this.adminGymStore.load();
      this.monitoringStore.loadMotionSensors();
      if (!this.membershipStore.myMembership()) {
        this.membershipStore.loadMyMembership();
      }
    } else if (this.isTechnician()) {
      // Technicians have no client profile or gym association; their name comes from the roster.
      this.profileStore.loadTechnicianProfile(this.currentUser()?.email ?? '');
    } else {
      this.profileStore.loadClientProfile();
      this.gymListStore.load();
      // AuthStore only loads gym associations right after login() — if this page
      // is reached via a restored session (page refresh, direct navigation) that
      // never ran, so reload here to make the profile page self-sufficient.
      this.activeGymStore.loadAssociations();
    }
  }

  readonly showChangePwd = signal(false);

  currentPassword = '';
  newPassword     = '';
  confirmPassword = '';
  /** i18n key of the client-side problem with the change-password form, if any. */
  pwdFormError: string | null = null;

  toggleChangePwd(): void {
    this.showChangePwd.update(v => !v);
    this.pwdStore.resetChangePwd();
    this.currentPassword = '';
    this.newPassword     = '';
    this.confirmPassword = '';
    this.pwdFormError    = null;
  }

  submitChangePassword(): void {
    this.pwdStore.resetChangePwd();
    this.pwdFormError = changePasswordError(this.currentPassword, this.newPassword, this.confirmPassword);
    if (this.pwdFormError) return;
    this.pwdStore.changePassword(this.currentPassword, this.newPassword);
  }

  readonly branchCount   = computed(() =>
    !this.branchStore.loading() ? this.branchStore.branches().length : null
  );

  readonly equipmentCount = computed(() =>
    !this.equipmentStore.loading() ? this.equipmentStore.equipmentCount() : null
  );

  /** Clients who joined the gym; whitelisted DNIs nobody has used yet are not members. */
  readonly memberCount = computed(() =>
    !this.whitelistStore.loading() ? this.whitelistStore.whitelist().filter(e => e.joined).length : null
  );

  readonly sensorCount = computed(() =>
    !this.monitoringStore.actionLoading()
      ? this.monitoringStore.motionSensors().length
      : null
  );

}
