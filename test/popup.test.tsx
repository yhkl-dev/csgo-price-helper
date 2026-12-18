import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { sendToBackground } from "@plasmohq/messaging"

import { getCachedPrices, setCachedPrices } from "~utils/cache"
import {
  fetchBuffData,
  fetchC5Data,
  fetchIgxeData,
  fetchSteamData,
  fetchUUYPData
} from "~utils/fetch-data"
import { searchItems } from "~utils/search"
import type { DataType, GoodsInfo } from "~utils/types"

import IndexPopup from "../popup"

vi.mock("@plasmohq/messaging", () => ({
  sendToBackground: vi.fn()
}))

vi.mock("~utils/cache", () => ({
  getCachedPrices: vi.fn(),
  setCachedPrices: vi.fn()
}))

vi.mock("~utils/fetch-data", () => ({
  fetchBuffData: vi.fn(),
  fetchC5Data: vi.fn(),
  fetchIgxeData: vi.fn(),
  fetchSteamData: vi.fn(),
  fetchUUYPData: vi.fn()
}))

vi.mock("~utils/search", () => ({
  searchItems: vi.fn()
}))

const HASH = "AK-47 | Redline (Field-Tested)"
const GOODS_ID = "12345"
const C5_KEY = "test-c5-key"

const GOODS_INFO = {
  market_hash_name: HASH,
  name: "AK-47 | 红线 (久经沙场)",
  icon_url: "https://example.com/icon.png"
} as unknown as GoodsInfo

const makeRow = (
  platform: string,
  overrides: Partial<DataType> = {}
): DataType => ({
  Platform: platform,
  GoodsID: `${platform}-id`,
  MarkingHashName: HASH,
  Sell: "100",
  WantToBuy: "90",
  Rent: { LeaseUnitPrice: "", LongLeaseUnitPrice: "" },
  ...overrides
})

const uuypRow = makeRow("UUYP", {
  GoodsID: "1414",
  Sell: "1400",
  WantToBuy: "1399",
  Rent: { LeaseUnitPrice: "1.5", LongLeaseUnitPrice: "1.2" }
})
const steamRow = makeRow("Steam", {
  GoodsID: "7178002",
  Sell: "1450",
  WantToBuy: "1349"
})
const c5Row = makeRow("C5", {
  GoodsID: "item-1",
  Sell: "1600",
  WantToBuy: "1599"
})
const igxeRow = makeRow("IGXE", {
  GoodsID: "3796",
  Sell: "1550",
  WantToBuy: "1549",
  Rent: { LeaseUnitPrice: "2.0", LongLeaseUnitPrice: "1.8" }
})

const sendToBackgroundMock = sendToBackground as unknown as ReturnType<
  typeof vi.fn
>

const storageGet = chrome.storage.local.get as unknown as ReturnType<
  typeof vi.fn
>
const storageSet = chrome.storage.local.set as unknown as ReturnType<
  typeof vi.fn
>
const storageRemove = chrome.storage.local.remove as unknown as ReturnType<
  typeof vi.fn
>
const getAcceptLanguagesMock = chrome.i18n
  .getAcceptLanguages as unknown as ReturnType<typeof vi.fn>

