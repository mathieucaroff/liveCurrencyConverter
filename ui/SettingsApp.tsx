import { useEffect, useState, type ReactNode } from 'react'
import browser from 'webextension-polyfill'

import {
  DEFAULT_SETTINGS,
  type Settings,
  completeOnboarding,
  getSettings,
  updateSettings,
} from '~/lib/settings'
import { reloadPage } from '~/lib/reloadPage'
import { isConvertingOn, normalizeSite } from '~/lib/sites'
import { HomeCurrencySelect } from '~/ui/HomeCurrencySelect'
import { OnboardingDone, OnboardingPanel } from '~/ui/Onboarding'
import { SiteList } from '~/ui/SiteList'
import { SourceCurrencyList } from '~/ui/SourceCurrencyList'

type SettingsAppProps = {
  /** "onboarding" is the welcome page opened on install. */
  mode: 'popup' | 'options' | 'onboarding'
}

function Card({
  title,
  aside,
  description,
  children,
}: {
  title: string
  /** Shown in the top right corner. */
  aside?: ReactNode
  description?: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium text-stone-100">{title}</h2>
          {aside && (
            <span className="shrink-0 text-xs text-stone-400">{aside}</span>
          )}
        </div>
        {description && (
          <p className="text-sm leading-5 text-stone-400">{description}</p>
        )}
      </div>
      {children}
    </section>
  )
}

function ReloadButton({
  disabled,
  title,
  onClick,
}: {
  disabled?: boolean
  title: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className="w-full rounded-lg border border-amber-400/60 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/10 disabled:border-white/15 disabled:text-stone-500 disabled:hover:bg-transparent"
    >
      ⟳ Reload
    </button>
  )
}

function EnableToggle({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
  /** Shown under the switch, e.g. a Reload button. */
  children?: ReactNode
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <label className="flex items-start justify-between gap-4 transition">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-stone-100">
            <span aria-hidden="true" className="inline-block w-3 text-center">
              ▶
            </span>
            <span>Enable extension</span>
          </div>
          <div className="text-sm leading-5 text-stone-400">
            Go through pages dynamically to find and convert money amounts.
          </div>
        </div>

        <span className="relative mt-1 inline-flex shrink-0 items-center">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
          />
          <span className="h-6 w-11 rounded-full bg-stone-700 transition peer-checked:bg-amber-400 peer-disabled:opacity-60" />
          <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white transition peer-checked:translate-x-5" />
        </span>
      </label>
      {children}
    </div>
  )
}

