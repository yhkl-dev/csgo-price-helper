import { beforeEach, describe, expect, it, vi } from "vitest"

import { getCachedPrices, getCacheKey, setCachedPrices } from "../cache"
import type { DataType } from "../types"

const storageGet = chrome.storage.local.get as unknown as ReturnType<
  typeof vi.fn
>
const storageSet = chrome.storage.local.set as unknown as ReturnType<
  typeof vi.fn
>
const storageRemove = chrome.storage.local.remove as unknown as ReturnType<
  typeof vi.fn
>

const HASH = "AK-47 | Redline (Field-Tested)"
const ROWS: DataType[] = [
  {
    Platform: "BUFF",
    GoodsID: "12345",
    MarkingHashName: HASH,
    Sell: "1500",
    WantToBuy: "1400",
    Rent: { LeaseUnitPrice: "", LongLeaseUnitPrice: "" }
  }
]

const store: Record<string, unknown> = {}

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key]
  storageGet.mockImplementation(async (key: string) => ({
    [key]: store[key]
  }))
  storageSet.mockImplementation(async (values: Record<string, unknown>) => {
    Object.assign(store, values)
  })
  storageRemove.mockImplementation(async (key: string) => {
    delete store[key]
  })
})

describe("price cache", () => {
  it("builds cache keys with the priceCache prefix", () => {
    expect(getCacheKey(HASH)).toBe(`priceCache_${HASH}`)
  })

  it("returns null when no cache entry exists", async () => {
    await expect(getCachedPrices(HASH)).resolves.toBeNull()
  })

  it("stores and retrieves fresh cached prices", async () => {
    await setCachedPrices(HASH, ROWS)

    await expect(getCachedPrices(HASH)).resolves.toEqual(ROWS)
    expect(storageRemove).not.toHaveBeenCalled()
  })

  it("returns null and removes expired cache entries", async () => {
    store[getCacheKey(HASH)] = {
      timestamp: Date.now() - 30_001,
      data: ROWS
    }

    await expect(getCachedPrices(HASH)).resolves.toBeNull()
    expect(storageRemove).toHaveBeenCalledWith(getCacheKey(HASH))
  })

  it("returns null when storage read fails", async () => {
    storageGet.mockRejectedValue(new Error("storage unavailable"))

    await expect(getCachedPrices(HASH)).resolves.toBeNull()
  })

  it("swallows storage write errors", async () => {
    storageSet.mockRejectedValue(new Error("quota exceeded"))

    await expect(setCachedPrices(HASH, ROWS)).resolves.toBeUndefined()
  })
})
