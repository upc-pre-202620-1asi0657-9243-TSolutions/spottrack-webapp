import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ConfirmService } from './confirm.service';

describe('ConfirmService', () => {
  let open: ReturnType<typeof vi.fn>;

  function setUp(result: boolean | undefined): ConfirmService {
    open = vi.fn().mockReturnValue({ afterClosed: () => of(result) });
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [{ provide: MatDialog, useValue: { open } }],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      common: { confirm: 'Confirm', cancel: 'Cancel' },
      x: { title: 'Remove?', message: 'Remove {{dni}}?' },
    });
    translate.use('en');
    return TestBed.inject(ConfirmService);
  }

  it('passes translated texts to the dialog and resolves true on confirm', async () => {
    const service = setUp(true);
    await expect(service.ask({ titleKey: 'x.title', messageKey: 'x.message', messageParams: { dni: '123' }, danger: true }))
      .resolves.toBe(true);
    expect(open.mock.calls[0][1].data).toEqual({
      title: 'Remove?', message: 'Remove 123?', confirmLabel: 'Confirm', cancelLabel: 'Cancel', danger: true,
    });
  });

  it('treats a dismissed dialog (Esc, backdrop) as cancel', async () => {
    const service = setUp(undefined);
    await expect(service.ask({ titleKey: 'x.title', messageKey: 'x.message' })).resolves.toBe(false);
  });
});
