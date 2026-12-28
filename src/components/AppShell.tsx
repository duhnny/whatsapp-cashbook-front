import { NavLink, Outlet } from 'react-router-dom'
import { useClerk } from '@clerk/react'

import { clearOnboarding } from '../lib/onboarding'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
  }`

const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2 py-1 text-xs font-medium transition ${
    isActive
      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
  }`

// Shared chrome for the verified pages: sidebar with every top-level page plus
// the sign-out action. Collapses to a compact top bar on phones.
export default function AppShell() {
  const clerk = useClerk()

  const handleSignOut = async () => {
    clearOnboarding()
    await clerk.signOut()
  }

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950 sm:flex-row">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 sm:hidden">
        <span className="text-sm font-semibold text-neutral-900 dark:text-white">WhatsApp Cashbook</span>
        <nav className="flex items-center gap-1" aria-label="Main navigation">
          <NavLink to="/dashboard" className={mobileLinkClass}>
            Dashboard
          </NavLink>
          <NavLink to="/financial-accounts" className={mobileLinkClass}>
            Financial accounts
          </NavLink>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Sign out
          </button>
        </nav>
      </header>

      <aside className="hidden h-full w-56 shrink-0 flex-col border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 sm:flex">
        <div className="px-5 py-5 text-base font-semibold text-neutral-900 dark:text-white">
          WhatsApp Cashbook
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
          <NavLink to="/dashboard" className={navLinkClass}>
            Dashboard
          </NavLink>
          <NavLink to="/financial-accounts" className={navLinkClass}>
            Financial accounts
          </NavLink>
        </nav>
        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl p-4 sm:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
