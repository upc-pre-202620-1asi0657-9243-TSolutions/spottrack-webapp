import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogComponent, ConfirmDialogData } from '../presentation/components/confirm-dialog/confirm-dialog';

export interface ConfirmOptions {
  /** i18n keys; the labels default to the shared "Confirm" / "Cancel". */
  titleKey:         string;
  messageKey:       string;
  messageParams?:   Record<string, unknown>;
  confirmKey?:      string;
  cancelKey?:       string;
  danger?:          boolean;
}

/** Asks the user to confirm an action with a dialog that follows the app theme (Esc cancels). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog    = inject(MatDialog);
  private readonly translate = inject(TranslateService);

  ask(options: ConfirmOptions): Promise<boolean> {
    const data: ConfirmDialogData = {
      title:        this.translate.instant(options.titleKey),
      message:      this.translate.instant(options.messageKey, options.messageParams),
      confirmLabel: this.translate.instant(options.confirmKey ?? 'common.confirm'),
      cancelLabel:  this.translate.instant(options.cancelKey ?? 'common.cancel'),
      danger:       options.danger,
    };
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data,
      width: '420px',
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'dialog',
      restoreFocus: true,
      panelClass: 'st-confirm-panel',
    });
    return firstValueFrom(ref.afterClosed()).then(result => result === true);
  }
}
