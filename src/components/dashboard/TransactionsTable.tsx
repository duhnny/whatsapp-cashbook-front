import { CATEGORY_LABELS, type Category } from '../../lib/categories'
import { formatDate, formatSignedCurrency } from '../../lib/format'
import { useChartTheme } from '../../lib/chartTheme'
import type { AccountOption } from './AccountFilter'

export interface TransactionRow {
  id: number
  financialAccountId: number
  description: string
  amount: number
  category: Category
  createdAt: Date
}

export interface EditFormValues {
  description: string
  amount: string
  category: Category
  financialAccountId: number
}

interface TransactionsTableProps {
  rows: TransactionRow[]
  accounts: AccountOption[]
  editingId: number | null
  editForm: EditFormValues | null
  onEditFormChange: (values: EditFormValues) => void
  onEdit: (id: number) => void
  onSaveEdit: (id: number, values: EditFormValues) => void
  onCancelEdit: () => void
  onDelete: (id: number) => void
  isDeleting: number | null
}

// The table is the accessible twin of both charts: every value the charts show
// is readable here without color or hover.
export default function TransactionsTable({
  rows,
  accounts,
  editingId,
  editForm,
  onEditFormChange,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  isDeleting,
}: TransactionsTableProps) {
  const { colors } = useChartTheme()
  const accountName = (id: number) => accounts.find((account) => account.id === id)?.name ?? '—'

  if (rows.length === 0) {
    return (
      <p className="px-6 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
        No transactions in this period.
      </p>
    )
  }

  const isEditing = (id: number) => editingId === id

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-200 text-left text-xs font-medium uppercase tracking-wide text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <th scope="col" className="px-6 py-3 font-medium">
              Date
            </th>
            <th scope="col" className="px-6 py-3 font-medium">
              Description
            </th>
            <th scope="col" className="px-6 py-3 font-medium">
              Category
            </th>
            <th scope="col" className="px-6 py-3 font-medium">
              Account
            </th>
            <th scope="col" className="px-6 py-3 text-right font-medium">
              Amount
            </th>
            <th scope="col" className="px-6 py-3 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const editing = isEditing(row.id)
            const form = editForm && editingId === row.id ? editForm : null
            return (
              <tr
                key={row.id}
                className="border-b border-neutral-100 transition last:border-0 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/40"
              >
                {editing && form ? (
                  <>
                    <td className="whitespace-nowrap px-6 py-3 text-neutral-500 dark:text-neutral-400">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="px-6 py-3">
                      <input
                        value={form.description}
                        onChange={(e) =>
                          onEditFormChange({ ...form, description: e.target.value })
                        }
                        className="w-full border border-neutral-300 rounded px-2 py-1 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                        autoFocus
                      />
                    </td>
                    <td className="px-6 py-3">
                      <select
                        value={form.category}
                        onChange={(e) =>
                          onEditFormChange({ ...form, category: e.target.value as Category })
                        }
                        className="border border-neutral-300 rounded px-2 py-1 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      >
                        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                          <option key={key} value={key as Category}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-3">
                      <select
                        value={form.financialAccountId}
                        aria-label="Financial account"
                        onChange={(e) =>
                          onEditFormChange({ ...form, financialAccountId: Number(e.target.value) })
                        }
                        className="border border-neutral-300 rounded px-2 py-1 text-sm text-neutral-900 focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      >
                        {accounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-3">
                      <input
                        type="number"
                        step="0.01"
                        value={form.amount}
                        onChange={(e) => onEditFormChange({ ...form, amount: e.target.value })}
                        className="w-full border border-neutral-300 rounded px-2 py-1 text-sm text-neutral-900 text-right focus:outline-none focus:border-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-neutral-200"
                      />
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const amount = Number(form.amount)
                          if (!Number.isFinite(amount)) return
                          onSaveEdit(row.id, {
                            description: form.description,
                            amount: String(amount),
                            category: form.category,
                            financialAccountId: form.financialAccountId,
                          })
                        }}
                        disabled={isDeleting === row.id}
                        className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={onCancelEdit}
                        disabled={isDeleting === row.id}
                        className="ml-2 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      >
                        Cancel
                      </button>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="whitespace-nowrap px-6 py-3 text-neutral-500 dark:text-neutral-400">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="max-w-[40ch] truncate px-6 py-3 text-neutral-900 dark:text-neutral-100">
                      {row.description}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3">
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: colors[row.category] }}
                        />
                        <span className="text-neutral-700 dark:text-neutral-300">{CATEGORY_LABELS[row.category]}</span>
                      </span>
                    </td>
                    <td className="max-w-[24ch] truncate whitespace-nowrap px-6 py-3 text-neutral-600 dark:text-neutral-300">
                      {accountName(row.financialAccountId)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-6 py-3 text-right tabular-nums ${
                        row.amount > 0
                          ? 'font-medium text-[#006300] dark:text-[#0ca30c]'
                          : 'text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {formatSignedCurrency(row.amount)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onEdit(row.id)}
                        disabled={isDeleting === row.id}
                        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(row.id)}
                        disabled={isDeleting === row.id}
                        className="ml-2 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-800 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-900/40"
                      >
                        Delete
                      </button>
                    </td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
