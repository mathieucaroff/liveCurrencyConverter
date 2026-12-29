import { describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

import { CURRENCIES_BY_WEALTH } from './currencies'
import { createMatcher } from './matcher'
import { createConverter, findAndConvert } from './pageConverter'

/** Home EUR: ¥160 = €1, ฿36 = €1. */
function eurConverter() {
  return createConverter({
    home: 'EUR',
    matcher: createMatcher(['EUR', 'JPY', 'THB'])!,
    rates: { JPY: 160, THB: 36 },
    locale: 'en-US',
  })
}

function page(html: string) {
  const window = new Window()
  const body = window.document.body
  body.innerHTML = html
  return body as unknown as HTMLElement
}

describe('findAndConvert', () => {
  test('annotates a price split across elements, right after the amount', () => {
    const body = page('<p><span>¥</span><b>1,000</b> per night</p>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('¥1,000 (€6.25) per night')
    expect(body.querySelector('b')!.textContent).toBe('1,000 (€6.25)')
  })

  test('annotates suffix prices after the currency', () => {
    const body = page('<p>1,000 THB total</p>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('1,000 THB (€27.78) total')
  })

  test('reads a decimal comma', () => {
    const c = createConverter({
      home: 'EUR',
      matcher: createMatcher(['EUR', 'USD'])!,
      rates: { USD: 1.12 },
      locale: 'en-US',
    })
    const body = page('<p>177,96 USD</p>')
    findAndConvert(c, body)
    expect(body.textContent).toBe('177,96 USD (€158.89)')
  })

  test('matches the longest symbol before applying the list order', () => {
    // all currencies in the default order: "$" belongs to USD
    const c = createConverter({
      home: 'EUR',
      matcher: createMatcher(CURRENCIES_BY_WEALTH)!,
      rates: { USD: 1.12, AUD: 1.7 },
      locale: 'en-US',
    })
    const body = page('<p>177,96$AU or 177,96 $AU or AU$10 or $10</p>')
    findAndConvert(c, body)
    expect(body.textContent).toBe(
      '177,96$AU (€104.68) or 177,96 $AU (€104.68) or AU$10 (€5.88) or $10 (€8.93)',
    )
  })

  test('does not match a symbol glued to unknown letters', () => {
    const c = createConverter({
      home: 'EUR',
      matcher: createMatcher(['USD'])!,
      rates: { USD: 1.12 },
      locale: 'en-US',
    })
    const body = page('<p>177,96$AU</p>')
    findAndConvert(c, body)
    expect(body.textContent).toBe('177,96$AU')
  })

  test('reads an amount between two tokens once, as a prefix price', () => {
    const body = page('<p>¥1,000 THB</p>')
    const c = eurConverter()
    findAndConvert(c, body)
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 (€6.25) THB')
  })

  test('annotates every price of an element', () => {
    const body = page('<p>¥1,000 or ¥2,000</p>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('¥1,000 (€6.25) or ¥2,000 (€12.50)')
  })

  test('is idempotent', () => {
    const body = page('<p><span>¥</span><b>1,000</b> or 360 THB</p>')
    const c = eurConverter()
    findAndConvert(c, body)
    const once = body.textContent
    findAndConvert(c, body)
    findAndConvert(c, body)
    expect(body.textContent).toBe(once)
  })

  test('converts an amount that appears after the first scan', () => {
    const body = page('<p><span>¥</span><b></b></p>')
    const c = eurConverter()
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥')
    body.querySelector('b')!.textContent = '1,000'
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 (€6.25)')
  })

  test('converts again when the site rewrites an annotated node', () => {
    const body = page('<p>¥1,000</p>')
    const c = eurConverter()
    findAndConvert(c, body)
    const text = body.querySelector('p')!.firstChild as unknown as Text
    text.data = '¥2,000' // e.g. a React re-render
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥2,000 (€12.50)')
  })

  test('marks the elements it annotated', () => {
    const body = page('<p><span>¥</span><b>1,000</b></p>')
    findAndConvert(eurConverter(), body)
    expect(body.querySelector('b')!.getAttribute('data-lcc-converted')).toBe(
      'true',
    )
  })

  test('does not annotate a copy of an annotated node again', () => {
    const body = page('<p>¥1,000</p>')
    const c = eurConverter()
    findAndConvert(c, body)
    // the site replaces our text node with a copy holding the same text
    const p = body.querySelector('p')!
    const copy = p.ownerDocument.createTextNode(p.textContent!)
    p.replaceChild(copy, p.firstChild!)
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 (€6.25)')
  })

  test('does not annotate a copy of a split price again', () => {
    const body = page('<p><span>¥</span><b>1,000</b></p>')
    const c = eurConverter()
    findAndConvert(c, body)
    const b = body.querySelector('b')!
    const copy = b.ownerDocument.createTextNode(b.textContent!)
    b.replaceChild(copy, b.firstChild!)
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 (€6.25)')
  })

  describe('on a page translated by Google Translate', () => {
    /** Home HUF, as in issue #1: 1 PLN = 82.4348 HUF. */
    function hufConverter(locale = 'en-US') {
      return createConverter({
        home: 'HUF',
        matcher: createMatcher(CURRENCIES_BY_WEALTH)!,
        rates: { PLN: 1 / 82.4348, USD: 1 / 300 },
        locale,
      })
    }

    /** Replace the content of `element` the way Google Translate does. */
    function translate(element: Element, ...texts: string[]) {
      element.innerHTML = texts
        .map((text) => `<font><font>${text}</font></font>`)
        .join('')
    }

    test.each([
      ['number formatting', ['PLN 23.00 (HUF 1.896)']],
      ['non-breaking spaces', ['PLN 23.00\u00a0(HUF\u00a01,896.00)']],
      ['no space', ['PLN 23.00(HUF1,896.00)']],
      ['currency symbol', ['PLN 23.00 (1 896 Ft)']],
      ['full-width parentheses', ['PLN 23.00（HUF 1,896.00）']],
      ['annotation in its own element', ['PLN 23.00', ' (HUF 1.896)']],
      ['two prices', ['PLN 23.00 (HUF 1.896) or PLN 23.00 (HUF 1.896)']],
    ])('does not annotate again: %s', (_, texts) => {
      const body = page('<p>23,00 zł</p>')
      const c = hufConverter()
      findAndConvert(c, body)
      expect(body.textContent).toMatch(/^23,00 zł \(HUF\s1,896\.00\)$/)
      translate(body.querySelector('p')!, ...texts)
      findAndConvert(c, body)
      findAndConvert(c, body)
      expect(body.textContent).toBe(texts.join(''))
    })

    test('handles prices split across elements', () => {
      const body = page('<p><b>23,00</b> <i>zł</i></p>')
      const c = hufConverter('hu-HU')
      findAndConvert(c, body)
      translate(body.querySelector('b')!, '23.00')
      translate(body.querySelector('i')!, 'PLN (HUF 1.896)')
      findAndConvert(c, body)
      expect(body.textContent).toBe('23.00 PLN (HUF 1.896)')
    })

    test('does not read a translated annotation as a new price', () => {
      // "$" belongs to CAD here, but the annotations are formatted in USD
      const c = createConverter({
        home: 'USD',
        matcher: createMatcher(['CAD', 'USD', 'JPY'])!,
        rates: { JPY: 160, CAD: 1.4 },
        locale: 'en-US',
      })
      const body = page('<p>¥1,000</p>')
      findAndConvert(c, body)
      translate(body.querySelector('p')!, '¥1.000', '(6,25 $)')
      findAndConvert(c, body)
      expect(body.textContent).toBe('¥1.000(6,25 $)')
    })

    test('converts again when the translation dropped the annotation', () => {
      const body = page('<p>23,00 zł</p>')
      const c = hufConverter()
      findAndConvert(c, body)
      translate(body.querySelector('p')!, 'PLN 23.00')
      findAndConvert(c, body)
      findAndConvert(c, body)
      expect(body.textContent).toMatch(/^PLN 23\.00 \(HUF\s1,896\.00\)$/)
    })
  })

  test('converts a price followed by an unrelated parenthesis', () => {
    const body = page('<p>¥1,000 (€2 shipping)</p>')
    const c = eurConverter()
    findAndConvert(c, body)
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 (€6.25) (€2 shipping)')
  })

  test('annotates identical prices in the same node', () => {
    const body = page('<p>¥1,000 or ¥1,000</p>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('¥1,000 (€6.25) or ¥1,000 (€6.25)')
  })

  test('leaves home currency prices alone', () => {
    const body = page('<p>€5 and ¥160</p>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('€5 and ¥160 (€1.00)')
  })

  test('does not read its own annotation as a new price', () => {
    // "$" belongs to CAD here, but the annotations are formatted in USD ("$")
    const c = createConverter({
      home: 'USD',
      matcher: createMatcher(['CAD', 'USD', 'JPY'])!,
      rates: { JPY: 160, CAD: 1.4 },
      locale: 'en-US',
    })
    const body = page('<p>¥1,000</p>')
    findAndConvert(c, body)
    findAndConvert(c, body)
    expect(body.textContent).toBe('¥1,000 ($6.25)')
  })

  test('goes up even when one side stopped', () => {
    const body = page('<ul><li>Price: <span>¥</span></li><li>1,000</li></ul>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('Price: ¥1,000 (€6.25)')
  })

  test('skips scripts', () => {
    const body = page('<script>var price = "¥1,000"</script>')
    findAndConvert(eurConverter(), body)
    expect(body.textContent).toBe('var price = "¥1,000"')
  })
})
