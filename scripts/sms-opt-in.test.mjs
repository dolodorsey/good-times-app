import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import handler, { smsOptInPayload, normalizeMobilePhone } from '../api/sms-opt-in.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

function mockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(key, value) { this.headers[key] = value },
    end(chunk) { this.body = chunk || '' },
  }
}
function mockRequest(body) {
  return { method: 'POST', headers: {}, socket: { remoteAddress: '203.0.113.10' }, body }
}

test('phone numbers normalize to +1 form and bad numbers are rejected', () => {
  assert.equal(normalizeMobilePhone('(404) 555-0100'), '+14045550100')
  assert.equal(normalizeMobilePhone('1-404-555-0100'), '+14045550100')
  assert.throws(() => normalizeMobilePhone('555-0100'), /valid 10-digit/)
  assert.throws(() => normalizeMobilePhone(''), /valid 10-digit/)
})

test('unchecked consent throws before any storage', () => {
  assert.throws(() => smsOptInPayload({ mobile_phone: '4045550100', sms_consent: false }), /consent box must be checked/)
  assert.throws(() => smsOptInPayload({ mobile_phone: '4045550100' }), /consent box must be checked/)
})

test('checked consent builds a complete consent record', () => {
  const now = new Date('2026-12-18T05:00:00.000Z')
  const row = smsOptInPayload({
    mobile_phone: '(404) 555-0100',
    sms_consent: true,
    source_url: 'https://thegoodtimesworldwide.com/opt-in.html',
    disclosure_version: 'gt-sms-disclosure-2026-12-15-v1',
  }, now)
  assert.equal(row.brand_key, 'good_times')
  assert.equal(row.form_type, 'sms_opt_in')
  assert.equal(row.phone, '+14045550100')
  assert.equal(row.form_data.sms_consent, true)
  assert.equal(row.form_data.consent_checked, true)
  assert.equal(row.form_data.consent_timestamp, '2026-12-18T05:00:00.000Z')
  assert.equal(row.form_data.source_url, 'https://thegoodtimesworldwide.com/opt-in.html')
  assert.equal(row.form_data.disclosure_version, 'gt-sms-disclosure-2026-12-15-v1')
  assert.equal(row.form_data.opt_out_state, 'not_opted_out')
})

test('handler refuses unchecked submissions without calling the store', async () => {
  const originalFetch = globalThis.fetch
  let fetchCalls = 0
  globalThis.fetch = async () => { fetchCalls += 1; throw new Error('must not be called') }
  try {
    const res = mockResponse()
    await handler(mockRequest({ mobile_phone: '4045550100', sms_consent: false }), res)
    assert.equal(res.statusCode, 400)
    assert.match(res.body, /consent box must be checked/)
    assert.equal(fetchCalls, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('handler stores checked consent in form_submissions and confirms', async () => {
  const originalFetch = globalThis.fetch
  let captured = null
  globalThis.fetch = async (url, options) => {
    captured = { url, options }
    return { ok: true, status: 201, text: async () => '' }
  }
  try {
    const res = mockResponse()
    await handler(mockRequest({
      mobile_phone: '(404) 555-0100',
      sms_consent: true,
      source_url: 'https://thegoodtimesworldwide.com/opt-in.html',
      disclosure_version: 'gt-sms-disclosure-2026-12-15-v1',
    }), res)
    assert.equal(res.statusCode, 201)
    assert.match(res.body, /You're opted in for event updates/)
    assert.match(captured.url, /\/rest\/v1\/form_submissions$/)
    const stored = JSON.parse(captured.options.body)
    assert.equal(stored.form_type, 'sms_opt_in')
    assert.equal(stored.phone, '+14045550100')
    assert.equal(stored.form_data.sms_consent, true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('public opt-in page carries the real form and no implied-consent claim', () => {
  const page = read('public/opt-in.html')
  assert.match(page, /Mobile phone number/)
  assert.match(page, /type="checkbox"/)
  assert.match(page, /Yes, text me Good Times event updates, reminders, weekly city picks, and offers\./)
  assert.match(page, /By checking this box, you agree that Washington Parq LLC, operating GOOD TIMES/)
  assert.match(page, /Consent is not a condition of any purchase or of using GOOD TIMES/)
  assert.match(page, /https:\/\/thegoodtimesworldwide\.com\/privacy/)
  assert.match(page, /https:\/\/thegoodtimesworldwide\.com\/terms/)
  assert.match(page, />Sign up for texts</)
  assert.match(page, /\/api\/sms-opt-in/)
  assert.ok(!/By providing your mobile number, you agree/.test(page))
})
