import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth, useClerk, useUser } from '@clerk/react'

import type { GetMeResponseBody, ListFinancialAccountsResponseBody } from '@duhnny/whatsapp-cashbook-api'

import { Loading } from '../components/Loading'
import {
  createFinancialAccount,
  deleteFinancialAccount,
  getMe,
  listFinancialAccounts,
  updateFinancialAccount,
  updateMe,
} from '../lib/api'

type AccountsData = Extract<ListFinancialAccountsResponseBody, { _tag: 'ok' }>['value']
type Account = AccountsData[number]
type MeData = Extract<GetMeResponseBody, { _tag: 'ok' }>['value']

type LoadState<T> = { data?: T; loading: boolean; error: boolean }

const inputClass =
  'w-full rounded border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-800 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200'

const primaryButtonClass =
  'rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'

const secondaryButtonClass =
  'rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'

const dangerButtonClass =
  'rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-800 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-900/40'

// Each account row exposes its own state (editing, pending) so one row's
// actions never block the others. After any mutation the list is refetched so
// the page mirrors exactly what the API returns (including any shared accounts
// once the backend starts returning them).
export default function FinancialAccountsPage() {
  const { isLoaded, isSignedIn } = useUser()
  const clerk = useClerk()
  const { getToken } = useAuth()
  const navigate = useNavigate()

  const [accounts, setAccounts] = useState<LoadState<AccountsData>>({ loading: true, error: false })
  const [defaultAccountId, setDefaultAccountId] = useState<number | null>(null)
  const [nonce, setNonce] = useState(0)

  // Make-default action
  const [settingDefaultId, setSettingDefaultId] = useState<number | null>(null)
  const [defaultError, setDefaultError] = useState<string | null>(null)

  // Create form
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Edit row
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Delete confirmation dialog
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    void Promise.resolve().then(async () => {
      setAccounts((state) => ({ ...state, loading: true, error: false }))

      const token = await getToken()
      if (cancelled) {
        return
      }

      const [accountsResponse, meResponse] = await Promise.all([
        listFinancialAccounts(token),
        getMe(token),
      ])
      if (cancelled) {
        return
      }

      const authFailed = [accountsResponse, meResponse].some(
        (response) =>
          response.body._tag === 'err' &&
          (response.body.error._tag === 'Unauthenticated' || response.body.error._tag === 'MalformedJWT'),
      )
      if (authFailed) {
        await clerk.signOut()
        navigate('/sign-in')
        return
      }

      const failed = accountsResponse.body._tag === 'err' || meResponse.body._tag === 'err'
      setAccounts(
        accountsResponse.body._tag === 'ok'
          ? { data: accountsResponse.body.value, loading: false, error: failed }
          : { loading: false, error: true },
      )

      const me: MeData | null = meResponse.body._tag === 'ok' ? meResponse.body.value : null
      setDefaultAccountId(me?.defaultFinancialAccountId ?? null)
    })

    return () => {
      cancelled = true
    }
  }, [getToken, clerk, navigate, nonce])

  if (!isLoaded) {
    return <Loading />
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />
  }

  const startEdit = (account: Account) => {
    setEditingId(account.id)
    setEditName(account.name)
    setEditDescription(account.description ?? '')
    setEditError(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditError(null)
  }

  const handleCreate = async () => {
    const name = newName.trim()
    if (!name) {
      return
    }

    setCreating(true)
    setCreateError(null)
    try {
      const token = await getToken()
      const response = await createFinancialAccount(token, {
        name,
        description: newDescription.trim() || null,
      })

      if (response.body._tag === 'err') {
        setCreateError(response.body.error.message ?? 'Could not create the financial account.')
        return
      }

      setNewName('')
      setNewDescription('')
      setNonce((n) => n + 1)
    } catch {
      setCreateError('Could not create the financial account. Try again.')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveEdit = async (id: number) => {
    const name = editName.trim()
    if (!name) {
      return
    }

    setSaving(true)
    setEditError(null)
    try {
      const token = await getToken()
      const response = await updateFinancialAccount(token, {
        id,
        body: { name, description: editDescription.trim() || null },
      })

      if (response.body._tag === 'err') {
        setEditError(response.body.error.message ?? 'Could not update the financial account.')
        return
      }

      setEditingId(null)
      setNonce((n) => n + 1)
    } catch {
      setEditError('Could not update the financial account. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingAccount) {
      return
    }

    setDeletePending(true)
    setDeleteError(null)
    try {
      const token = await getToken()
      const response = await deleteFinancialAccount(token, { id: deletingAccount.id })

      if (response.body._tag === 'err') {
        setDeleteError(response.body.error.message ?? 'Could not delete the financial account.')
        return
      }

      // The backend clears the user's default when its account is deleted
      // (FK ON DELETE SET NULL); mirror that locally.
      if (deletingAccount.id === defaultAccountId) {
        setDefaultAccountId(null)
      }
      setDeletingAccount(null)
      setNonce((n) => n + 1)
    } catch {
      setDeleteError('Could not delete the financial account. Try again.')
    } finally {
      setDeletePending(false)
    }
  }

  const handleMakeDefault = async (id: number) => {
    setSettingDefaultId(id)
    setDefaultError(null)
    try {
      const token = await getToken()
      const response = await updateMe(token, { defaultFinancialAccountId: id })

      if (response.body._tag === 'err') {
        setDefaultError(response.body.error.message ?? 'Could not set the default financial account.')
        return
      }

      setDefaultAccountId(response.body.value.defaultFinancialAccountId ?? id)
    } catch {
      setDefaultError('Could not set the default financial account. Try again.')
    } finally {
      setSettingDefaultId(null)
    }
  }

  const list = accounts.data ?? []

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">Manage</p>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">
          Financial accounts
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Accounts group your transactions. Every transaction belongs to exactly one financial account.
        </p>
      </div>

      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-sm font-medium text-neutral-900 dark:text-white">New financial account</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleCreate()
          }}
          className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label
              htmlFor="new-account-name"
              className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Name
            </label>
            <input
              id="new-account-name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={50}
              required
              placeholder="e.g. Main checking account"
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="new-account-description"
              className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400"
            >
              Description <span className="font-normal">(optional)</span>
            </label>
            <input
              id="new-account-description"
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              maxLength={300}
              placeholder="e.g. Banco do Brasil day-to-day"
              className={inputClass}
            />
          </div>
          <div>
            <button type="submit" disabled={creating || !newName.trim()} className={`${primaryButtonClass} w-full`}>
              {creating ? 'Creating…' : 'Create account'}
            </button>
          </div>
        </form>
        {createError && (
          <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
            {createError}
          </p>
        )}
      </section>

      {accounts.error ? (
        <section className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/30">
          <p className="text-sm font-medium text-red-800 dark:text-red-200">
            Couldn't load your financial accounts.
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">
            Check that the API is running, then try again.
          </p>
          <button type="button" onClick={() => setNonce((n) => n + 1)} className={`${secondaryButtonClass} mt-4`}>
            Try again
          </button>
        </section>
      ) : accounts.loading && !accounts.data ? (
        <Loading />
      ) : list.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            No financial accounts yet. Create your first one above to start adding transactions.
          </p>
        </section>
      ) : (
        <section
          className={`overflow-hidden rounded-xl border border-neutral-200 bg-white transition-opacity dark:border-neutral-800 dark:bg-neutral-900 ${
            accounts.loading ? 'opacity-60' : ''
          }`}
        >
          {defaultError && (
            <p
              className="border-b border-red-200 bg-red-50 px-6 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
              role="alert"
            >
              {defaultError}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-xs font-medium uppercase tracking-wide text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <th scope="col" className="px-6 py-3 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-6 py-3 font-medium">
                    Description
                  </th>
                  <th scope="col" className="px-6 py-3 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((account) => {
                  const editing = editingId === account.id

                  return (
                    <tr
                      key={account.id}
                      className="border-b border-neutral-100 align-top last:border-0 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/40"
                    >
                      {editing ? (
                        <>
                          <td className="px-6 py-3">
                            <input
                              value={editName}
                              onChange={(event) => setEditName(event.target.value)}
                              maxLength={50}
                              aria-label="Account name"
                              className={inputClass}
                              autoFocus
                            />
                          </td>
                          <td className="px-6 py-3">
                            <input
                              value={editDescription}
                              onChange={(event) => setEditDescription(event.target.value)}
                              maxLength={300}
                              aria-label="Account description"
                              className={inputClass}
                            />
                            {editError && (
                              <p className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
                                {editError}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-6 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(account.id)}
                              disabled={saving || !editName.trim()}
                              className={primaryButtonClass}
                            >
                              {saving ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              disabled={saving}
                              className={`${secondaryButtonClass} ml-2`}
                            >
                              Cancel
                            </button>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-6 py-3 font-medium text-neutral-900 dark:text-neutral-100">
                            <span className="inline-flex flex-wrap items-center gap-2">
                              {account.name}
                              {account.id === defaultAccountId && (
                                <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200">
                                  Default
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="max-w-[50ch] truncate px-6 py-3 text-neutral-600 dark:text-neutral-300">
                            {account.description || <span className="text-neutral-400 dark:text-neutral-500">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-6 py-3 text-right">
                            <span className="inline-flex flex-wrap justify-end gap-2">
                              {account.id !== defaultAccountId && (
                                <button
                                  type="button"
                                  onClick={() => void handleMakeDefault(account.id)}
                                  disabled={settingDefaultId === account.id}
                                  className={secondaryButtonClass}
                                >
                                  {settingDefaultId === account.id ? 'Saving…' : 'Make default'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startEdit(account)}
                                className={secondaryButtonClass}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null)
                                  setDeletingAccount(account)
                                }}
                                className={dangerButtonClass}
                              >
                                Delete
                              </button>
                            </span>
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {deletingAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-neutral-900">
            <h2
              id="delete-account-title"
              className="text-base font-semibold text-neutral-900 dark:text-white"
            >
              Delete “{deletingAccount.name}”?
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
              All transactions in this financial account will be deleted. This cannot be undone.
            </p>
            {deleteError && (
              <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingAccount(null)}
                disabled={deletePending}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deletePending}
                className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-red-800 disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500"
              >
                {deletePending ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
