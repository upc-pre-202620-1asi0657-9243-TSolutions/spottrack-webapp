import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateModule } from '@ngx-translate/core';
import { ClipboardService } from './clipboard.service';

describe('ClipboardService', () => {
  let open: ReturnType<typeof vi.fn>;
  let service: ClipboardService;
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

  function setClipboard(value: unknown): void {
    Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
  }

  beforeEach(() => {
    open = vi.fn();
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [{ provide: MatSnackBar, useValue: { open } }],
    });
    service = TestBed.inject(ClipboardService);
  });

  afterEach(() => {
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
    else delete (navigator as { clipboard?: unknown }).clipboard;
    vi.restoreAllMocks();
  });

  it('uses navigator.clipboard when the origin is secure', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await expect(service.copy('abc')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('abc');
  });

  it('falls back to a hidden textarea on plain HTTP, where navigator.clipboard does not exist', async () => {
    setClipboard(undefined);
    const execCommand = vi.fn().mockReturnValue(true);
    (document as { execCommand?: unknown }).execCommand = execCommand;
    await expect(service.copy('tech-123')).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports the failure with the text instead of throwing', async () => {
    setClipboard(undefined);
    (document as { execCommand?: unknown }).execCommand = vi.fn().mockReturnValue(false);
    await expect(service.copyWithFeedback('tech-123')).resolves.toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
