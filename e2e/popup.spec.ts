import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { chromium, expect, test } from "@playwright/test"

const extensionPath = path.resolve(process.cwd(), "build/chrome-mv3-prod")

test("popup renders search UI and filters bundled items", async () => {
  const userDataDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "csgo-price-helper-e2e-")
  )
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  })

  try {
    let [serviceWorker] = context.serviceWorkers()
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent("serviceworker")
    }
    const extensionId = serviceWorker.url().split("/")[2]

    const page = await context.newPage()
    await page.goto(`chrome-extension://${extensionId}/popup.html`)

    const input = page.getByPlaceholder("Search items by name...")
    await expect(input).toBeVisible()
    await expect(
      page.getByText("Type to search for CS2 items across all platforms")
    ).toBeVisible()

    await input.fill("Redline")
    await expect(
      page.locator("button").filter({ hasText: "Redline" }).first()
    ).toBeVisible()

    await input.fill("zzzz-no-such-item")
    await expect(page.getByText("No items found")).toBeVisible()
  } finally {
    await context.close()
    fs.rmSync(userDataDir, { recursive: true, force: true })
  }
})
