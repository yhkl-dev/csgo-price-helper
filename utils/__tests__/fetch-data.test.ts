import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest"

import { sendToBackground } from "@plasmohq/messaging"

import {
  fetchBuffData,
  fetchC5Data,
  fetchCookies,
  fetchIgxeData,
  fetchSteamData,
  fetchUUYPData
} from "../fetch-data"

vi.mock("@plasmohq/messaging", () => ({
  sendToBackground: vi.fn()
}))

const HASH = "AK-47 | Redline (Field-Tested)"
const BUFF_GOODS_ID = "12345"
const VALID_TOKEN = `header.${btoa(
  JSON.stringify({ Id: "42", exp: 9999999999 })
)}.sig`

const BUFF_GOODS_INFO = {
  appid: 730,
  goods_id: 12345,
  market_hash_name: HASH,
  name: "AK-47 | 红线 (久经沙场)",
  icon_url: "https://example.com/icon.png"
}

const sendToBackgroundMock = sendToBackground as unknown as ReturnType<
  typeof vi.fn
>
const storageGetMock = chrome.storage.local.get as unknown as ReturnType<
  typeof vi.fn
>
const fetchMock = vi.fn()
const originalFetch = globalThis.fetch

const jsonResponse = (
  data: unknown,
  ok = true,
  status = ok ? 200 : 500
): Response =>
  ({
    ok,
    status,
    json: async () => data,
    text: async () => JSON.stringify(data)
  }) as unknown as Response

function setupCascadeMocks() {
  storageGetMock.mockImplementation(async (key: unknown) => {
    if (key === "uuypDevice") {
      return {
        uuypDevice: { deviceId: "dev-1", deviceUk: "uk-1", uk: "web-1" }
      }
    }
    return {}
  })

  sendToBackgroundMock.mockImplementation(async (req: any) => {
    if (req.name === "get-cookies") {
      if (req.body.url === "https://buff.163.com") {
        return [{ name: "session", value: "buff-cookie" }]
      }
      if (req.body.url === "https://www.youpin898.com/") {
        return [{ name: "uu_token", value: VALID_TOKEN }]
      }
      return []
    }

    if (req.name === "uuyp-fetch") {
      const url: string = req.body.url
      if (url.includes("queryOnSaleCommodityList")) {
        return { ok: true, status: 200, data: { Data: [{ Price: "1400" }] } }
      }
      if (url.includes("queryOnLeaseCommodityList")) {
        return {
          ok: true,
          status: 200,
          data: {
            Data: [{ LeaseUnitPrice: "1.5", LongLeaseUnitPrice: "1.2" }]
          }
        }
      }
      if (url.includes("TemplatePurchaseOrderListPC")) {
        return {
          ok: true,
          status: 200,
          data: {
            data: { purchaseOrderResponseList: [{ purchasePrice: "1300" }] }
          }
        }
      }
    }

    if (req.name === "igxe-fetch") {
      const url: string = req.body.url
      if (url.includes("/product/trade/")) {
        return {
          ok: true,
          status: 200,
          data: { succ: true, d_list: [{ unit_price: "1550" }] }
        }
      }
      if (url.includes("/purchase/get_product_purchases")) {
        return {
          ok: true,
          status: 200,
          data: {
            succ: true,
            datas: { datas: [{ unit_price: "1450" }] }
          }
        }
      }
      if (url.includes("/api/v2/lease/trade-list/")) {
        return {
          ok: true,
          status: 200,
          data: {
            status: true,
            data: {
              rows: [{ unit_price: "2.0", long_term_price: "1.8" }]
            }
          }
        }
      }
    }

    throw new Error(
      `Unexpected background call: ${req.name} ${JSON.stringify(req.body)}`
    )
  })

  fetchMock.mockImplementation(async (input: unknown) => {
    const url = String(input)
    if (url.includes("buff.163.com/api/market/goods/sell_order")) {
      return jsonResponse({
        data: {
          goods_infos: { [BUFF_GOODS_ID]: BUFF_GOODS_INFO },
          items: [{ price: "1500" }]
        }
      })
    }
    if (url.includes("buff.163.com/api/market/goods/buy_order")) {
      return jsonResponse({ data: { items: [{ price: "1400" }] } })
    }
    if (url.includes("steamcommunity.com/market/itemordershistogram")) {
      return jsonResponse({
        price_prefix: "¥ ",
        sell_order_price: "¥ 1450",
        buy_order_price: "¥ 1350"
      })
    }
    if (url.includes("openapi.c5game.com/merchant/product/price/batch")) {
      return jsonResponse({
        success: true,
        data: {
          [HASH]: { itemId: "item-1", price: 1600 }
        }
      })
    }
    if (url.includes("openapi.c5game.com/merchant/purchase/v1/max-price")) {
      return jsonResponse({ data: { maxPrice: 1500 } })
    }
    throw new Error(`Unexpected fetch: ${url}`)
  })
}

