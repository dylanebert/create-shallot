import { expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const manifest = JSON.parse(readFileSync(resolve(import.meta.dir, "../package.json"), "utf8"));

test("shim release is pinned to the matching Shallot engine", () => {
    expect(manifest.dependencies["@dylanebert/shallot"]).toBe(manifest.version);
});

test("the shim runs the engine's declared bin with its arguments and ends as it ended", () => {
    const root = mkdtempSync(join(tmpdir(), "create shallot "));
    try {
        const engine = join(root, "node_modules/@dylanebert/shallot");
        mkdirSync(join(engine, "dist"), { recursive: true });
        mkdirSync(join(engine, "tools"));
        const pkg = {
            type: "module",
            exports: "./dist/index.js",
            bin: { shallot: "tools/cli.ts" },
        };
        writeFileSync(
            join(engine, "package.json"),
            JSON.stringify({ name: "@dylanebert/shallot", ...pkg }),
        );
        writeFileSync(join(engine, "dist/index.js"), "");
        writeFileSync(
            join(engine, "tools/cli.ts"),
            `console.log(JSON.stringify(process.argv.slice(2)));
const end = process.argv[3];
if (end === "killed") process.kill(process.pid, "SIGTERM");
else process.exit(Number(end));`,
        );
        copyFileSync(resolve(import.meta.dir, "index.ts"), join(root, "index.ts"));
        for (const [args, exitCode, signal] of [
            [["0", "--template", "a b", ""], 0, undefined],
            [["7"], 7, undefined],
            [["killed"], null, "SIGTERM"],
        ] as const) {
            const shim = Bun.spawnSync([process.execPath, "index.ts", ...args], { cwd: root });
            expect(shim.stdout.toString()).toBe(`${JSON.stringify(["create", ...args])}\n`);
            expect([shim.exitCode, shim.signalCode]).toEqual([exitCode, signal]);
        }
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}, 5_000);
