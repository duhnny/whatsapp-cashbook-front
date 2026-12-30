import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth, useClerk, useUser } from '@clerk/react'

import type {
  CreateTransactionRequestBody,
  GetMeResponseBody,
  GetTransactionsSummaryResponseBody,
  ListFinancialAccountsResponseBody,
  ListTransactionsResponseBody,
  UpdateTransactionRequestBody,
} from '@duhnny/whatsapp-cashbook-api'

import { Loading } from '../components/Loading'
import FilterBar from '../components/dashboard/FilterBar'
import CategoryDonut, { type DonutSlice } from '../components/dashboard/CategoryDonut'
import MonthlySpendChart, { type MonthRow } from '../components/dashboard/MonthlySpendChart'
import TransactionsTable, {
  type EditFormValues,
  type TransactionRow,
} from '../components/dashboard/TransactionsTable'
import {
  createTransaction,
  deleteTransaction,
  getMe,
  getTransactionsSummary,
  listFinancialAccounts,
  listTransactions,
  updateTransaction,
} from '../lib/api'
import { CATEGORY_LABELS, type Category } from '../lib/categories'
import { formatCompactCurrency, formatCurrency, formatDateTimeLocal, formatDateTimeWithOffset } from '../lib/format'
import { intervalLabel, parseFilters, toApiQuery, toSearchParams } from '../lib/filters'

type SummaryData = Extract<GetTransactionsSummaryResponseBody, { _tag: 'ok' }>['value']
type TransactionsData = Extract<ListTransactionsResponseBody, { _tag: 'ok' }>['value']
type AccountsData = Extract<ListFinancialAccountsResponseBody, { _tag: 'ok' }>['value']
type MeData = Extract<GetMeResponseBody, { _tag: 'ok' }>['value']

type LoadState<T> = { data?: T; loading: boolean; error: boolean }

// The donut keeps 6 slices; the tail folds into "Everything else" so part-to-whole
// stays glanceable. The fold bucket is display-only: chips carry the filter.
const FOLD_AFTER = 6