beforeAll(() => {
  globalThis.fetch = fetchMock as unknown as typeof fetch
})

afterAll(() => {
  globalThis.fetch = originalFetch
})

beforeEach(() => {
  fetchMock.mockReset()
  sendToBackgroundMock.mockReset()
  storageGetMock.mockReset()
  storageGetMock.mockResolvedValue({})
})

describe("fetchCookies", () => {
  it("requests cookies through the background handler", async () => {
    sendToBackgroundMock.mockResolvedValue([{ name: "session", value: "abc" }])

    const cookies = await fetchCookies("https://example.com")

    expect(cookies).toEqual([{ name: "session", value: "abc" }])
    expect(sendToBackground).toHaveBeenCalledWith({
      name: "get-cookies",
      body: { url: "https://example.com" }
    })
  })
})

describe("platform API cascade", () => {
  it("fetches BUFF baseline then fans out to all platforms with mocked APIs", async () => {
    setupCascadeMocks()

    const buff = await fetchBuffData(BUFF_GOODS_ID)
    expect(buff.goodsInfo.market_hash_name).toBe(HASH)
    expect(buff.sellPrice).toBe("1500")
    expect(buff.wantToBuyPrice).toBe("1400")

    const [uuyp, steam, c5, igxe] = await Promise.all([
      fetchUUYPData(HASH),
      fetchSteamData(HASH),
      fetchC5Data(HASH, "c5-key"),
      fetchIgxeData(HASH)
    ])

    expect(uuyp.Platform).toBe("UUYP")
    expect(String(uuyp.GoodsID)).toBe("1414")
    expect(uuyp.Sell).toBe("1400")
    expect(uuyp.WantToBuy).toBe("1300")
    expect(uuyp.Rent).toEqual({
      LeaseUnitPrice: "1.5",
      LongLeaseUnitPrice: "1.2"
    })

    expect(steam.Platform).toBe("Steam")
    expect(String(steam.GoodsID)).toBe("7178002")
    expect(steam.Sell).toBe("¥ 1450")
    expect(steam.WantToBuy).toBe("¥ 1350")

    expect(c5.Platform).toBe("C5")
    expect(c5.GoodsID).toBe("item-1")
    expect(c5.Sell).toBe("1600")
    expect(c5.WantToBuy).toBe("1500")

    expect(igxe.Platform).toBe("IGXE")
    expect(igxe.GoodsID).toBe("3796")
    expect(igxe.Sell).toBe("1550")
    expect(igxe.WantToBuy).toBe("1450")
    expect(igxe.Rent).toEqual({
      LeaseUnitPrice: "2.0",
      LongLeaseUnitPrice: "1.8"
    })

    const buffCalls = fetchMock.mock.calls
      .map(([input]) => String(input))
      .filter((url) => url.includes("buff.163.com"))
    expect(buffCalls).toHaveLength(2)
    expect(buffCalls.every((url) => url.includes(BUFF_GOODS_ID))).toBe(true)

    const uuypCalls = sendToBackgroundMock.mock.calls
      .map(([req]: any[]) => req)
      .filter((req) => req.name === "uuyp-fetch")
    expect(uuypCalls).toHaveLength(3)
    for (const req of uuypCalls) {
      expect(req.body.headers.authorization).toBe(`Bearer ${VALID_TOKEN}`)
      expect(req.body.headers.deviceId).toBe("dev-1")
      expect(req.body.headers.deviceUk).toBe("uk-1")
      expect(req.body.headers.uk).toBe("web-1")
    }

    const igxeCalls = sendToBackgroundMock.mock.calls
      .map(([req]: any[]) => req)
      .filter((req) => req.name === "igxe-fetch")
    expect(igxeCalls).toHaveLength(3)
  })
})

describe("fetchBuffData", () => {
  it("forwards BUFF cookies on API requests", async () => {
    setupCascadeMocks()

    await fetchBuffData(BUFF_GOODS_ID)

    const sellCall = fetchMock.mock.calls.find(([input]) =>
      String(input).includes("sell_order")
    )!
    expect(sellCall[1].headers.Cookie).toBe("session=buff-cookie")
  })

  it("throws when BUFF sell order has no price", async () => {
    sendToBackgroundMock.mockResolvedValue([])
    fetchMock.mockImplementation(async () =>
      jsonResponse({ data: { goods_infos: {}, items: [] } })
    )

    await expect(fetchBuffData(BUFF_GOODS_ID)).rejects.toThrow(
      "Failed to fetch BUFF goods data"
    )
  })
})

