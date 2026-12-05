const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) return `${toPersianDigits(Math.round(bytes))} بایت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${toPersianDigits(kb.toFixed(0))} کیلوبایت`;
  const mb = kb / 1024;
  if (mb < 1024) return `${toPersianDigits(mb.toFixed(1))} مگابایت`;
  const gb = mb / 1024;
  return `${toPersianDigits(gb.toFixed(2))} گیگابایت`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '۰ کیلوبایت/ثانیه';
  if (bytesPerSec < 1024) return `${toPersianDigits(Math.round(bytesPerSec))} بایت/ثانیه`;
  const kb = bytesPerSec / 1024;
  if (kb < 1024) return `${toPersianDigits(kb.toFixed(0))} کیلوبایت/ثانیه`;
  const mb = kb / 1024;
  return `${toPersianDigits(mb.toFixed(2))} مگابایت/ثانیه`;
}

export function formatDurationFa(seconds: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return toPersianDigits(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
}

export function formatRemainingTimeFa(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const totalSec = Math.ceil(seconds);
  if (totalSec < 60) {
    return `${toPersianDigits(totalSec)} ثانیه`;
  }
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hours > 0) {
    return mins > 0
      ? `${toPersianDigits(hours)} ساعت و ${toPersianDigits(mins)} دقیقه`
      : `${toPersianDigits(hours)} ساعت`;
  }

  if (mins < 10 && secs > 0) {
    return `${toPersianDigits(mins)} دقیقه و ${toPersianDigits(secs)} ثانیه`;
  }
  return `${toPersianDigits(mins)} دقیقه`;
}
