import BonusKindEnum from "../enums/bonus-kind.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponRoleEnum from "../enums/weapon-role.enum";
import WeaponTypeEnum from "../enums/weapon-type.enum";

/**
 * Содержимое лутбокса (DODGEPOINT-38), видно до подбора: бонус (подбирается
 * наездом) или оружие с ролью (подбирается тапом по правому стику).
 */
export type LootContent =
    | { kind: "Bonus"; bonus: BonusKindEnum }
    | { kind: "Weapon"; pattern: WeaponPatternEnum; role: WeaponRoleEnum; type?: WeaponTypeEnum };

export const bonusContent = (bonus: BonusKindEnum): LootContent => ({kind: "Bonus", bonus});

export const weaponContent = (pattern: WeaponPatternEnum, role: WeaponRoleEnum): LootContent => ({kind: "Weapon", pattern, role});

/** Оружие-мечи (TASK-56). */
export const swordsContent = (): LootContent => ({
    kind: "Weapon",
    pattern: WeaponPatternEnum.Single,
    role: WeaponRoleEnum.Primary,
    type: WeaponTypeEnum.Swords,
});

export const isSwordsContent = (content: LootContent): boolean =>
    content.kind === "Weapon" && content.type === WeaponTypeEnum.Swords;

export default LootContent;