beforeEach(() => {
  getAcceptLanguagesMock.mockResolvedValue(["en-US"])
  storageGet.mockResolvedValue({ c5ApiKey: C5_KEY })
  storageSet.mockResolvedValue(undefined)
  storageRemove.mockResolvedValue(undefined)

  sendToBackgroundMock.mockResolvedValue({
    isBuffPage: true,
    buffGoodsId: GOODS_ID
  })

  vi.mocked(fetchBuffData).mockResolvedValue({
    goodsInfo: GOODS_INFO,
    sellPrice: "1500",
    wantToBuyPrice: "1499"
  })
  vi.mocked(fetchUUYPData).mockResolvedValue(uuypRow)
  vi.mocked(fetchSteamData).mockResolvedValue(steamRow)
  vi.mocked(fetchC5Data).mockResolvedValue(c5Row)
  vi.mocked(fetchIgxeData).mockResolvedValue(igxeRow)
  vi.mocked(getCachedPrices).mockResolvedValue(null)
  vi.mocked(setCachedPrices).mockResolvedValue(undefined)
  vi.mocked(searchItems).mockReturnValue([
    { en_name: HASH, name_id: "7178002" }
  ])
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("IndexPopup", () => {
  it("shows search UI with hint when not on a BUFF page", async () => {
    sendToBackgroundMock.mockResolvedValue({
      isBuffPage: false,
      buffGoodsId: ""
    })
    storageGet.mockResolvedValue({})

    render(<IndexPopup />)

    const input = await screen.findByPlaceholderText("Search items by name...")
    expect(input).toBeTruthy()
    expect(
      screen.getByText("Type to search for CS2 items across all platforms")
    ).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
  })

  it("searches items and loads platform comparison on selection", async () => {
    const user = userEvent.setup()
    sendToBackgroundMock.mockResolvedValue({
      isBuffPage: false,
      buffGoodsId: ""
    })

    render(<IndexPopup />)

    const input = await screen.findByPlaceholderText("Search items by name...")
    await user.type(input, "Redline")

    expect(searchItems).toHaveBeenCalledWith("Redline")
    const resultButton = await screen.findByRole("button", { name: HASH })
    await user.click(resultButton)

    const table = await screen.findByRole("table")
    expect(within(table).getByText("Steam")).toBeTruthy()
    expect(within(table).getByText("¥ 1,400")).toBeTruthy()
    expect(await screen.findByRole("heading", { name: HASH })).toBeTruthy()

    expect(fetchBuffData).not.toHaveBeenCalled()
    expect(fetchUUYPData).toHaveBeenCalledWith(HASH)
    expect(fetchSteamData).toHaveBeenCalledWith(HASH)
    expect(fetchC5Data).toHaveBeenCalledWith(HASH, C5_KEY)
    expect(fetchIgxeData).toHaveBeenCalledWith(HASH)
  })

  it("shows no-results message for unmatched search", async () => {
    const user = userEvent.setup()
    sendToBackgroundMock.mockResolvedValue({
      isBuffPage: false,
      buffGoodsId: ""
    })
    vi.mocked(searchItems).mockReturnValue([])

    render(<IndexPopup />)

    const input = await screen.findByPlaceholderText("Search items by name...")
    await user.type(input, "zzzz-no-such-item")

    expect(await screen.findByText("No items found")).toBeTruthy()
    expect(
      screen.queryByText("Type to search for CS2 items across all platforms")
    ).toBeNull()
  })

  it("renders BUFF comparison table, highlights price extremes, and opens links", async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null)

    render(<IndexPopup />)

    const table = await screen.findByRole("table")
    const platformCells = within(table).getAllByText(
      /^(BUFF|UUYP|Steam|C5|IGXE)$/
    )
    expect(platformCells.map((cell) => cell.textContent)).toEqual([
      "Steam",
      "BUFF",
      "UUYP",
      "C5",
      "IGXE"
    ])

    const lowPrice = within(table).getByText("¥ 1,400")
    expect(lowPrice.className).toContain("--price-low")
    const highPrice = within(table).getByText("¥ 1,600")
    expect(highPrice.className).toContain("--price-high")

    expect(within(table).getByText("¥ 1.5")).toBeTruthy()
    expect(within(table).getByText("¥ 1.2")).toBeTruthy()

    const steamRow = within(table).getByText("Steam").closest("tr")!
    await user.click(steamRow)
    expect(openSpy).toHaveBeenCalledWith(
      `https://steamcommunity.com/market/listings/730/${HASH}`,
      "_blank"
    )
  })

  it("does not open links for non-clickable rows", async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null)
    vi.mocked(getCachedPrices).mockResolvedValue([
      makeRow("UUYP", {
        GoodsID: "",
        Sell: "Not Found"
      })
    ])

    render(<IndexPopup />)

    const table = await screen.findByRole("table")
    const row = within(table).getByText("UUYP").closest("tr")!
    await user.click(row)
    expect(openSpy).not.toHaveBeenCalled()
  })

  it("shows skeleton while loading, then renders data", async () => {
    let resolveBuff!: (value: {
      goodsInfo: GoodsInfo
      sellPrice: string
      wantToBuyPrice: string
    }) => void
    vi.mocked(fetchBuffData).mockReturnValue(
      new Promise((resolve) => {
        resolveBuff = resolve
      })
    )

    const { container } = render(<IndexPopup />)

    await waitFor(() => expect(fetchBuffData).toHaveBeenCalledTimes(1))
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(20)

    resolveBuff({
      goodsInfo: GOODS_INFO,
      sellPrice: "1500",
      wantToBuyPrice: "1499"
    })
    expect(await screen.findByRole("table")).toBeTruthy()
  })

  it("uses cached prices without refetching platform data", async () => {
    vi.mocked(getCachedPrices).mockResolvedValue([
      uuypRow,
      steamRow,
      c5Row,
      igxeRow
    ])

    render(<IndexPopup />)

    const table = await screen.findByRole("table")
    expect(within(table).getByText("¥ 1,400")).toBeTruthy()
    expect(fetchBuffData).toHaveBeenCalledTimes(1)
    expect(fetchUUYPData).not.toHaveBeenCalled()
    expect(fetchSteamData).not.toHaveBeenCalled()
    expect(fetchC5Data).not.toHaveBeenCalled()
    expect(fetchIgxeData).not.toHaveBeenCalled()
    expect(setCachedPrices).not.toHaveBeenCalled()
  })

  it("shows error state and retries on button click", async () => {
    const user = userEvent.setup()
    vi.mocked(fetchBuffData)
      .mockRejectedValueOnce(new Error("BUFF down"))
      .mockResolvedValue({
        goodsInfo: GOODS_INFO,
        sellPrice: "1500",
        wantToBuyPrice: "1499"
      })

    render(<IndexPopup />)

    expect(await screen.findByText("BUFF down")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Retry" }))

    expect(await screen.findByRole("table")).toBeTruthy()
    expect(fetchBuffData).toHaveBeenCalledTimes(2)
  })

  it("saves C5 API key and reloads data with the new key", async () => {
    const user = userEvent.setup()
    storageGet.mockResolvedValue({})

    render(<IndexPopup />)

    const keyInput = await screen.findByPlaceholderText("app-key")
    await user.type(keyInput, "new-key")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(storageSet).toHaveBeenCalledWith({ c5ApiKey: "new-key" })
    )
    await waitFor(() =>
      expect(fetchC5Data).toHaveBeenLastCalledWith(HASH, "new-key")
    )
    expect(await screen.findByText("•".repeat(16))).toBeTruthy()
  })
})
