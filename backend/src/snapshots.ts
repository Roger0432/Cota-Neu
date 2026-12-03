interface Snapshot<T> {
  fetchedAt: number
  data: T
}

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
    try {
      const incoming = await this.load()
      const data = this.merge(this.snapshot?.data, incoming)
      this.snapshot = { fetchedAt: now, data }
    } catch (error) {
      console.error(`Could not refresh ${this.name}:`, error instanceof Error ? error.message : 'unknown failure')
    }

    return this.snapshot
  }
}
