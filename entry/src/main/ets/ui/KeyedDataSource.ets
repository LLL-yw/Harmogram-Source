export class KeyedDataSource<T> implements IDataSource {
  private items: T[] = [];
  private listeners: DataChangeListener[] = [];
  private versions: Map<string, number> = new Map();
  private key: (item: T) => string;
  private fingerprint: (item: T) => string;

  constructor(key: (item: T) => string, fingerprint: (item: T) => string = (item: T) => JSON.stringify(item)) {
    this.key = key; this.fingerprint = fingerprint;
  }
  totalCount(): number { return this.items.length; }
  getData(index: number): T { return this.items[index]; }
  rowKey(item: T): string { return `${this.key(item)}:${this.versions.get(this.key(item)) || 0}`; }
  registerDataChangeListener(listener: DataChangeListener): void {
    if (this.listeners.indexOf(listener) < 0) this.listeners.push(listener);
  }
  unregisterDataChangeListener(listener: DataChangeListener): void {
    const index = this.listeners.indexOf(listener);
    if (index >= 0) this.listeners.splice(index, 1);
  }

  replace(next: T[]): void {
    const keys: Set<string> = new Set(next.map((item: T) => this.key(item)));
    for (let index = this.items.length - 1; index >= 0; index--) {
      if (!keys.has(this.key(this.items[index]))) {
        this.versions.delete(this.key(this.items[index]));
        this.items.splice(index, 1);
        this.listeners.forEach((listener: DataChangeListener) => listener.onDataDelete(index));
      }
    }
    next.forEach((item: T, index: number) => {
      const itemKey = this.key(item);
      const previousIndex = this.items.findIndex((previous: T) => this.key(previous) === itemKey);
      if (previousIndex < 0) {
        this.versions.set(itemKey, 1);
        this.items.splice(index, 0, item);
        this.listeners.forEach((listener: DataChangeListener) => listener.onDataAdd(index));
      } else {
        const changed = this.fingerprint(this.items[previousIndex]) !== this.fingerprint(item);
        if (previousIndex !== index) {
          // ArkUI onDataMove swaps indices, so the backing array must do the same.
          const displaced = this.items[index];
          this.items[index] = this.items[previousIndex];
          this.items[previousIndex] = displaced;
          this.listeners.forEach((listener: DataChangeListener) => listener.onDataMove(previousIndex, index));
        }
        if (changed) {
          // A changed plain snapshot needs a new rendering key so LazyForEach rebuilds this row.
          this.items[index] = item;
          this.versions.set(itemKey, (this.versions.get(itemKey) || 0) + 1);
          this.listeners.forEach((listener: DataChangeListener) => listener.onDataChange(index));
        } else { this.items[index] = item; }
      }
    });
  }
}
