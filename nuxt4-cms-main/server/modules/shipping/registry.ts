import type { IShippingAdapter } from './types'
import { ViettelPostAdapter } from './adapters/viettelpost.adapter'
import { VNPostAdapter } from './adapters/vnpost.adapter'
import { SPXExpressAdapter } from './adapters/spx.adapter'

const adapters: Record<string, IShippingAdapter> = {
  viettel_post: new ViettelPostAdapter(),
  vnpost: new VNPostAdapter(),
  spx_express: new SPXExpressAdapter()
}

export function getShippingAdapter(carrierCode: string): IShippingAdapter | null {
  return adapters[carrierCode] || null
}

export function getAllShippingAdapters(): IShippingAdapter[] {
  return Object.values(adapters)
}
