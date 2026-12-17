import { describe, expect, it } from "vitest"

import { findItemByName, searchItems } from "../search"

describe("searchItems", () => {
  it("returns empty array for blank query", () => {
    expect(searchItems("")).toEqual([])
    expect(searchItems("   ")).toEqual([])
  })

  it("matches items case-insensitively", () => {
    const results = searchItems("redline", 5)
    expect(results.length).toBeGreaterThan(0)
    expect(
      results.every((item) => item.en_name.toLowerCase().includes("redline"))
    ).toBe(true)
  })

  it("respects the result limit", () => {
    expect(searchItems("sticker", 3)).toHaveLength(3)
  })

  it("returns unique en_name results", () => {
    const results = searchItems("AK-47", 10)
    const names = results.map((item) => item.en_name)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe("findItemByName", () => {
  it("finds exact item by English name", () => {
    const result = findItemByName("AK-47 | Redline (Field-Tested)")
    expect(result?.en_name).toBe("AK-47 | Redline (Field-Tested)")
    expect(result?.name_id).toBeTruthy()
  })

  it("returns null for unknown item", () => {
    expect(findItemByName("Definitely Not A Real CS2 Item")).toBeNull()
  })
})
