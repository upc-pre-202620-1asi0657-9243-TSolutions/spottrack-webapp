import { csvCell, toCsv } from './csv';

describe('csv', () => {
  it('quotes every cell and doubles inner quotes', () => {
    expect(csvCell('Rack "pro"')).toBe('"Rack ""pro"""');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(12.5)).toBe('"12.5"');
  });

  it('neutralises text a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+1 machine')).toBe('"\'+1 machine"');
    expect(csvCell('@cmd')).toBe('"\'@cmd"');
  });

  it('keeps signed numbers as numbers', () => {
    expect(csvCell('-12.5')).toBe('"-12.5"');
    expect(csvCell('-3%')).toBe('"-3%"');
    expect(csvCell(-4)).toBe('"-4"');
  });

  it('joins rows with CRLF', () => {
    expect(toCsv([['a', 1], ['b', 2]])).toBe('"a","1"\r\n"b","2"');
  });
});
