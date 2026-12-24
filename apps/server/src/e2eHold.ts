// @ts-nocheck -- throwaway e2e proof: hold points in either version, same as the Linux rig of the pull request
import * as FS from "node:fs"; import * as P from "node:path"; import * as D from "./e2eDesk.ts";
export const LAB = "C:/lab/";
const edit = (p, subs) => { let s = FS.readFileSync(p, "utf8").replaceAll("\r\n", "\n"); for (const [re, f, opt] of subs) { const n = [...s.matchAll(new RegExp(re.source, re.flags.replace("g", "") + "g"))].length; if (n !== 1) { if (opt && n === 0) continue; throw new Error(`${n} anchors ${re}`); } s = s.replace(re, f); } FS.writeFileSync(p, s); };
const norm = (key) => `String(${key}).replaceAll("\\\\", "/").toLowerCase()`;
const pass = (what, key) => `process.getBuiltinModule("node:fs").appendFileSync("${LAB}passes", "${what} " + ${norm(key)} + "\\n");`;
const gate = (flag, key) => `yield* Effect.promise(() => { const f = process.getBuiltinModule("node:fs"), k = "${flag} " + ${norm(key)}; let on = ""; try { on = f.readFileSync("${LAB}hold", "utf8"); } catch {} if (!on.split("\\n").includes(k)) return Promise.resolve(); f.appendFileSync("${LAB}held", k + "\\n"); return new Promise(() => {}); });\n`;
export const holds = (R = P.join(D.server, "src")) => {
  const O = P.join(R, "orchestration-v2"), T = "input.threadId"; FS.mkdirSync(LAB, { recursive: true });
  edit(P.join(O, "CheckpointRollbackService.ts"), [
    [/      const context = yield\* projections\.getCheckpointRollbackContext\(input\.threadId, input\);\n/, (m) => "      " + gate("claimed", T) + m],
    [/\n      const snapshot =/, (m) => "\n      " + gate("provider-before", T) + m],
    [/\n      if \(restoreFiles(?: && progress !== "files-restored")?\) \{\n/, (m) => "\n      " + gate("provider-after", T) + m],
    [/      \/\/ Lock against full-row thread writes/, (m) => "      " + gate("restored", T) + m],
    [/      if \(committed === null\) return;\n/, (m) => "      " + gate("committed", T) + m],
  ]);
  edit(P.join(R, "vcs/GitVcsDriver.ts"), [[/        yield\* restoreAll;\n        yield\* recreateWorkspace;\n/, (m) => `        ${pass("restore", "input.cwd")}\n` + m + "        " + gate("in-restore", "input.cwd")]]);
  edit(P.join(O, "EffectWorker.ts"), [
    [/housekeeping: \{ concurrency: 4, hardCap: 8,/, () => "housekeeping: { concurrency: 24, hardCap: 24,"],
    [/(function\* \(\{ launchSlot, \.\.\.filter \}: ClaimFilter = \{\}\) \{\n)/, (m) => m + `          if (process.getBuiltinModule("node:fs").existsSync("${LAB}hold-claims")) return false;\n`],
  ]);
};
