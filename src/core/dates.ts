const p2 = (n: number) => n.toString().padStart(2, '0');

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

/** yyyy-MM-dd */
export const fmtDate = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** HH:mm */
export const fmtTime = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
/** yyyy-MM-dd HH:mm */
export const fmtDateTime = (d: Date) => `${fmtDate(d)} ${fmtTime(d)}`;
/** yyyy-MM-dd HH:mm:ss */
export const fmtFull = (d: Date) => `${fmtDateTime(d)}:${p2(d.getSeconds())}`;
