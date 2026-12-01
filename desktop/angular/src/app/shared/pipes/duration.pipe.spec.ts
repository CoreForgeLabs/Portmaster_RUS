import { formatDuration } from './duration.pipe';

describe('formatDuration', () => {
  it('0 мс -> "0" (пайп превращает это в "< 1s")', () => {
    expect(formatDuration(0)).toBe('0');
  });

  it('целые секунды, минуты, часы, дни', () => {
    expect(formatDuration(1000)).toBe('1s');
    expect(formatDuration(90_000)).toBe('1m 30s');
    expect(formatDuration(3_600_000 + 120_000)).toBe('1h 2m');
    expect(formatDuration(24 * 3600_000 + 3600_000)).toBe('1d 1h');
  });

  it('миллисекунды добавляются, если заданы', () => {
    expect(formatDuration(1500)).toBe('1s 500ms');
    expect(formatDuration(1500, false, true)).toBe('1s');
  });

  it('skipDays отбрасывает дни, оставляя часы', () => {
    expect(formatDuration(24 * 3600_000 + 1000, true)).toBe('24h 1s');
  });

  it('отрицательное время сохраняет знак', () => {
    expect(formatDuration(-90_000)).toBe('-1m 30s');
  });

  it('в конце строки нет хвостового пробела (регрессия endsWith(""))', () => {
    const out = formatDuration(3_600_000);
    expect(out.endsWith(' ')).toBe(false);
    expect(out).toBe('1h');
  });
});