export function SettingsApp({ mode }: SettingsAppProps) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [isLoading, setIsLoading] = useState(true)
  /** Enables the Reload button once the source list was changed. */
  const [sourcesChanged, setSourcesChanged] = useState(false)
  /** The `enabled` value pages were last loaded with, as far as we know. */
  const [pageEnabled, setPageEnabled] = useState<boolean | null>(null)
  /** Hostname of the active tab (popup only), when it's a web page. */
  const [currentHost, setCurrentHost] = useState<string | null>(null)
  /** Whether the site list let the page convert when it was last loaded. */
  const [pageSiteConverting, setPageSiteConverting] = useState<boolean | null>(
    null,
  )
  const sourceCount = settings.sourceCurrencies.length
  const siteConverting =
    currentHost === null ? null : isConvertingOn(currentHost, settings)

  useEffect(() => {
    let isMounted = true

    void Promise.all([
      getSettings(),
      mode === 'popup' ? getActiveTabHost() : null,
    ]).then(([nextSettings, host]) => {
      if (!isMounted) {
        return
      }

      setSettings(nextSettings)
      setPageEnabled(nextSettings.enabled)
      setCurrentHost(host)
      setPageSiteConverting(
        host === null ? null : isConvertingOn(host, nextSettings),
      )
      setIsLoading(false)
    })

    return () => {
      isMounted = false
    }
  }, [])

  async function save(patch: Partial<Settings>) {
    setSettings(await updateSettings(patch))
  }

  /** Reload the page: it then runs with all the current settings. */
  async function reload() {
    await reloadPage()
    setSourcesChanged(false)
    setPageEnabled(settings.enabled)
    setPageSiteConverting(siteConverting)
  }

  return (
    <main
      className={
        mode === 'popup'
          ? // the home currency dropdown floats over the page, so the popup
            // needs room for it while onboarding (popups max out at 600px)
            `w-[22rem] bg-stone-950 ${!isLoading && !settings.onboarded ? 'min-h-[36rem]' : ''}`
          : 'min-h-screen bg-stone-950'
      }
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(234,179,8,0.24),_transparent_40%),linear-gradient(135deg,_rgba(41,37,36,0.95),_rgba(12,10,9,1))]" />
      <section className="relative min-h-full text-stone-50">
        <div
          className={`relative mx-auto max-w-xl ${
            mode === 'popup' ? 'space-y-3 p-4' : 'space-y-4 p-6'
          }`}
        >
          <header className="space-y-2">
            <p className="text-xs font-semibold tracking-[0.3em] text-amber-300/80 uppercase">
              Live Currency Converter
            </p>
            {mode !== 'popup' && (
              <h1 className="text-2xl leading-tight font-semibold text-stone-50">
                {mode === 'onboarding' ? 'Welcome' : 'Extension settings'}
              </h1>
            )}
          </header>

          {isLoading ? null : !settings.onboarded ? (
            <OnboardingPanel
              onDone={async (homeCurrency) => {
                setSettings(await completeOnboarding(homeCurrency))
              }}
            />
          ) : mode === 'onboarding' ? (
            <OnboardingDone homeCurrency={settings.homeCurrency} />
          ) : (
            renderSettings()
          )}
        </div>
      </section>
    </main>
  )

  function renderSettings() {
    return (
      <>
        <EnableToggle
          checked={settings.enabled}
          disabled={isLoading}
          onChange={(enabled) => void save({ enabled })}
        >
          {pageEnabled !== null && settings.enabled !== pageEnabled && (
            <ReloadButton
              title={
                settings.enabled
                  ? 'Reload the page to convert its prices'
                  : 'Reload the page to remove its conversions'
              }
              onClick={() => void reload()}
            />
          )}
        </EnableToggle>

        <div
          className={`space-y-3 transition ${
            settings.enabled ? '' : 'opacity-60 grayscale'
          }`}
        >
          <Card
            title="Websites"
            description="Choose where prices are converted. A site also covers its subdomains."
          >
            <SiteList
              settings={settings}
              currentHost={currentHost}
              onChange={(patch) => void save(patch)}
              listClassName={mode === 'popup' ? 'max-h-40' : 'max-h-80'}
              reloadButton={
                siteConverting !== pageSiteConverting && (
                  <ReloadButton
                    title={
                      siteConverting
                        ? 'Reload the page to convert its prices'
                        : 'Reload the page to remove its conversions'
                    }
                    onClick={() => void reload()}
                  />
                )
              }
            />
          </Card>

          <Card
            title="Home currency"
            description="Detected prices are converted into this currency."
          >
            <HomeCurrencySelect
              value={settings.homeCurrency}
              onChange={(homeCurrency) => void save({ homeCurrency })}
            />
          </Card>

          <Card
            title="Source currencies"
            aside={`${sourceCount} active source ${
              sourceCount === 1 ? 'currency' : 'currencies'
            }`}
            description="Currencies detected in pages, in priority order: a currency higher in the list gets the symbols and names it shares with lower ones (crossed out, with the owner after the arrow)."
          >
            <ReloadButton
              disabled={!sourcesChanged}
              title={
                sourcesChanged
                  ? 'Reload the page to convert its prices with the new list'
                  : 'Change the list to enable'
              }
              onClick={() => void reload()}
            />
            <SourceCurrencyList
              codes={settings.sourceCurrencies}
              home={settings.homeCurrency}
              onChange={(sourceCurrencies) => {
                setSourcesChanged(true)
                void save({ sourceCurrencies })
              }}
              listClassName={mode === 'popup' ? 'max-h-80' : 'max-h-[32rem]'}
            />
          </Card>
        </div>
      </>
    )
  }
}

/** Hostname of the active tab, or null when it isn't a web page. */
async function getActiveTabHost(): Promise<string | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  const url = tab?.url ?? ''
  if (!/^https?:/.test(url)) return null
  return normalizeSite(url)
}