export default function DashboardPage() {
  const { isLoaded, isSignedIn, user } = useUser()
  const clerk = useClerk()
  const { getToken } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => parseFilters(searchParams), [searchParams])

  const [summary, setSummary] = useState<LoadState<SummaryData>>({ loading: true, error: false })
  const [transactions, setTransactions] = useState<LoadState<TransactionsData>>({ loading: true, error: false })
  const [accounts, setAccounts] = useState<LoadState<AccountsData>>({ loading: true, error: false })
  const [me, setMe] = useState<LoadState<MeData>>({ loading: true, error: false })
  const [nonce, setNonce] = useState(0)

  // Create transaction form
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [createForm, setCreateForm] = useState<{
    description: string
    amount: string
    category: Category
    timestamp: string
    financialAccountId: number | null
  }>(() => ({
    description: '',
    amount: '',
    category: 'groceries',
    timestamp: formatDateTimeLocal(),
    financialAccountId: null,
  }))
  const [creating, setCreating] = useState(false)

  // Edit transaction
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editForm, setEditForm] = useState<EditFormValues | null>(null)

  // Delete transaction
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    void Promise.resolve().then(async () => {
      setSummary((state) => ({ ...state, loading: true, error: false }))
      setTransactions((state) => ({ ...state, loading: true, error: false }))
      setAccounts((state) => ({ ...state, loading: true, error: false }))
      setMe((state) => ({ ...state, loading: true, error: false }))

      const token = await getToken()
      if (cancelled) {
        return
      }

      const query = toApiQuery(filters)
      const [summaryResponse, listResponse, accountsResponse, meResponse] = await Promise.all([
        getTransactionsSummary(token, query),
        listTransactions(token, query),
        listFinancialAccounts(token),
        getMe(token),
      ])

      if (cancelled) {
        return
      }

      const authFailed = [summaryResponse, listResponse, accountsResponse, meResponse].some(
        (response) =>
          response.body._tag === 'err' &&
          (response.body.error._tag === 'Unauthenticated' || response.body.error._tag === 'MalformedJWT'),
      )
      if (authFailed) {
        await clerk.signOut()
        navigate('/sign-in')
        return
      }

      // Drop account ids from the URL that no longer exist (deleted accounts),
      // otherwise the backend would answer Forbidden for the stale filter.
      if (accountsResponse.body._tag === 'ok' && filters.accounts !== null) {
        const validIds = new Set(accountsResponse.body.value.map((account) => account.id))
        const pruned = filters.accounts.filter((id) => validIds.has(id))
        if (pruned.length !== filters.accounts.length) {
          setSearchParams(toSearchParams({ ...filters, accounts: pruned }), { replace: true })
          return
        }
      }

      setSummary(
        summaryResponse.body._tag === 'err'
          ? { loading: false, error: true }
          : { data: summaryResponse.body.value, loading: false, error: false },
      )
      setTransactions(
        listResponse.body._tag === 'err'
          ? { loading: false, error: true }
          : { data: listResponse.body.value, loading: false, error: false },
      )
      setAccounts(
        accountsResponse.body._tag === 'err'
          ? { loading: false, error: true }
          : { data: accountsResponse.body.value, loading: false, error: false },
      )
      setMe(
        meResponse.body._tag === 'err'
          ? { loading: false, error: true }
          : { data: meResponse.body.value, loading: false, error: false },
      )
    })

    return () => {
      cancelled = true
    }
  }, [filters, getToken, clerk, navigate, nonce, setSearchParams])

  const toggleCategory = (category: Category) => {
    const categories = filters.categories.includes(category)
      ? filters.categories.filter((item) => item !== category)
      : [...filters.categories, category]
    setSearchParams(toSearchParams({ ...filters, categories }))
  }

  const accountList = useMemo(() => accounts.data ?? [], [accounts.data])
  // A single selected account in the filter is the most likely target; next
  // comes the user's default account (if it still exists), then the first one.
  const defaultCreateAccountId =
    filters.accounts !== null && filters.accounts.length === 1
      ? filters.accounts[0]
      : (accountList.find((account) => account.id === me.data?.defaultFinancialAccountId)?.id ??
        accountList[0]?.id ??
        null)
  const selectedCreateAccountId = createForm.financialAccountId ?? defaultCreateAccountId

  const handleCreateTransaction = async () => {
    const amount = Number(createForm.amount)
    const financialAccountId = selectedCreateAccountId
    if (!createForm.description.trim() || !Number.isFinite(amount) || financialAccountId === null) {
      return
    }

    setCreating(true)
    try {
      const token = await getToken()
      const body: CreateTransactionRequestBody = {
        financialAccountId,
        description: createForm.description.trim(),
        amount,
        category: createForm.category,
        timestamp: formatDateTimeWithOffset(createForm.timestamp),
      }
      const { status, body: response } = await createTransaction(token, body)

      if (status === 200 && response._tag === 'ok') {
        setCreateForm({
          description: '',
          amount: '',
          category: 'groceries',
          timestamp: formatDateTimeLocal(),
          financialAccountId: null,
        })
        setShowCreateForm(false)
        setNonce((n) => n + 1)
      }
    } catch {
      // Error handled by the API layer; UI stays as-is so the user can retry.
    } finally {
      setCreating(false)
    }
  }

  const handleEdit = (id: number) => {
    const row = tableRows.find((r) => r.id === id)
    if (row) {
      setEditForm({
        description: row.description,
        amount: String(row.amount),
        category: row.category,
        financialAccountId: row.financialAccountId,
      })
    }
    setEditingId(id)
  }

  const handleSaveEdit = async (id: number, values: EditFormValues) => {
    const amount = Number(values.amount)
    if (!Number.isFinite(amount)) {
      return
    }

    try {
      const token = await getToken()
      const body: UpdateTransactionRequestBody = {
        description: values.description.trim(),
        amount,
        category: values.category,
        financialAccountId: values.financialAccountId,
      }
      const { status } = await updateTransaction(token, { id, body })

      if (status === 200) {
        setEditingId(null)
        setEditForm(null)
        setNonce((n) => n + 1)
      }
    } catch {
      // Stay in edit mode so the user can fix and retry.
    }
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditForm(null)
  }

  const handleDeleteTransaction = async (id: number) => {
    if (!window.confirm('Delete this transaction?')) {
      return
    }

    setDeletingId(id)
    try {
      const token = await getToken()
      const { status } = await deleteTransaction(token, { id })

      if (status === 200) {
        setNonce((n) => n + 1)
      }
    } catch {
      // Stay as-is so the user can retry.
    } finally {
      setDeletingId(null)
    }
  }

  const spentByPeriod = useMemo(
    () => (summary.data ? summary.data.spendByCategory.reduce((sum, entry) => sum + entry.total, 0) : 0),
    [summary.data],
  )

  const topCategory = useMemo(
    () =>
      summary.data && summary.data.spendByCategory.length > 0
        ? summary.data.spendByCategory.reduce((a, b) => (b.total > a.total ? b : a))
        : undefined,
    [summary.data],
  )

  const donutSlices: DonutSlice[] = useMemo(() => {
    if (!summary.data) {
      return []
    }
    const sorted = [...summary.data.spendByCategory].sort((a, b) => b.total - a.total)
    const slices: DonutSlice[] = sorted.slice(0, FOLD_AFTER).map((entry) => ({
      category: entry.category,
      label: CATEGORY_LABELS[entry.category],
      total: entry.total,
    }))
    const tail = sorted.slice(FOLD_AFTER)
    if (tail.length > 0) {
      slices.push({
        category: 'everything_else',
        label: 'Everything else',
        total: tail.reduce((sum, entry) => sum + entry.total, 0),
      })
    }
    return slices
  }, [summary.data])

  const monthRows: MonthRow[] = useMemo(
    () =>
      summary.data
        ? summary.data.spendByMonth.map((entry) => ({ month: new Date(entry.month), total: entry.total }))
        : [],
    [summary.data],
  )

  const tableRows: TransactionRow[] = useMemo(
    () => [...(transactions.data ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [transactions.data],
  )

  const selectedAccounts = filters.accounts
  let balanceSubtitle = 'All time, all financial accounts'
  if (selectedAccounts !== null) {
    if (selectedAccounts.length === 0) {
      balanceSubtitle = 'No financial accounts selected'
    } else if (selectedAccounts.length === 1) {
      const account = accountList.find((item) => item.id === selectedAccounts[0])
      balanceSubtitle = `All time, ${account?.name ?? '1 financial account'}`
    } else {
      balanceSubtitle = `All time, ${selectedAccounts.length} financial accounts`
    }
  }

  if (!isLoaded) {
    return <Loading />
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />
  }

  if (summary.loading && !summary.data) {
    return <Loading />
  }

  const failed = summary.error || transactions.error
  const pending = summary.loading || transactions.loading

  return (
    <div className="space-y-6">
        <div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">Dashboard</p>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Hi, {user?.firstName ?? 'there'}
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Your cashbook at a glance.</p>
        </div>

        {accounts.data && accounts.data.length === 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            You don't have a financial account yet.{' '}
            <Link to="/financial-accounts" className="font-medium underline underline-offset-2">
              Create one
            </Link>{' '}
            to start adding transactions.
          </section>
        )}

        <FilterBar
          filters={filters}
          accounts={accountList}
          onChange={(next) => setSearchParams(toSearchParams(next))}
        />

        {failed ? (
          <ErrorCard onRetry={() => setNonce((value) => value + 1)} />
        ) : (
          <div className={`space-y-6 transition-opacity ${pending ? 'opacity-60' : ''}`}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900 sm:col-span-2">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                  Current balance
                </p>
                <p className="mt-2 text-5xl font-semibold tracking-tight text-neutral-900 dark:text-white">
                  {formatCurrency(summary.data?.balance ?? 0)}
                </p>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{balanceSubtitle}</p>
              </section>
              <StatTile label="Spent" value={formatCompactCurrency(spentByPeriod)} sub={intervalLabel(filters)} />
              <StatTile
                label="Transactions"
                value={String(transactions.data?.length ?? 0)}
                sub={intervalLabel(filters)}
              />
              <StatTile
                label="Top category"
                value={topCategory ? CATEGORY_LABELS[topCategory.category] : '—'}
                sub={topCategory ? formatCurrency(topCategory.total) : 'No expenses'}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900 lg:col-span-2">
                <h3 className="text-sm font-medium text-neutral-900 dark:text-white">Spend by category</h3>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Expenses only, {intervalLabel(filters).toLowerCase()}. Click a slice to toggle the category
                  filter.
                </p>
                <div className="mt-4">
                  <CategoryDonut
                    slices={donutSlices}
                    activeCategories={filters.categories}
                    onToggle={toggleCategory}
                  />
                </div>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900 lg:col-span-3">
                <h3 className="text-sm font-medium text-neutral-900 dark:text-white">Spent per month</h3>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Every month for the selected accounts, regardless of the period filter.
                </p>
                <div className="mt-4">
                  <MonthlySpendChart rows={monthRows} />
                </div>
              </section>
            </div>

            <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
              <div className="border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-medium text-neutral-900 dark:text-white">Transactions</h3>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {transactions.data?.length ?? 0} in {intervalLabel(filters).toLowerCase()} · newest first
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm((prev) => !prev)}
                    disabled={accountList.length === 0}
                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    {showCreateForm ? 'Hide form' : 'New transaction'}
                  </button>
                </div>
              </div>

              {showCreateForm && (
                <div className="border-t border-neutral-200 px-6 py-4 dark:border-neutral-800">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void handleCreateTransaction()
                    }}
                    className="grid gap-3 sm:grid-cols-4 items-end"
                  >
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                        Description
                      </label>
                      <input
                        name="description"
                        value={createForm.description}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="e.g. Mercado Central"
                        className="w-full border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                        Amount (R$)
                      </label>
                      <input
                        name="amount"
                        type="number"
                        step="0.01"
                        value={createForm.amount}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, amount: e.target.value }))}
                        placeholder="0.00"
                        className="w-full border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-900 text-right focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                        Category
                      </label>
                      <select
                        name="category"
                        value={createForm.category}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, category: e.target.value as Category }))}
                        className="w-full border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      >
                        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                          <option key={key} value={key as Category}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                        Financial account
                      </label>
                      <select
                        name="financialAccountId"
                        value={selectedCreateAccountId ?? ''}
                        onChange={(e) =>
                          setCreateForm((prev) => ({ ...prev, financialAccountId: Number(e.target.value) }))
                        }
                        required
                        className="w-full border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      >
                        {accountList.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                        Date &amp; time
                      </label>
                      <input
                        name="timestamp"
                        type="datetime-local"
                        value={createForm.timestamp}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, timestamp: e.target.value }))}
                        className="w-full border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-1">
                      <button
                        type="submit"
                        disabled={creating}
                        className="w-full rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                      >
                        {creating ? 'Creating…' : 'Add transaction'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <TransactionsTable
                rows={tableRows}
                accounts={accountList}
                editingId={editingId}
                editForm={editForm}
                onEditFormChange={setEditForm}
                onEdit={handleEdit}
                onSaveEdit={handleSaveEdit}
                onCancelEdit={handleCancelEdit}
                onDelete={handleDeleteTransaction}
                isDeleting={deletingId}
              />
            </section>
          </div>
        )}
    </div>
  )
}

function StatTile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{label}</p>
      <p className="mt-2 truncate text-2xl font-semibold text-neutral-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{sub}</p>
    </section>
  )
}

function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/30">
      <p className="text-sm font-medium text-red-800 dark:text-red-200">Couldn't load the dashboard.</p>
      <p className="mt-1 text-sm text-red-700 dark:text-red-300">Check that the API is running, then try again.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-800 transition hover:bg-red-100 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-900/40"
      >
        Try again
      </button>
    </section>
  )
}
