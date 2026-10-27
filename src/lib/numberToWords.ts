/**
 * Converts numbers into standard Indian English words representation.
 * E.g., 744 -> "Seven Hundred And Forty-Four Rupees Only"
 */
export function numberToWords(num: number | string): string {
  const a = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero Rupees Only';

  function convertHundreds(val: number): string {
    let str = '';
    if (val > 99) {
      str += a[Math.floor(val / 100)] + ' Hundred ';
      val %= 100;
      if (val > 0) str += 'And ';
    }
    if (val > 19) {
      str += b[Math.floor(val / 10)] + (val % 10 > 0 ? '-' + a[val % 10] : '') + ' ';
    } else if (val > 0) {
      str += a[val] + ' ';
    }
    return str.trim();
  }

  let words = '';
  const crores = Math.floor(n / 10000000);
  const lakhs = Math.floor((n % 10000000) / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const hundreds = n % 1000;

  if (crores > 0) words += convertHundreds(crores) + ' Crore ';
  if (lakhs > 0) words += convertHundreds(lakhs) + ' Lakh ';
  if (thousands > 0) words += convertHundreds(thousands) + ' Thousand ';
  if (hundreds > 0) words += convertHundreds(hundreds);

  return `${words.trim()} Rupees Only`;
}
