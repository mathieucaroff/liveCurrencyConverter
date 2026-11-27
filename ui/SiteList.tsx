import { useState, type ReactNode } from 'react'

import type { Settings } from '~/lib/settings'
import {
  activeSites,
  activeSitesPatch,
  matchingEntry,
  normalizeSite,
  siteCandidates,
  type SiteMode,
} from '~/lib/sites'

type SiteListProps = {
  settings: Settings
  /** Hostname of the page the popup was opened on, if it's a web page. */
  currentHost: string | null
  onChange: (patch: Partial<Settings>) => void
  /** Shown under the current site, e.g. a Reload button. */
  reloadButton?: ReactNode
  /** Tailwind max-height class of the scrolling list. */
  listClassName: string
}

const MODES: { value: SiteMode; label: string }[] = [
  { value: 'blocklist', label: 'All sites except…' },
  { value: 'allowlist', label: 'Only these sites…' },
]

function ModeSelector({
  value,
  onChange,
}: {
  value: SiteMode
  onChange: (mode: SiteMode) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Where to convert prices"
      className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/20 p-1"
    >
      {MODES.map((mode) => (
        <button
          key={mode.value}
          type="button"
          role="radio"
          aria-checked={value === mode.value}
          onClick={() => onChange(mode.value)}
          className={`rounded-md px-2 py-1 text-xs font-medium transition ${
            value === mode.value
              ? 'bg-amber-400 text-stone-950'
              : 'text-stone-300 hover:bg-white/5'
          }`}
        >
          {mode.label}
        </button>
      ))}
    </div>
  )
}

function CurrentSite({
  host,
  settings,
  sites,
  onSitesChange,
  children,
}: {
  host: string
  settings: Settings
  sites: string[]
  onSitesChange: (sites: string[]) => void
  children?: ReactNode
}) {
  const match = matchingEntry(host, sites)
  const isBlocklist = settings.siteMode === 'blocklist'
  const converting = isBlocklist ? match === null : match !== null
  const candidates = siteCandidates(host)

  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="text-sm text-stone-300">
        <span
          aria-hidden="true"
          className={`mr-1.5 inline-block h-2 w-2 rounded-full ${
            converting ? 'bg-emerald-400' : 'bg-stone-500'
          }`}
        />
        {converting ? 'Converting on ' : 'Not converting on '}
        <span className="font-mono text-stone-100">{host}</span>
        {match && match !== host && (
          <span className="text-stone-400">
            {' '}
            (listed as <span className="font-mono">{match}</span>)
          </span>
        )}
      </p>

      {match ? (
        <button
          type="button"
          onClick={() => onSitesChange(sites.filter((site) => site !== match))}
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-stone-200 transition hover:bg-white/10"
        >
          Remove <span className="font-mono">{match}</span> from the list
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-stone-400">
            {isBlocklist ? 'Disable on:' : 'Enable on:'}
          </span>
          {candidates.map((candidate, index) => (
            <button
              key={candidate}
              type="button"
              title={`${isBlocklist ? 'Disable' : 'Enable'} on ${candidate} and its subdomains`}
              onClick={() => onSitesChange([...sites, candidate])}
              className={`rounded-md px-2 py-0.5 font-mono text-xs transition ${
                index === 0
                  ? 'border border-amber-400/60 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25'
                  : 'border border-white/15 text-stone-300 hover:bg-white/10'
              }`}
            >
              {candidate}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  )
}

function AddSiteForm({
  sites,
  onAdd,
}: {
  sites: string[]
  onAdd: (site: string) => void
}) {
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault()
        const site = normalizeSite(input)
        if (!site) {
          setError('Enter a website, like example.com')
          return
        }
        if (!sites.includes(site)) onAdd(site)
        setInput('')
        setError(null)
      }}
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          placeholder="example.com"
          aria-label="Website to add"
          onChange={(event) => {
            setInput(event.target.value)
            setError(null)
          }}
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 font-mono text-xs text-stone-100 placeholder:text-stone-600 focus:border-amber-400/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="rounded-lg border border-amber-400/60 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/10 disabled:border-white/15 disabled:text-stone-500 disabled:hover:bg-transparent"
        >
          Add
        </button>
      </div>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </form>
  )
}

export function SiteList({
  settings,
  currentHost,
  onChange,
  reloadButton,
  listClassName,
}: SiteListProps) {
  const sites = activeSites(settings)
  const setSites = (next: string[]) =>
    onChange(activeSitesPatch(settings, next))

  return (
    <div className="space-y-3">
      <ModeSelector
        value={settings.siteMode}
        onChange={(siteMode) => onChange({ siteMode })}
      />

      {currentHost && (
        <CurrentSite
          host={currentHost}
          settings={settings}
          sites={sites}
          onSitesChange={setSites}
        >
          {reloadButton}
        </CurrentSite>
      )}

      {sites.length === 0 ? (
        <p className="text-xs text-stone-400">
          {settings.siteMode === 'blocklist'
            ? 'No sites yet: prices are converted everywhere.'
            : 'No sites yet: nothing is converted until you add one.'}
        </p>
      ) : (
        <ul
          className={`divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-black/20 ${listClassName}`}
        >
          {sites.map((site) => (
            <li
              key={site}
              className="flex items-center justify-between gap-2 px-3 py-1.5"
            >
              <span className="truncate font-mono text-xs text-stone-200">
                {site}
              </span>
              <button
                type="button"
                aria-label={`Remove ${site}`}
                title={`Remove ${site}`}
                onClick={() =>
                  setSites(sites.filter((other) => other !== site))
                }
                className="shrink-0 rounded px-1.5 text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <AddSiteForm sites={sites} onAdd={(site) => setSites([...sites, site])} />
    </div>
  )
}
