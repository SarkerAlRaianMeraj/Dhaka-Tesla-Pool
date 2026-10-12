/**
 * Money is integer poysha (FR-F2), so the only place a currency string is ever
 * built is here — and only for a message a person reads. Nothing parses it back:
 * every value that matters travels as an integer all the way to the UI, which
 * formats it with `formatPoysha` on the client.
 *
 * `Tk` rather than the ৳ glyph on purpose. A non-ASCII symbol in a source file is
 * one encoding accident away from the mojibake already visible in the Phase 1
 * migration's comments, and a shortfall message a passenger cannot read is worse
 * than one that spells the currency out.
 */
export function formatTaka(poysha: number): string {
  const negative = poysha < 0;
  const absolute = Math.abs(Math.trunc(poysha));
  const taka = Math.floor(absolute / 100);
  const paisa = absolute % 100;

  return `${negative ? '-' : ''}Tk ${taka}.${String(paisa).padStart(2, '0')}`;
}
