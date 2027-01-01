// Test the packaged PWA on localhost. No student data leaves this browser.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const temp = require("node:os").tmpdir();
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  const dir = fs.mkdtempSync(path.join(temp, "omr-studio-"));
  try {
    const ctx = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 390, height: 844 },
    });
    const p = await ctx.newPage();
    await require('./returning-user.cjs')(ctx);
    p.setDefaultTimeout(30000);
    const click = (s) => p.locator(s).click();
    await p.goto("http://127.0.0.1:8594/");
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout:60000});
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForFunction(() =>
      document.querySelector("#status").textContent.includes("ready"),
    );
    await click("[data-view=setup]");
    await p.fill("#keyB", "ABCDABCDAB");
    await p.fill("#counts", "2,3,4,5,2,3,4,5,2,3");
    await p.fill("#sections", "Core,5,2,0.5\nLab,10,1,0.25");
    await p.fill("#bonus", "2");
    await p.fill("#cancel", "9");
    await p.fill("#roster", "1234, Example");
    await click("#save");
    await click("[data-view=design]");
    await p.selectOption("#paper", "Letter");
    await p.fill("#columns", "2");
    await p.selectOption("#paperSet", "B");
    async function save(button, name) {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        click(button),
      ]);
      const location = path.join(dir, name);
      await file.saveAs(location);
      assert.ok(fs.statSync(location).size > 300);
      return location;
    }
    await p.fill("#instructions", "Use dark ink.");
    await p.fill("#paperRoll", "0123");
    await click("#preview");
    assert.equal(
      await p.evaluate(() => printedRoll(document.querySelector("#sheet"), 4)),
      "0123",
    );
    await p.fill("#paperRoll", "");
    const form = await save("#print", "test.pdf");
    assert.equal(fs.readFileSync(form).subarray(0, 5).toString(), "%PDF-");
    const pixels = await p.locator("#sheet").evaluate((sheet) => {
      const ctx = sheet.getContext("2d");
      function mark(x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fill();
      }
      sheet.positions.forEach((row, i) => mark(...row[i % 4]));
      [1, 2, 3, 4].forEach((v, i) => mark(740 + v * 42, 180 + i * 48, 12));
      return sheet.toDataURL().split(",")[1];
    });
    await click("[data-view=scan]");
    await p.locator("#photos").setInputFiles({
      name: "grid.png",
      mimeType: "image/png",
      buffer: Buffer.from(pixels, "base64"),
    });
    await p.locator("#review").waitFor();
    assert.equal(await p.inputValue("#student"), "Example");
    assert.equal(await p.inputValue("#set"), "B");
    assert.match(await p.locator("#score").innerText(), /14 \/ 14/);
    await p.check("#light");
    assert.match(await p.locator("#score").innerText(), /14 \/ 14/);
    assert.match(await p.innerText("#duration"), /s$/);
    await p.check("#verified");
    await click("#record");
    await p.waitForFunction(()=>!recording&&!storageSaving&&!raw);
    await click("[data-view=results]");
    await save("#excel", "scores.xlsx");
    await save("#ranking button", "report.pdf");
    await click("[data-view=data]");
    const backup = await save("#backup", "exam.json");
    p.on("dialog", (d) => d.accept());
    await click("#remove");
    await click("[data-view=data]");
    await p.locator("#restore").setInputFiles(backup);
    await p.getByText(/Imported without overwriting/).waitFor();
    const contents = JSON.parse(fs.readFileSync(backup, "utf8"));
    contents.exams[0].results[0].picks[0] = [1];
    await p.locator("#restore").setInputFiles({
      name: "conflict.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(contents)),
    });
    await p.getByText(/Conflicting record/).waitFor();
    await click("[data-view=setup]");
    await p.selectOption("#library", { index: 1 });
    await p.fill("#keyB", "BBCDABCDAB");
    await click("#save");
    await click("[data-view=results]");
    assert.match(await p.locator("#ranking").innerText(), /11\.5/);
    await click("[data-view=data]");
    await p.locator("#versions option").first().waitFor({ state: "attached" });

    await click("#recover");
    await p.waitForFunction(() =>
      document.querySelector("#name").value.startsWith("Recovered"),
    );
    await click("[data-view=results]");
    await p.selectOption("#baseline", contents.exams[0].id);
    assert.match(await p.innerText("#change"), /1 matched/);
    await click("[data-view=setup]");
    await click("#clone");
    assert.equal(await p.inputValue("#roster"), "");
    await click("#save");
    await click("[data-view=design]");
    assert.equal(await p.inputValue("#instructions"), "Use dark ink.");
    await click("[data-view=setup]");
    await p.evaluate(() =>
      setClassic({
        key: "1 2 3",
        points: "2",
        penalty: ".5",
        counts: [2, 3, 4],
      }),
    );
    await click("#classic");
    assert.equal(await p.inputValue("#keyA"), "ABC");
    await click("#save");
    await p.waitForFunction(
      async () =>
        (await versions("list"))[0]?.json ===
        (await studioStore.load()).json,
    );
    await p.evaluate(async () => {const current=await studioStore.load();await studioStore.commit("invalid",current.revision,{retain:false});});
    await p.reload();
    await p.locator("#versions option").first().waitFor({ state: "attached" });
    await p.waitForFunction(()=>!document.querySelector("#read").disabled);
    assert.match(await p.innerText("#status"),/Library unreadable/);
    await click("#recover");
    await p.locator("[data-view=setup]").click();
    await p.locator("#library").waitFor();
    assert.equal(await p.inputValue("#keyA"), "ABC");
    await p.evaluate(async () => {const current=await studioStore.load();await studioStore.commit("bad data",current.revision,{retain:false});});
    await p.reload();
    await p.locator("#restore").setInputFiles(backup);
    await p.locator("[data-view=setup]").click();
    await p.locator("#library").waitFor();
    assert.equal(await p.inputValue("#keyA"), contents.exams[0].keys.A);
    await click("[data-view=data]");
    await p.check("#liveSync");
    const second = await p.context().newPage();
    await second.goto(p.url());
    await second.locator("[data-view=setup]").click();
    await second.locator("#name").fill("Changed on another tab");
    second.on("dialog", (d) => d.accept());
    await second.locator("#save").click();
    await p.waitForFunction(
      () => document.querySelector("#name").value === "Changed on another tab",
    );
    await second.close();
    for (const width of [320, 390, 1280]) {
      await p.setViewportSize({ width, height: 844 });
      for (const page of ["home", "setup", "design", "scan", "results", "data"]) {
        await click("[data-view=" + page + "]");
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          page + " exceeds " + width,
        );
      }
    }
    console.log(
      "Offline PDF, mixed rows, sets, roll matching, section scoring, regrading, reports and backup checks passed.",
    );
  } finally {
    await browser.close();
    for (const name of ["test.pdf", "exam.json", "report.pdf", "scores.xlsx"]) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(dir);
  }
})();
