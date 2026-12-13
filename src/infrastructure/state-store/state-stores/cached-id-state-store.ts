import Id from "../../../domain/common/value-objects/id.vo";
import CachedIdStateStoreInterface from "../interfaces/cached-id-state-store.interface";
import CacheStore from "../../cache/cache-store";

export class CachedIdStateStore<
    TEntity extends { id: Id<any> },
> implements CachedIdStateStoreInterface<TEntity> {
    private readonly _registry = new Map<string, TEntity>();

    /** Удалённые id и до какого момента, мс, отметка действует. */
    private readonly _deleted = new Map<string, number>();

    /**
     * @param deletedTtl — сколько секунд помнить удалённые id (TASK-35); 0 — не помнить.
     */
    constructor(
        private readonly cacheStore: CacheStore<TEntity>,
        private readonly deletedTtl: number = 0,
        private readonly now: () => number = Date.now,
    ) {
    }

    async set(
        entity: TEntity,
    ): Promise<void> {
        this._registry.set(
            entity.id.value,
            entity,
        );

        await this.cacheStore.set(entity);
    }

    async get(id: TEntity["id"]): Promise<TEntity | null> {
        return this._registry.get(id.value) ?? null;
    }

    async delete(id: TEntity["id"]): Promise<void> {
        this._registry.delete(id.value);

        await this.cacheStore.invalidate(id);

        if (this.deletedTtl > 0) {
            this.forgetExpired();
            this._deleted.set(id.value, this.now() + this.deletedTtl * 1000);
            await this.cacheStore.tombstone(id, this.deletedTtl);
        }
    }

    async isDeleted(id: TEntity["id"]): Promise<boolean> {
        if (this.deletedTtl <= 0) {
            return false;
        }

        const until = this._deleted.get(id.value);

        if (until !== undefined && until > this.now()) {
            return true;
        }

        // После перезапуска памяти нет — отметка в Redis.
        return this.cacheStore.hasTombstone(id);
    }

    private forgetExpired(): void {
        const now = this.now();

        for (const [id, until] of this._deleted) {
            if (until <= now) {
                this._deleted.delete(id);
            }
        }
    }

    async clear(): Promise<void> {
        this._registry.clear();

        await this.cacheStore.clear();
    }

    all(): TEntity[] {
        return [...this._registry.values()];
    }

    async restore(): Promise<TEntity[]> {
        const entities = await this.cacheStore.loadAll();

        // this._registry.clear();

        for (const entity of entities) {
            this._registry.set(
                entity.id.value,
                entity,
            );
        }

        return entities;
    }
}

export default CachedIdStateStore;
