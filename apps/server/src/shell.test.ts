// @ts-nocheck -- throwaway e2e proof: does a command outlive its deleted thread on Windows
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as Module from "node:module"; import * as P from "node:path"; import { it } from "vite-plus/test";
import { freePort, out, sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as K from "./e2eKit.ts"; import * as W from "./e2eWs.ts"; import * as O from "./e2eOc.ts"; import * as M from "./e2eMore.ts";
const [L, part] = K.LABEL.split("-"), fwd = (s) => s.replaceAll("\\", "/");
it("commands of deleted threads", async () => {
  D.os(); W.dropGitEnv(); const root = K.tmp("sh"), dir = fwd(P.join(root, "w")); FS.mkdirSync(dir); process.env.PATH = `${P.dirname(process.execPath)};${process.env.PATH}`;
  FS.writeFileSync(P.join(dir, "loop.mjs"), 'import fs from "node:fs";const f=process.argv[2];fs.writeFileSync(f+".pid",String(process.pid));let n=0;const t=setInterval(()=>{fs.appendFileSync(f,"x\\n");if(++n>=480)clearInterval(t)},250);\n');
  const [oc, codex] = await Promise.all([O.ocExe(), K.codexExe()]); out(`${L} next to codex.exe: ${FS.readdirSync(P.dirname(codex)).join(", ")}`);
  const demo = K.repo(P.join(root, "demo"), {}), other = K.repo(P.join(root, "beta"), {}), kids = [];
  const sdk = P.dirname(P.dirname(P.dirname(Module.createRequire(P.join(D.repo, "packages/provider-cursor/package.json")).resolve("@cursor/sdk"))));
  const env0 = D.cleanEnv({ E2E_DIR: dir, E2E_CWD: demo, SDK: sdk }); const helper = (f, ...a) => { const log = FS.openSync(P.join(root, f + ".log"), "w"); kids.push(CP.spawn(process.execPath, [P.join(import.meta.dirname, f), ...a], { env: env0, stdio: ["ignore", log, log] })); };
  helper("e2eOcmodel.mjs"); helper("e2eCxmodel.mjs"); helper("e2eCursorapi.cjs", "8902", P.join(root, "cursor.jsonl")); await sleep(2500);
  for (const f of ["e2eOcmodel.mjs", "e2eCxmodel.mjs", "e2eCursorapi.cjs"]) { const t = FS.readFileSync(P.join(root, f + ".log"), "utf8"); if (t) out(`${L} ${f} says ${t.slice(0, 800)}`); }
  const cx = P.join(root, "cxhome"); FS.mkdirSync(cx); FS.writeFileSync(P.join(cx, "config.toml"), `model = "gpt-6.3-astra"\nmodel_provider = "local"\napproval_policy = "never"\nsandbox_mode = "danger-full-access"\n[features]\ncode_mode = true\n[model_providers.local]\nname = "local"\nbase_url = "http://127.0.0.1:18082/v1"\nwire_api = "responses"\nrequires_openai_auth = false\nsupports_websockets = false\n[projects.'${demo}']\ntrust_level = "trusted"\n`);
  const ocCfg = JSON.stringify({ permission: "allow", provider: { loop: { npm: "@ai-sdk/openai-compatible", name: "Loop", options: { baseURL: "http://127.0.0.1:18080/v1", apiKey: "not-a-secret" }, models: { a: { name: "Model A", tool_call: true, limit: { context: 128000, output: 4000 } } } } }, small_model: "loop/a", model: "loop/a" });
  const settings = O.settings(oc, O.home(root, ocCfg)); Object.assign(settings.providerInstances, { cx1: { driver: "codex", displayName: "Codex", enabled: true, config: { enabled: true, binaryPath: codex, homePath: cx } }, cur1: { driver: "cursor", displayName: "Cursor", enabled: true, environment: [{ name: "CURSOR_API_KEY", value: "placeholder", sensitive: false }], config: { enabled: true } } });
  const extra = { CURSOR_BACKEND_URL: "http://127.0.0.1:8902", CURSOR_API_ENDPOINT: "http://127.0.0.1:8902", PATH: process.env.PATH }, model = { opencode: { instanceId: "oc1", model: "loop/a" }, codex: { instanceId: "cx1", model: "gpt-6.3-astra" }, cursor: { instanceId: "cur1", model: "composer-2" } };
  let a, s, home, origin; const text = (mode, prov, key) => prov === "codex" ? `RUN node ${dir}/loop.mjs ${dir}/loop-${key}` : `LOOP:${mode}:${key}`;
  const lines = (key) => { try { return FS.readFileSync(`${dir}/loop-${key}`, "utf8").length / 2; } catch { return 0; } }, alive = (key) => { try { process.kill(Number(FS.readFileSync(`${dir}/loop-${key}.pid`, "utf8")), 0); return true; } catch { return false; } };
  const st = (t, id) => W.recs(home, t, id).map((r) => r.status).join("+") || "-", verdict = async (key) => { await sleep(3000); const x = lines(key); await sleep(3000); const y = lines(key); return `lines 3 s after ${x}, 6 s after ${y}, process ${alive(key) ? "alive" : "gone"} => ${y > x ? "STILL RUNNING" : "stopped"}`; };
  const why = (t) => JSON.stringify(W.recs(home, "turn_items", t).slice(-3)).slice(0, 900);
  try {
    if (part === "srv") {
      home = P.join(root, "home"); FS.mkdirSync(P.join(home, "userdata"), { recursive: true }); FS.writeFileSync(P.join(home, "userdata/settings.json"), JSON.stringify(settings));
      const { startServer } = await import("./e2eSrv.ts"); s = await startServer(home, extra); origin = s.origin; K.must(home, ["project", "add", demo]); const demoId = W.projectId(home, demo), ws = await W.connect(home, origin), id = W.uid, by = { createdBy: "user", creationSource: "web" };
      const rpc = (p, tag = "orchestration.dispatchCommand") => ws.call(tag, p); await sleep(8000);
      const run = async (prov, mode, how) => { const key = `${prov}_${mode}_${how}_${Date.now() % 1e6}`, t = id(), name = `${prov} | ${mode} | ${how}`; let projectId = demoId;
        if (how === "project") { const d = K.repo(P.join(root, "p-" + key), {}); projectId = id(); await rpc({ type: "project.create", commandId: id(), projectId, title: key, workspaceRoot: d }, "projects.mutate"); }
        await rpc({ type: "thread.create", ...by, commandId: id(), threadId: t, projectId, title: key, titleRenamed: true, modelSelection: model[prov], runtimeMode: "full-access", interactionMode: "default", branch: null, worktreePath: null });
        await rpc({ type: "message.dispatch", ...by, commandId: id(), threadId: t, messageId: id(), text: mode === "idle" ? "hello" : text(mode, prov, key), attachments: [], dispatchMode: { type: "start_immediately" }, modelSelection: model[prov] });
        if (mode === "idle") { await K.until(() => st("runs", t) === "completed", 40_000); const b = st("runs", t), n = s.text().length; await rpc({ type: "thread.delete", commandId: id(), threadId: t }); await sleep(3000); return out(`${L} RESULT ${name} | run before ${b} | turn ${st("provider_turns", t)} | interrupt lines in the log ${(s.text().slice(n).match(/interrupt/gi) ?? []).length}`); }
        if (!await K.until(() => lines(key) >= 4, 60_000)) return out(`${L} RESULT ${name} | NEVER STARTED run ${st("runs", t)} ${why(t)}`);
        if (mode === "bg") await K.until(() => st("runs", t) === "completed", 25_000); const before = st("runs", t), at = lines(key);
        if (how === "delete") await rpc({ type: "thread.delete", commandId: id(), threadId: t });
        if (how === "project") await rpc({ type: "project.delete", commandId: id(), projectId, force: true }, "projects.mutate");
        if (how === "detach") { for (const x of W.recs(home, "provider_sessions", t)) await rpc({ type: "provider-session.detach", commandId: id(), threadId: t, providerSessionId: x.id }); await rpc({ type: "thread.delete", commandId: id(), threadId: t }); }
        if (how === "stop") await rpc({ type: "thread.stop", commandId: id(), threadId: t });
        out(`${L} RESULT ${name} | run before ${before}, ${at} lines | ${await verdict(key)} | turn ${st("provider_turns", t)}`); };
      const keep = ["opencode", "codex", "cursor"].map((p) => run(p, "fg", "keep").catch((e) => out(`${L} STOPPED ${p} keep ${String(e).slice(0, 500)}`)));
      for (const p of ["opencode", "codex", "cursor"]) await Promise.all([["fg", "delete"], ["bg", "delete"], ["fg", "project"], ["fg", "detach"], ["fg", "stop"], ["idle", "delete"]].map(([m, h]) => run(p, m, h).catch((e) => out(`${L} STOPPED ${p} ${m} ${h} ${String(e).slice(0, 700)}`))));
      await Promise.all(keep); ws.close(); out(`${L} failed interrupts in the log: ${(s.text().match(/Failed to interrupt[^\n]*/g) ?? []).slice(0, 5).join(" ; ") || 0}`);
    } else {
      D.build(K.LABEL); a = await D.launch(root, settings, extra); const { page } = a; page.setDefaultTimeout(15_000); home = a.home; D.addProject(home, demo); D.addProject(home, other); await a.onboarded(); await K.size(a, 1300, 850); await O.past(page); await sleep(4000);
      const T = {}; for (const prov of ["opencode", "codex", "cursor"]) for (const how of ["menu", "keep"]) { const key = `${prov}_fg_${how}`; T[key] = await D.thread(home, demo, text("fg", prov, key), `${prov} ${how}`, model[prov].instanceId, model[prov].model); }
      T.opencode_fg_projectgone = await D.thread(home, other, text("fg", "opencode", "opencode_fg_projectgone"), "opencode project", "oc1", "loop/a");
      for (const key of Object.keys(T)) if (!await K.until(() => lines(key) >= 4, 60_000)) out(`${L} RESULT ${key} NEVER STARTED ${st("runs", T[key])} ${why(T[key])}`);
      await a.app.evaluate(({ Menu }) => { Menu.prototype.popup = function () { const d = this.items.find((i) => /^Delete/.test(i.label)); setTimeout(() => d?.click(), 300); }; });
      for (const prov of ["opencode", "codex", "cursor"]) await K.part(page, `delete-${prov}`, async () => { const key = `${prov}_fg_menu`; await a.go(`#/${a.environmentId}/${encodeURIComponent(T[key])}`); await sleep(2500); if (prov === "opencode") await K.shot(page, "running"); const at = lines(key); await page.getByRole("button", { name: /^Thread actions for/ }).first().click(); await sleep(1800); if (prov === "opencode") await K.shot(page, "confirm"); await page.getByRole("button", { name: /^(Confirm|Delete)$/ }).filter({ visible: true }).last().click(); await sleep(1000); out(`${L} RESULT app Delete | ${prov} | ${at} lines before | ${await verdict(key)} | thread deleted ${!!M.db(home)("select deleted_at d from orchestration_v2_projection_threads where thread_id = ?", T[key])[0]?.d}`); if (prov === "opencode") await K.shot(page, "deleted"); });
      K.must(home, ["project", "remove", "--force", other]); out(`${L} RESULT app, project removed | opencode | ${await verdict("opencode_fg_projectgone")}`);
      for (const prov of ["opencode", "codex", "cursor"]) out(`${L} RESULT app, kept thread | ${prov} | ${await verdict(`${prov}_fg_keep`)}`);
    }
    out(`${L} done`);
  } finally { await a?.close(); await s?.stop(); for (const f of FS.readdirSync(dir).filter((f) => f.endsWith(".pid"))) try { process.kill(Number(FS.readFileSync(P.join(dir, f), "utf8"))); } catch {} O.kill(); for (const k of kids) k.kill(); }
}, 1_500_000);
