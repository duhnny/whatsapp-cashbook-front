import { useEffect, useRef, useState } from 'react'

export interface AccountOption {
  id: number
  name: string
}

interface AccountFilterProps {
  accounts: AccountOption[]
  /** null = all accounts (query param omitted), [] = none selected, otherwise the selected ids */
  selected: number[] | null
  onChange: (selected: number[] | null) => void
}

// Power-BI-style multi-select: one "All accounts" row (null = no filter) and a
// checkbox per account. Unchecking every account is a valid state ([] = query
// for no accounts) and is distinct from "All accounts".
export default function AccountFilter({ accounts, selected, onChange }: AccountFilterProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const allIds = accounts.map((account) => account.id)
  const effective = selected === null ? allIds : selected

  const label =
    selected === null
      ? 'All accounts'
      : effective.length === 0
        ? 'No accounts'
        : effective.length === 1
          ? (accounts.find((account) => account.id === effective[0])?.name ?? '1 account')
          : `${effective.length} accounts`

  const toggle = (id: number) => {
    const next = effective.includes(id) ? effective.filter((item) => item !== id) : [...effective, id]
    onChange(next.length === allIds.length ? null : next)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        disabled={accounts.length === 0}
        className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        <span className="text-neutral-500 dark:text-neutral-400">Accounts:</span>
        <span className="max-w-36 truncate font-medium">{label}</span>
        <span aria-hidden="true" className="text-neutral-500 dark:text-neutral-400">
          ▾
        </span>
      </button>

      {open && (
        <div className="absolute left-0 z-20 mt-1 w-64 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
          <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm font-medium text-neutral-900 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-800">
            <input
              type="checkbox"
              checked={selected === null}
              onChange={() => onChange(null)}
              className="h-4 w-4 accent-neutral-900 dark:accent-neutral-100"
            />
            All accounts
          </label>
          <div className="my-1 h-px bg-neutral-200 dark:bg-neutral-700" aria-hidden="true" />
          <div className="max-h-64 overflow-y-auto">
            {accounts.map((account) => (
              <label
                key={account.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <input
                  type="checkbox"
                  checked={effective.includes(account.id)}
                  onChange={() => toggle(account.id)}
                  className="h-4 w-4 shrink-0 accent-neutral-900 dark:accent-neutral-100"
                />
                <span className="truncate">{account.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
