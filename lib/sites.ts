import { getDomain } from 'tldts'

import type { Settings } from './settings'

export type SiteMode = 'blocklist' | 'allowlist'

const HOSTNAME = /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])$/

/**
 * Turn what the user typed (a hostname or a URL) into a lowercase, punycode
 * hostname, or null when it isn't one.
 */
export function normalizeSite(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  let hostname: string
  try {
    hostname = new URL(trimmed.includes('://') ? trimmed : `http://${trimmed}`)
      .hostname
  } catch {
    return null
  }

  hostname = hostname.toLowerCase().replace(/\.$/, '')
  return HOSTNAME.test(hostname) ? hostname : null
}

/**
 * The entries the user may add for a hostname, shortest first: the
 * registrable domain (`amazon.co.uk`, never the public suffix `co.uk`), then
 * each longer suffix up to the full hostname. A `www.` level is skipped, since
 * the entry below it already covers it. An entry covers its subdomains too.
 */
export function siteCandidates(hostname: string): string[] {
  const host = normalizeSite(hostname)
  if (!host) return []

  const domain = getDomain(host, { allowPrivateDomains: true })
  if (!domain || domain === host) return [host]

  const extraLabels = host.slice(0, -domain.length - 1).split('.')
  const candidates = [domain]
  let current = domain
  for (let i = extraLabels.length - 1; i >= 0; i--) {
    current = `${extraLabels[i]}.${current}`
    if (extraLabels[i] !== 'www') candidates.push(current)
  }
  return candidates
}

/** The most specific entry covering the hostname (itself or a parent domain). */
export function matchingEntry(
  hostname: string,
  entries: readonly string[],
): string | null {
  const host = normalizeSite(hostname) ?? hostname
  let best: string | null = null
  for (const entry of entries) {
    if (host === entry || host.endsWith(`.${entry}`)) {
      if (!best || entry.length > best.length) best = entry
    }
  }
  return best
}

type SiteSettings = Pick<Settings, 'siteMode' | 'blockedSites' | 'allowedSites'>

/** The list the current mode uses. */
export function activeSites(settings: SiteSettings): string[] {
  return settings.siteMode === 'blocklist'
    ? settings.blockedSites
    : settings.allowedSites
}

/** A settings patch replacing the list the current mode uses. */
export function activeSitesPatch(
  settings: SiteSettings,
  sites: string[],
): Partial<Settings> {
  return settings.siteMode === 'blocklist'
    ? { blockedSites: sites }
    : { allowedSites: sites }
}

/** Whether prices should be converted on this hostname. */
export function isConvertingOn(
  hostname: string,
  settings: SiteSettings,
): boolean {
  const match = matchingEntry(hostname, activeSites(settings))
  return settings.siteMode === 'blocklist' ? match === null : match !== null
}
