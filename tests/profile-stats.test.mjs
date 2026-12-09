import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/migrations/20261208010000_profile_stats.sql', import.meta.url), 'utf8')
const tracker = readFileSync(new URL('../src/components/profile/ProfileEventTracker.tsx', import.meta.url), 'utf8')

test('profile events are write-only through a checked RPC and readable only as the owner\'s own totals', () => {
    assert.match(sql, /revoke all on public\.profile_events from public, anon, authenticated/)
    assert.match(sql, /auth\.uid\(\) = p_profile_user_id then return/)
    assert.match(sql, /from public\.links where id = p_link_id and user_id = p_profile_user_id/)
    assert.match(sql, /profile_user_id = auth\.uid\(\)/)
    assert.doesNotMatch(sql, /\b(?:ip|user_agent|visitor)\b\s+(?:text|inet)/i)
})

test('the tracker counts one view per session and never blocks the page', () => {
    assert.match(tracker, /sessionStorage/)
    assert.match(tracker, /\.then\(\(\) => undefined, \(\) => undefined\)/)
})
