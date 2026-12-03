import { readFile } from 'node:fs/promises'
import pg from 'pg'

if (!process.env.DATABASE_URL) {
  console.error('Defineix DATABASE_URL abans d’aplicar les migracions.')
  process.exitCode = 1
} else {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  })
  try {
    await client.connect()
    const sql = await readFile(new URL('../migrations/001_source_snapshots.sql', import.meta.url), 'utf8')
    await client.query(sql)
    console.log('Migració 001 aplicada.')
  } finally {
    await client.end()
  }
}
