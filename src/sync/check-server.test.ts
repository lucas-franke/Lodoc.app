import { describe, expect, it } from 'vitest'
import { checkServerInput } from './check-server'

describe('the sync form’s checks', () => {
  it('takes a usual address and database', () => {
    expect(checkServerInput('https://192.168.1.50', 'lodoc', 'https:')).toBeNull()
    expect(checkServerInput('https://couch.example.ts.net/couchdb/', 'notes_2', 'https:')).toBeNull()
    expect(checkServerInput('http://localhost:5984', 'lodoc', 'https:')).toBeNull()
  })

  it('says what is wrong before anything is sent', () => {
    expect(checkServerInput('192.168.1.50', 'lodoc', 'https:')).toMatch(/https:\/\//)
    expect(checkServerInput('http://192.168.1.50', 'lodoc', 'https:')).toMatch(/HTTPS/)
    expect(checkServerInput('https://admin:pw@host', 'lodoc', 'https:')).toMatch(/own fields/)
    expect(checkServerInput('https://host', 'My Notes', 'https:')).toMatch(/database name/)
    expect(checkServerInput('https://host', '1notes', 'https:')).toMatch(/database name/)
  })
})
