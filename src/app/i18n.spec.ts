import en from '../../public/i18n/en.json';
import es from '../../public/i18n/es.json';

type Bundle = Record<string, unknown>;

function flatten(obj: Bundle, prefix = '', acc: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [key, value] of Object.entries(obj)) {
    if (value && typeof value === 'object') flatten(value as Bundle, `${prefix}${key}.`, acc);
    else acc[`${prefix}${key}`] = value;
  }
  return acc;
}

function lookup(bundle: Bundle, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as Bundle | undefined)?.[part], bundle);
}

describe('i18n bundles', () => {
  const flatEn = flatten(en as Bundle);
  const flatEs = flatten(es as Bundle);

  it('define the same keys in English and Spanish', () => {
    expect(Object.keys(flatEn).filter(k => !(k in flatEs))).toEqual([]);
    expect(Object.keys(flatEs).filter(k => !(k in flatEn))).toEqual([]);
  });

  it.each([
    'maintenance.stats.totalTickets',
    'dashboardAdmin.kpis.totalTickets',
    'profile.account.email',
    'auth.register.streetPlaceholder',
  ])('translates %s into Spanish', key => {
    expect(lookup(es as Bundle, key)).not.toBe(lookup(en as Bundle, key));
  });

  it.each([
    'maintenance.spareParts.button',
    'maintenance.blocks.action',
    'maintenance.newTicket',
  ])('resolve the button label %s to a string in both languages', key => {
    expect(typeof lookup(en as Bundle, key)).toBe('string');
    expect(typeof lookup(es as Bundle, key)).toBe('string');
  });
});
