#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const CHANGED_PATHS = [
    "*.js",
    "*.ts",
    "*.jsx",
    "*.tsx",
    "*.json",
    "*.jsonc",
    ":(exclude,glob)**/package-lock.json",
    ":(exclude,glob)**/node_modules/**",
    ":(exclude,glob)**/dist/**",
    ":(exclude,glob)**/build/**",
    ":(exclude,glob)**/.next/**",
    ":(exclude,glob)**/.cache/**",
    ":(exclude,glob)**/out/**",
    ":(exclude,glob)**/secrets/**",
];

export function changedFiles(cwd = process.cwd(), baseRef = "origin/main") {
    const result = spawnSync(
        "git",
        [
            "diff",
            "--diff-filter=d",
            "--name-only",
            "-z",
            baseRef,
            "--",
            ...CHANGED_PATHS,
        ],
        { cwd, encoding: "utf8" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
        throw new Error(
            result.stderr?.trim() ||
                `git diff exited with status ${result.status}`,
        );
    }
    return (result.stdout ?? "")
        .split("\0")
        .filter(Boolean)
        .map((path) => `./${path}`);
}

export function biomeArgs(files) {
    return ["check", "--write", "--no-errors-on-unmatched", ...files];
}

export function formatChanged({
    cwd = process.cwd(),
    baseRef = "origin/main",
    spawn = spawnSync,
    platform = process.platform,
} = {}) {
    const files = changedFiles(cwd, baseRef);
    if (files.length === 0) {
        console.log("No changed files to format.");
        return 0;
    }

    const args = biomeArgs(files);
    // Windows .cmd wrappers need a shell. Run Biome's Node entry instead so
    // paths with spaces stay safe and Node does not warn about shell arguments.
    const [command, commandArgs] =
        platform === "win32"
            ? [
                  process.execPath,
                  [
                      resolve(
                          cwd,
                          "node_modules",
                          "@biomejs",
                          "biome",
                          "bin",
                          "biome",
                      ),
                      ...args,
                  ],
              ]
            : [resolve(cwd, "node_modules", ".bin", "biome"), args];
    const result = spawn(command, commandArgs, {
        cwd,
        stdio: "inherit",
        shell: false,
    });
    if (result.error) throw result.error;
    return result.status ?? 1;
}

if (resolve(process.argv[1] ?? "") === resolve(import.meta.filename)) {
    try {
        process.exitCode = formatChanged();
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
