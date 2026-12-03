// Currency is hard-coded to BRL: the amounts come from a Brazilian bank-account
// ledger. Swap the currency code here if that ever changes.

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'BRL' })
const signedCurrency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'BRL',
  signDisplay: 'exceptZero',
})
const compactCurrency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const wholeCurrency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
})
const date = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })

export const formatCurrency = (value: number) => currency.format(value)
export const formatWholeCurrency = (value: number) => wholeCurrency.format(value)
export const formatSignedCurrency = (value: number) => signedCurrency.format(value)
export const formatCompactCurrency = (value: number) => compactCurrency.format(value)
export const formatDate = (value: string | Date) => date.format(new Date(value))
export const formatMonth = (value: Date) => month.format(value)
export const formatMonthWithYear = (value: Date) =>
  `${month.format(value)} ’${String(value.getUTCFullYear()).slice(2)}`

// Formats a Date as YYYY-MM-DDTHH:MM in local time, which is what
// <input type="datetime-local"> expects (not UTC, which toISOString() returns).
export const formatDateTimeLocal = (value: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`
}

// Appends the local timezone offset to a datetime-local string so the backend
// can infer the timezone (e.g. 2026-12-03T00:27:00-03:00 instead of a naive
// 2026-12-03T00:27 that looks like UTC).
export const formatDateTimeWithOffset = (localDateTime: string): string => {
  const [datePart, timePart] = localDateTime.split('T')
  const [hours, minutes] = timePart.split(':')

  // Build a Date in local time so getTimezoneOffset() reflects the user's zone.
  const date = new Date(`${datePart}T${hours}:${minutes}:00`)
  const offsetMinutes = -date.getTimezoneOffset()
  const offsetSign = offsetMinutes >= 0 ? '+' : '-'
  const offsetAbs = Math.abs(offsetMinutes)
  const offsetHours = Math.floor(offsetAbs / 60)
  const offsetMins = offsetAbs % 60

  return `${datePart}T${hours}:${minutes}:00${offsetSign}${String(offsetHours).padStart(2, '0')}:${String(offsetMins).padStart(2, '0')}`
}
