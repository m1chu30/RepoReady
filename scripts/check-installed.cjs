const { _electron } = require("../build/runner/node_modules/playwright-core");
const { readdirSync, mkdirSync, writeFileSync, readFileSync, mkdtempSync } = require("node:fs");
const { join, resolve, dirname } = require("node:path");
const assert = require("node:assert/strict");
const { desktopBuild } = require("../apps/desktop/build-version.ts");
const { version, engineVersion } = desktopBuild();
const exe = process.argv[2];
const work = mkdtempSync(join(require("node:os").tmpdir(), "desktop-"));
const repo = join(work, "Repo \u0141\u00f3d\u017a");
mkdirSync(repo);
mkdirSync("build/evidence", { recursive: true });
writeFileSync(join(repo,"README.md"), "# Test");
async function run(restart) {
  const app = await _electron.launch({ executablePath: exe, cwd: dirname(exe),
    env: { ...process.env, ...(process.platform === "win32"
      ? { Path: join(process.env.SystemRoot, "System32") }
      : { PATH: "/usr/bin:/bin", XDG_CONFIG_HOME: join(work, "config") }),
      REPOREADY_CLI: join(work, "missing.exe") }, timeout: 30000 });
  let page;
  try {
    page = await app.firstWindow({timeout:20000});
    page.setDefaultTimeout(12000);
    await page.locator(".actions .primary").waitFor();
    assert.ok(await app.evaluate(({app}) => app.isPackaged));
    assert.equal(await app.evaluate(({app}) => app.getVersion()), version);
    assert.equal(await page.locator(".brand small").innerText(), "Desktop · v" + version);
    assert.equal(await page.evaluate(() => typeof window.require), "undefined");
    const button = name => page.getByRole("button", {name,exact:true});
    const score = () => page.locator(".score strong").innerText();
    const shot = name => page.screenshot({path:resolve("build/evidence",name+".png")});
    await button("Settings").click();
    const about = page.getByRole("region", { name: "About RepoReady" });
    assert.deepEqual(await about.locator("p").allTextContents(),
      ["Desktop v" + version, "Engine v" + engineVersion]);
    await shot("about");
    await button("Results").click();
    if (restart) {
      await page.locator(".score strong").waitFor();
      assert.equal(await score(), "75%");
      await button("History").click();
      const saved = page.locator(".historyEntry .scanRow");
      assert.equal(await saved.count(),2);
      await saved.last().click();
      await page.locator(".score strong").filter({hasText:"65%"}).waitFor();
      await shot("history");
      console.log("Restart and previous scan OK");
      await button("Templates").click();
      const choice = page.getByRole("checkbox", { name: "Create SECURITY.md" });
      await choice.check();
      assert.match(await page.locator("pre").innerText(), /\+\+\+ b\/SECURITY\.md/);
      await shot("templates");
      await button("Review changes").click();
      await button("Back").click();
      await button("Close").click();
      assert.deepEqual(readdirSync(repo).sort(), ["LICENSE", "README.md"]);
      await button("Templates").click();
      await choice.check();
      await button("Review changes").click();
      await button("Apply").click();
      await page.locator(".applied summary").filter({hasText:"Created 1"}).waitFor();
      await page.locator(".bars button").nth(2).waitFor();
      assert.equal((await page.evaluate(() => window.electronAPI.history())).items.length, 3);
      assert.deepEqual(readdirSync(repo).sort(), ["LICENSE", "README.md", "SECURITY.md"]);
      assert.match(readFileSync(join(repo,"SECURITY.md"), "utf8"), /Security policy/);
      console.log("Template preview, cancellation, selective apply and rescan OK");
      await button("History").click();
      await page.locator(".historyEntry .delete").first().click();
      await page.locator(".historyEntry").nth(2).waitFor({state:"detached"});
      assert.equal((await page.evaluate(() => window.electronAPI.history())).items.length, 2);
      assert.match(readFileSync(join(repo,"SECURITY.md"), "utf8"), /Security policy/);
      console.log("History deletion preserved the generated file");
      return;
    }
    await app.evaluate(({dialog}, {repo,work,separator})=>{
      let cancel = true;
      dialog.showOpenDialog = async (_, options) => {
        if (!options.properties.includes("openDirectory")) throw Error("Wrong picker");
        if (cancel) { cancel=false; return {canceled:true,filePaths:[]}; }
        return {canceled:false,filePaths:[repo]};
      };
      dialog.showSaveDialog = async (_, options) => ({
        canceled:false,filePath:work+separator+options.defaultPath
      });
    },{repo,work,separator:require("node:path").sep});
    await button("Select Repository").click();
    await page.waitForFunction(async()=> (await window.electronAPI.history()).items.length===0);
    await button("Select Repository").click();
    await page.locator(".score strong").filter({hasText:"65%"}).waitFor();
    await shot("first");
    console.log("Installed app, cancellation and C++ scan OK");
    for (const type of ["JSON","Markdown"]) {
      await button("Export").click();
      await button("Export "+type).click();
      await page.locator("dialog").waitFor({state:"hidden"});
    }
    const report = JSON.parse(readFileSync(join(work,"repoready-report.json"),"utf8"));
    assert.equal(report.engineVersion, engineVersion);
    assert.equal(report.score,65);
    assert.ok(report.findings.some(f=>f.ruleId==="DOC002"));
    assert.match(readFileSync(join(work,"repoready-report.md"),"utf8"),/DOC002/);
    console.log("JSON and Markdown exports OK");
    writeFileSync(join(repo,"LICENSE"), "MIT");
    await button("Rescan").click();
    await page.locator(".score strong").filter({hasText:"75%"}).waitFor();
    assert.equal(await page.locator(".bars button").count(),2);
    console.log("Second scan 65 -> 75 OK");
    await shot("second");
  } catch(e) {
    if (page) {
      console.error(await page.locator("body").innerText({timeout:2000}).catch(()=>"-"));
      await page.screenshot({path:"build/evidence/error.png",timeout:3000}).catch(()=>{});
    }
    throw e;
  } finally { await app.close(); }
}
run(false).then(()=>run(true)).catch(e=>{ console.error(e); process.exitCode=1; });
