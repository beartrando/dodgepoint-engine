import Id from "../../../domain/common/value-objects/id.vo";

export interface CachedIdStateStoreInterface<
    TEntity extends { id: Id<any> },
> {
    set(entity: TEntity): Promise<void>;

    get(id: TEntity["id"]): Promise<TEntity | null>;

    /** Удалить; если хранилище помнит удалённые, id отмечается удалённым (TASK-35). */
    delete(id: TEntity["id"]): Promise<void>;

    /** id был удалён недавно (в пределах срока хранения отметки). */
    isDeleted(id: TEntity["id"]): Promise<boolean>;

    clear(): Promise<void>;

    restore(): Promise<TEntity[]>;

    /** Все сущности из памяти процесса. */
    all(): TEntity[];
}

export default CachedIdStateStoreInterface;