describe("fetchUUYPData", () => {
  it("returns not logged in when no token cookie exists", async () => {
    setupCascadeMocks()
    sendToBackgroundMock.mockImplementation(async (req: any) => {
      if (req.name === "get-cookies") return []
      throw new Error("Should not call background fetch")
    })

    const result = await fetchUUYPData(HASH)

    expect(result.Platform).toBe("UUYP")
    expect(result.GoodsID).toBe("")
    expect(result.Sell).toBe("Not Logged In")
    expect(result.WantToBuy).toBe("")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("returns not found when item is missing from mapping data", async () => {
    setupCascadeMocks()

    const result = await fetchUUYPData("Definitely Not A Real Item XYZ")

    expect(result.Sell).toBe("Not Found")
    expect(result.GoodsID).toBe("")
  })

  it("returns not logged in when UUYP responds with 401", async () => {
    setupCascadeMocks()
    sendToBackgroundMock.mockImplementation(async (req: any) => {
      if (req.name === "get-cookies") {
        return [{ name: "uu_token", value: VALID_TOKEN }]
      }
      if (req.name === "uuyp-fetch") {
        return { ok: true, status: 200, data: { Code: 401 } }
      }
      throw new Error(`Unexpected call: ${req.name}`)
    })

    const result = await fetchUUYPData(HASH)

    expect(result.Sell).toBe("Not Logged In")
    expect(result.GoodsID).toBe("")
  })

  it("falls back to not available when UUYP lists are empty", async () => {
    setupCascadeMocks()
    sendToBackgroundMock.mockImplementation(async (req: any) => {
      if (req.name === "get-cookies") {
        return [{ name: "uu_token", value: VALID_TOKEN }]
      }
      if (req.name === "uuyp-fetch") {
        const url: string = req.body.url
        if (url.includes("queryOnSaleCommodityList")) {
          return { ok: true, status: 200, data: { Data: [] } }
        }
        if (url.includes("queryOnLeaseCommodityList")) {
          return { ok: true, status: 200, data: { Data: [] } }
        }
        return { ok: true, status: 200, data: { data: {} } }
      }
      throw new Error(`Unexpected call: ${req.name}`)
    })

    const result = await fetchUUYPData(HASH)

    expect(result.Sell).toBe("N/A")
    expect(result.WantToBuy).toBe("N/A")
    expect(result.Rent).toEqual({
      LeaseUnitPrice: "",
      LongLeaseUnitPrice: ""
    })
  })
})

describe("fetchSteamData", () => {
  it("returns not found when item is missing from mapping data", async () => {
    setupCascadeMocks()

    const result = await fetchSteamData("Definitely Not A Real Item XYZ")

    expect(result.Sell).toBe("Not Found")
    expect(result.WantToBuy).toBe("/")
    expect(result.GoodsID).toBe("")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("returns network error when Steam request fails", async () => {
    setupCascadeMocks()
    fetchMock.mockResolvedValue(jsonResponse({}, false, 500))

    const result = await fetchSteamData(HASH)

    expect(result.Sell).toBe("Network Error")
    expect(result.WantToBuy).toBe("/")
    expect(result.GoodsID).toBe("")
  })
})

describe("fetchC5Data", () => {
  it("requires an API key", async () => {
    setupCascadeMocks()

    const result = await fetchC5Data(HASH, "")

    expect(result.Sell).toBe("Set API Key ↓")
    expect(result.GoodsID).toBe("")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("returns not found when item is missing from batch response", async () => {
    setupCascadeMocks()
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: {} }))

    const result = await fetchC5Data(HASH, "c5-key")

    expect(result.Sell).toBe("Not Found")
    expect(result.GoodsID).toBe("")
  })

  it("returns data error when C5 batch API reports failure", async () => {
    setupCascadeMocks()
    fetchMock.mockResolvedValue(
      jsonResponse({ success: false, errorCode: 403, data: {} })
    )

    const result = await fetchC5Data(HASH, "c5-key")

    expect(result.Sell).toBe("Data Error")
    expect(result.GoodsID).toBe("")
  })

  it("falls back to slash when max buy price request fails", async () => {
    setupCascadeMocks()
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = String(input)
      if (url.includes("/merchant/product/price/batch")) {
        return jsonResponse({
          success: true,
          data: { [HASH]: { itemId: "item-1", price: 1600 } }
        })
      }
      return jsonResponse({}, false, 500)
    })

    const result = await fetchC5Data(HASH, "c5-key")

    expect(result.Sell).toBe("1600")
    expect(result.WantToBuy).toBe("/")
    expect(result.GoodsID).toBe("item-1")
  })
})

describe("fetchIgxeData", () => {
  it("returns not found when item is missing from mapping data", async () => {
    setupCascadeMocks()

    const result = await fetchIgxeData("Definitely Not A Real Item XYZ")

    expect(result.Sell).toBe("Not Found")
    expect(result.GoodsID).toBe("")
    expect(sendToBackground).not.toHaveBeenCalled()
  })

  it("returns data error when IGXE background fetch fails", async () => {
    setupCascadeMocks()
    sendToBackgroundMock.mockResolvedValue({
      ok: false,
      status: 500,
      data: null
    })

    const result = await fetchIgxeData(HASH)

    expect(result.Sell).toBe("Data Error")
    expect(result.WantToBuy).toBe("/")
    expect(result.GoodsID).toBe("")
  })
})
