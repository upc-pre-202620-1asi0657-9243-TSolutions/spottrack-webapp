import { inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';

/**
 * Copies text to the clipboard. navigator.clipboard only exists on secure origins (HTTPS or
 * localhost); on plain HTTP it falls back to a hidden textarea and document.execCommand('copy').
 */
@Injectable({ providedIn: 'root' })
export class ClipboardService {
  private readonly document  = inject(DOCUMENT);
  private readonly snackBar  = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  /** Resolves true when the text reached the clipboard. Never throws. */
  async copy(text: string): Promise<boolean> {
    const clipboard = this.document.defaultView?.navigator?.clipboard;
    if (clipboard?.writeText) {
      try {
        await clipboard.writeText(text);
        return true;
      } catch {
        // Permission denied or insecure context: try the legacy path below.
      }
    }
    return this.legacyCopy(text);
  }

  /** Copies and tells the user how it went; on failure the text is shown so it can be copied by hand. */
  async copyWithFeedback(text: string): Promise<boolean> {
    const copied = await this.copy(text);
    const message = copied
      ? this.translate.instant('common.copied')
      : this.translate.instant('common.copyFailed', { text });
    this.snackBar.open(message, 'OK', { duration: copied ? 2500 : 8000 });
    return copied;
  }

  private legacyCopy(text: string): boolean {
    const doc = this.document;
    const textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    doc.body.appendChild(textarea);
    const previousFocus = doc.activeElement as HTMLElement | null;
    try {
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      return typeof doc.execCommand === 'function' && doc.execCommand('copy');
    } catch {
      return false;
    } finally {
      doc.body.removeChild(textarea);
      previousFocus?.focus?.();
    }
  }
}
