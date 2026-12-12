const thaiMonths = [
  'มค มกราคม', 'กพ กุมภาพันธ์', 'มีค มีนาคม', 'เมย เมษายน',
  'พค พฤษภาคม', 'มิย มิถุนายน', 'กค กรกฎาคม', 'สค สิงหาคม',
  'กย กันยายน', 'ตค ตุลาคม', 'พย พฤศจิกายน', 'ธค ธันวาคม',
];

const localDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Vientiane', year: 'numeric', month: '2-digit', day: '2-digit',
});

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Vientiane', hour: '2-digit', minute: '2-digit',
});

export function vientianeTime(instant: Date) {
  return localTime.format(instant);
}

export function vientianeDay(instant: Date) {
  return localDay.format(instant);
}

export function feedDay(raw = '') {
  const value = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) return value.slice(0, 10);
    const instant = new Date(value);
    return Number.isNaN(instant.getTime()) ? '' : vientianeDay(instant);
  }
  const parts = value.replaceAll('.', '').match(/^(\d{1,2})\s+(\S+)\s+(\d{4})$/);
  if (!parts) return '';
  const month = thaiMonths.findIndex(names => names.split(' ').includes(parts[2])) + 1;
  if (!month) return '';
  const year = Number(parts[3]);
  return [year > 2400 ? year - 543 : year, String(month).padStart(2, '0'), parts[1].padStart(2, '0')].join('-');
}

export function laoDate(day: string) {
  return new Intl.DateTimeFormat('lo-LA', {
    timeZone: 'Asia/Vientiane', dateStyle: 'long',
  }).format(new Date(day + 'T12:00:00+07:00'));
}
