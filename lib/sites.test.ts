import { describe, expect, test } from 'bun:test'

import {
  isConvertingOn,
  matchingEntry,
  normalizeSite,
  siteCandidates,
} from './sites'

describe('normalizeSite', () => {
  test('accepts hostnames and URLs', () => {
    expect(normalizeSite('example.com')).toBe('example.com')
    expect(normalizeSite('  Shop.Example.COM ')).toBe('shop.example.com')
    expect(normalizeSite('https://www.example.com/path?q=1')).toBe(
      'www.example.com',
    )
    expect(normalizeSite('example.com:8080/x')).toBe('example.com')
    expect(normalizeSite('example.com.')).toBe('example.com')
    expect(normalizeSite('localhost')).toBe('localhost')
    expect(normalizeSite('192.168.1.1')).toBe('192.168.1.1')
  })

  test('converts international names to punycode', () => {
    expect(normalizeSite('bücher.de')).toBe('xn--bcher-kva.de')
  })

  test('rejects garbage', () => {
    expect(normalizeSite('')).toBeNull()
    expect(normalizeSite('   ')).toBeNull()
    expect(normalizeSite('hello world')).toBeNull()
    expect(normalizeSite('http://')).toBeNull()
  })
})

describe('siteCandidates', () => {
  test('starts from the registrable domain, never the public suffix', () => {
    expect(siteCandidates('shop.amazon.co.uk')).toEqual([
      'amazon.co.uk',
      'shop.amazon.co.uk',
    ])
    expect(siteCandidates('foo.github.io')).toEqual(['foo.github.io'])
    expect(siteCandidates('example.com')).toEqual(['example.com'])
  })

  test('skips www levels', () => {
    expect(siteCandidates('www.example.com')).toEqual(['example.com'])
    expect(siteCandidates('www.shop.example.com')).toEqual([
      'example.com',
      'shop.example.com',
    ])
  })

  test('lists every level of deep hostnames', () => {
    expect(siteCandidates('a.b.example.com')).toEqual([
      'example.com',
      'b.example.com',
      'a.b.example.com',
    ])
  })

  test('falls back to the full hostname', () => {
    expect(siteCandidates('localhost')).toEqual(['localhost'])
    expect(siteCandidates('192.168.1.1')).toEqual(['192.168.1.1'])
  })
})

describe('matchingEntry', () => {
  test('matches the domain and its subdomains only', () => {
    const entries = ['example.com']
    expect(matchingEntry('example.com', entries)).toBe('example.com')
    expect(matchingEntry('www.example.com', entries)).toBe('example.com')
    expect(matchingEntry('notexample.com', entries)).toBeNull()
    expect(matchingEntry('example.com.evil.net', entries)).toBeNull()
  })

  test('prefers the most specific entry', () => {
    expect(
      matchingEntry('a.shop.example.com', ['example.com', 'shop.example.com']),
    ).toBe('shop.example.com')
  })
})

describe('isConvertingOn', () => {
  const lists = { blockedSites: ['blocked.com'], allowedSites: ['allowed.com'] }

  test('blocklist mode converts everywhere except listed sites', () => {
    const settings = { siteMode: 'blocklist' as const, ...lists }
    expect(isConvertingOn('www.blocked.com', settings)).toBe(false)
    expect(isConvertingOn('other.com', settings)).toBe(true)
    expect(isConvertingOn('allowed.com', settings)).toBe(true)
  })

  test('allowlist mode converts only on listed sites', () => {
    const settings = { siteMode: 'allowlist' as const, ...lists }
    expect(isConvertingOn('shop.allowed.com', settings)).toBe(true)
    expect(isConvertingOn('other.com', settings)).toBe(false)
    expect(isConvertingOn('blocked.com', settings)).toBe(false)
  })
})
