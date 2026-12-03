// Run with the board and ChromeDriver (port 9515) running locally.
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const driver = process.env.WEBDRIVER_URL || "http://localhost:9515";
const board = process.env.BOARD_URL || "http://localhost:3000";

async function command(path, body, method = "POST") {
  const response = await fetch(driver + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const { value } = await response.json();
  assert.ok(response.ok, value?.message);
  return value;
}

test("a shared poem opens and closes on its edition at phone width", async () => {
  const { sessionId } = await command("/session", {
    capabilities: {
      alwaysMatch: {
        browserName: "chrome",
        "goog:chromeOptions": {
          args: ["--headless"],
          mobileEmulation: {
            deviceMetrics: { width: 390, height: 844, pixelRatio: 2 },
          },
        },
      },
    },
  });
  const session = "/session/" + sessionId;
  const visit = (url) => command(session + "/url", { url });
  async function read(script) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const result = await command(session + "/execute/sync", {
        script,
        args: [],
      });
      if (result) return result;
      await delay(100);
    }
    assert.fail("Page never reached the expected state: " + script);
  }
  try {
    await visit(board);
    const poem = await read(`const card = document.querySelector(".feed-card");
      if (!card) return null;
      return {id: card.id, title: card.querySelector("h2").innerText.trim(),
              day: document.querySelector(".prompt-meta time").dateTime};`);
    const edition = new URL("/?day=" + poem.day, board).href;
    await visit(edition + "#" + poem.id);
    assert.equal(await read("return innerWidth"), 390);
    assert.equal(
      await read(
        'return document.querySelector("dialog[open] h2")?.textContent',
      ),
      poem.title,
    );
    assert.equal(
      await read(
        'return document.querySelector("dialog[open] .comments h3")?.textContent',
      ),
      "Comments",
    );
    await read(
      'document.querySelector("dialog[open] .close-post").click(); return true;',
    );
    assert.equal(
      await read(
        'return !document.querySelector("dialog[open]") && !location.hash && location.href',
      ),
      edition,
    );
  } finally {
    await command(session, undefined, "DELETE");
  }
});
