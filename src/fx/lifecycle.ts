/**
 * Lifetimes and budgets for battlefield effects. Pure logic with no rendering, so it can be tested in Node.
 *
 * Every item has a kind, the tick it was born on, and a lifetime in ticks. Each kind has a maximum number
 * alive; when a new item would exceed it, the oldest item of that kind is removed first. A global maximum
 * applies on top of the per-kind limits. Expired items are removed by `prune`, so nothing is left behind.
 */

export interface Timed {
  readonly kind: string;
  readonly born: number;
  readonly ttl: number;
}

export interface KindBudget {
  /** Most items of this kind alive at once. */
  max: number;
}

export class Lifecycle<T extends Timed> {
  private items: T[] = [];
  /** Items removed early to stay inside a budget. Read by tests and stats. */
  evicted = 0;

  constructor(
    private readonly budgets: Readonly<Record<string, KindBudget>>,
    private readonly total: number,
  ) {}

  /** Adds an item. Returns false if the kind is unknown. Makes room by evicting the oldest where needed. */
  add(item: T): boolean {
    const budget = this.budgets[item.kind];
    if (!budget) return false;
    let same = this.items.filter((i) => i.kind === item.kind).length;
    while (same >= budget.max) {
      this.removeOldest((i) => i.kind === item.kind);
      same--;
    }
    while (this.items.length >= this.total) this.removeOldest(() => true);
    this.items.push(item);
    return true;
  }

  /** Removes everything whose lifetime has run out at tick `now`. */
  prune(now: number): void {
    this.items = this.items.filter((i) => now - i.born < i.ttl);
  }

  /** Items still alive, in birth order. The array is a copy, so callers may iterate freely. */
  get all(): readonly T[] {
    return [...this.items];
  }

  countOf(kind: string): number {
    let n = 0;
    for (const i of this.items) if (i.kind === kind) n++;
    return n;
  }

  get count(): number {
    return this.items.length;
  }

  clear(): void {
    this.items = [];
  }

  private removeOldest(match: (i: T) => boolean): void {
    const k = this.items.findIndex(match);
    if (k < 0) return;
    this.items.splice(k, 1);
    this.evicted++;
  }
}
