import type { GetTransactionsSummaryRequestQuery } from '@duhnny/whatsapp-cashbook-api'

import { isCategory, type Category } from './categories'

export type IntervalPreset = 'this week' | 'this month' | 'past week' | 'past month'

export type DashboardFilters = {
  preset: IntervalPreset | 'custom'
  /** yyyy-mm-dd, only set when preset is 'custom' */
  start?: string
  end?: string
  categories: Category[]
  /** null = all accounts (no query param), [] = none selected, otherwise the selected ids */
  accounts: number[] | null
}

const PRESETS: ReadonlyArray<IntervalPreset> = ['this week', 'this month', 'past week', 'past month']

export function parseFilters(params: URLSearchParams): DashboardFilters {
  const when = params.get('when')
  const start = params.get('start')
  const end = params.get('end')

  const preset: IntervalPreset | 'custom' =
    start || end
      ? 'custom'
      : PRESETS.includes(when as IntervalPreset)
        ? (when as IntervalPreset)
        : 'this month'

  // Absent param = all accounts; a present-but-empty `accounts=` means none selected.
  const accounts = params.has('accounts')
    ? params.getAll('accounts').map(Number).filter((id) => Number.isInteger(id) && id > 0)
    : null

  return {
    preset,
    start: preset === 'custom' ? start ?? undefined : undefined,
    end: preset === 'custom' ? end ?? undefined : undefined,
    categories: params.getAll('categories').filter(isCategory),
    accounts,
  }
}

export function toSearchParams(filters: DashboardFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.preset === 'custom') {
    if (filters.start) params.set('start', filters.start)
    if (filters.end) params.set('end', filters.end)
  } else {
    params.set('when', filters.preset)
  }

  filters.categories.forEach((category) => params.append('categories', category))

  if (filters.accounts !== null) {
    if (filters.accounts.length === 0) {
      params.set('accounts', '')
    } else {
      filters.accounts.forEach((id) => params.append('accounts', String(id)))
    }
  }

  return params
}

export function toApiQuery(filters: DashboardFilters): GetTransactionsSummaryRequestQuery {
  const query: GetTransactionsSummaryRequestQuery = {}

  if (filters.categories.length > 0) {
    query.categories = filters.categories
  }

  if (filters.accounts !== null) {
    // qs cannot encode an empty array, so the contract models "none selected"
    // as the literal 'none' (distinct from omitting the param = all accounts).
    query.financialAccounts = filters.accounts.length === 0 ? 'none' : filters.accounts
  }

  if (filters.preset === 'custom') {
    query.dates = {
      kind: 'between',
      start: filters.start ? new Date(`${filters.start}T00:00:00`) : undefined,
      end: filters.end ? new Date(`${filters.end}T23:59:59.999`) : undefined,
    }
  } else {
    query.dates = { kind: 'relative', when: filters.preset }
  }

  return query
}

export function intervalLabel(filters: DashboardFilters): string {
  switch (filters.preset) {
    case 'custom':
      return filters.start || filters.end ? 'Custom range' : 'All time'
    case 'this week':
      return 'This week'
    case 'this month':
      return 'This month'
    case 'past week':
      return 'Past week'
    case 'past month':
      return 'Past month'
  }
}
