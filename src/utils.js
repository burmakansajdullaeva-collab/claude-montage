/** "90", "1:30", "00:01:30.5" -> секунда (сан). */
export function parseTime(value) {
  if (value === undefined || value === null || value === '') throw new Error('Убакыт көрсөтүлгөн жок');
  const parts = String(value).split(':').map(Number);
  if (parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error(`Туура эмес убакыт форматы: "${value}" (мисал: 90, 1:30, 00:01:30.5)`);
  }
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** atempo фильтри 0.5..2 аралыгын гана колдойт, ошондуктан чынжыр түзөбүз. */
export function atempoChain(factor) {
  if (!(factor > 0)) throw new Error('Ылдамдык коэффициенти 0дөн чоң болушу керек');
  const steps = [];
  let f = factor;
  while (f > 2) { steps.push(2); f /= 2; }
  while (f < 0.5) { steps.push(0.5); f /= 0.5; }
  steps.push(f);
  return steps.map((s) => `atempo=${s}`).join(',');
}

export function requireOutput(values) {
  if (!values.output) throw new Error('Чыгуучу файлды көрсөтүңүз: -o <файл>');
  return values.output;
}
