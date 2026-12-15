import {readdirSync, readFileSync, statSync} from "fs";
import {join} from "path";

/**
 * Шаблон окружения .env.dist полон (DODGEPOINT-36): каждый ключ, который читает
 * код engine, в нём есть, а числовые умолчания кода совпадают со значениями шаблона.
 */
const ROOT = join(__dirname, "../../..");

/** Ключи, которые задаёт не .env, а сборка образа. */
const NOT_IN_DIST = new Set(["APP_VERSION"]);

const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "contracts" ? [] : sources(path);
        return path.endsWith(".ts") && !path.endsWith(".spec.ts") ? [path] : [];
    });

const code = sources(join(ROOT, "src")).map((path) => readFileSync(path, "utf8")).join("\n");

const dist = new Map(
    readFileSync(join(ROOT, ".env.dist"), "utf8")
        .split("\n")
        .map((line) => line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1], m[2].trim()] as const),
);

/** Паттерны оружия (DODGEPOINT-38): pattern("X", {weight: 1, ...}) читает BATTLE_PATTERN_X_<ПОЛЕ>. */
const PATTERN_FIELDS: Record<string, string> = {
    weight: "WEIGHT", primaryInterval: "PRIMARY_INTERVAL", count: "COUNT", spread: "SPREAD", speed: "SPEED",
};
const patternDefaults = [...code.matchAll(/\bpattern\("([A-Z][A-Z0-9_]*)",\s*\{([^}]*)\}\)/g)].flatMap((m) =>
    [...m[2].matchAll(/(\w+):\s*(-?[\d.]+)/g)].map((f) => [`BATTLE_PATTERN_${m[1]}_${PATTERN_FIELDS[f[1]]}`, Number(f[2])] as const),
);

const used = new Set(
    [
        ...[...code.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)|\benv\("([A-Z][A-Z0-9_]*)"/g)].map((m) => m[1] ?? m[2]),
        ...patternDefaults.map(([name]) => name),
    ].filter((name) => !NOT_IN_DIST.has(name)),
);

/** Числовые умолчания: env("X", 1), Number(process.env.X ?? 1) и паттерны оружия. */
const numericDefaults = [
    ...[
        ...code.matchAll(/\benv\("([A-Z][A-Z0-9_]*)",\s*(-?[\d.]+)\)|process\.env\.([A-Z][A-Z0-9_]*)\s*\?\?\s*(-?[\d.]+)\)/g),
    ].map((m) => [m[1] ?? m[3], Number(m[2] ?? m[4])] as const),
    ...patternDefaults,
];

describe(".env.dist engine (DODGEPOINT-36)", () => {
    it("содержит каждый ключ, который читает код", () => {
        expect([...used].filter((name) => !dist.has(name)).sort()).toEqual([]);
    });

    it("DODGEPOINT-38: ключи всех девяти паттернов оружия в шаблоне (Ring убран — TASK-61)", () => {
        expect(patternDefaults).toHaveLength(45);
        expect(patternDefaults.filter(([name]) => !dist.has(name))).toEqual([]);
    });

    it("числовые умолчания кода совпадают с шаблоном", () => {
        expect(numericDefaults.length).toBeGreaterThan(30);

        const mismatched = numericDefaults
            .filter(([name, value]) => Number(dist.get(name)) !== value)
            .map(([name, value]) => `${name}: код ${value}, .env.dist ${dist.get(name)}`);

        expect(mismatched).toEqual([]);
    });
});
