import pg from 'pg'

interface Snapshot<T> {
  fetchedAt: number
  data: T
}

const databaseUrl = process.env.DATABASE_URL
const pool = databaseUrl ? new pg.Pool({
  connectionString: databaseUrl,
  max: 2,
  connectionTimeoutMillis: 2500,
  statement_timeout: 3000,
}) : undefined

pool?.on('error', () => console.error('Idle PostgreSQL connection failed'))

export class SourceCache<T> {
  private snapshot?: Snapshot<T>
  private pending?: Promise<Snapshot<T> | undefined>
  private attemptedAt = 0

  constructor(
    private readonly name: string,
    private readonly duration: number,
    private readonly load: () => Promise<T>,
    private readonly merge: (previous: T | undefined, incoming: T) => T = (_previous, incoming) => incoming,
  ) {}

  async get(): Promise<Snapshot<T> | undefined> {
    if (this.pending) return this.pending
    const now = Date.now()
    if (this.isFresh(now) || now - this.attemptedAt < 60_000) return this.snapshot
    this.pending = this.update(now)
    try {
      return await this.pending
    } finally {
      this.pending = undefined
    }
  }

  private isFresh(now: number): boolean {
    return this.snapshot !== undefined && now - this.snapshot.fetchedAt < this.duration
  }

  private async update(now: number): Promise<Snapshot<T> | undefined> {
    this.attemptedAt = now
    if (pool) {
      try {
        const { rows } = await pool.query<{ fetched_at: Date; payload: T }>(
          'SELECT fetched_at, payload FROM cotaneu.source_snapshots WHERE source = $1',
          [this.name],
        )
        const row = rows[0]
        if (row && (!this.snapshot || row.fetched_at.getTime() > this.snapshot.fetchedAt)) {
          this.snapshot = { fetchedAt: row.fetched_at.getTime(), data: row.payload }
        }
      } catch {
        console.error(`Could not read the ${this.name} snapshot from PostgreSQL`)
      }
    }

    if (this.isFresh(now)) return this.snapshot

    try {
      const incoming = await this.load()
      const data = this.merge(this.snapshot?.data, incoming)
      this.snapshot = { fetchedAt: now, data }
      if (pool) {
        try {
          await pool.query(
            `INSERT INTO cotaneu.source_snapshots (source, fetched_at, payload)
             VALUES ($1, $2, $3::jsonb)
             ON CONFLICT (source) DO UPDATE
               SET fetched_at = EXCLUDED.fetched_at, payload = EXCLUDED.payload
               WHERE source_snapshots.fetched_at < EXCLUDED.fetched_at`,
            [this.name, new Date(now), JSON.stringify(data)],
          )
        } catch {
          console.error(`Could not save the ${this.name} snapshot to PostgreSQL`)
        }
      }
    } catch (error) {
      console.error(`Could not refresh ${this.name}:`, error instanceof Error ? error.message : 'unknown failure')
    }

    return this.snapshot
  }
}
