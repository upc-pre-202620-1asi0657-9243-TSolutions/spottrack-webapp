export type CsvCell = string | number | null | undefined;

/** Plain numbers (with an optional sign, decimals or %), which a spreadsheet must keep as numbers. */
const NUMBER = /^-?\d+([.,]\d+)?%?$/;
/** A leading =, +, -, @, tab or carriage return makes spreadsheets evaluate the cell as a formula. */
const FORMULA = /^[=+\-@\t\r]/;

/**
 * One quoted CSV cell. Quotes are doubled, and text that a spreadsheet would run as a formula (CSV injection) is
 * prefixed with an apostrophe so it is shown as text instead.
 */
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (typeof value === 'string' && FORMULA.test(text) && !NUMBER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: CsvCell[][]): string {
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

/** Downloads the rows as a UTF-8 CSV (with BOM, so Excel reads accents correctly). */
export function downloadCsv(fileName: string, rows: CsvCell[][]): void {
  const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
