import { commerceService } from '~~/server/services/commerce.service'
import { mailService } from '~~/server/services/mail.service'
import { Company } from '~~/server/models/Company'
import { createError } from 'h3'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { shippingAddress, items, paymentMethod, note, token } = body

  // 1. Verify Turnstile Token manually
  if (!token) {
    throw createError({ statusCode: 400, message: 'CAPTCHA token is required', statusMessage: 'error.missing_captcha' })
  }

  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY || '1x0000000000000000000000000000000AA' // Dummy token for local testing if not set

  const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: `secret=${turnstileSecret}&response=${token}`
  })

  const verifyData = await verifyRes.json()
  // Allow bypassing captcha locally if using dummy key
  if (!verifyData.success && turnstileSecret !== '1x0000000000000000000000000000000AA') {
    throw createError({ statusCode: 400, message: 'Invalid CAPTCHA', statusMessage: 'error.invalid_captcha' })
  }

  if (!items || items.length === 0) {
    throw createError({ statusCode: 400, message: 'Cart is empty', statusMessage: 'error.empty_cart' })
  }

  // 2. Create Order
  const orderData = {
    customerId: null as any,
    items,
    shippingAddress,
    payment: {
      type: 'cod' as any,
      method: paymentMethod || 'cod'
    },
    note,
    channel: 'portal'
  }

  let order
  try {
    order = await commerceService.createOrder(orderData)
  } catch (err: any) {
    throw createError({ statusCode: 400, message: err.message || 'Failed to create order' })
  }

  // 3. Send Notification Email
  try {
    const company = await Company.findOne().lean()
    const customerEmail = shippingAddress?.email
    const companyName = typeof company?.name === 'object' ? (company?.name?.vi || company?.name?.en) : (company?.name || 'Cửa hàng')
    const formatPrice = (price: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price)

    // Prepare HTML content
    const itemListHtml = items.map((i: any) => `<li>${i.quantity}x - ${i.itemName || 'Sản phẩm'} - ${formatPrice(i.price || 0)}</li>`).join('')
    const bodyHtml = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Xác nhận đơn hàng #${order.code || order._id}</h2>
        <p>Cảm ơn bạn đã đặt hàng tại <strong>${companyName}</strong>. Đơn hàng của bạn đang được xử lý.</p>
        <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0;">Thông tin giao hàng:</h3>
          <p style="margin-bottom: 5px;"><strong>Người nhận:</strong> ${shippingAddress?.fullName} - ${shippingAddress?.phone}</p>
          <p style="margin-bottom: 0;"><strong>Địa chỉ:</strong> ${shippingAddress?.street}, ${shippingAddress?.city}</p>
          ${note ? `<p style="margin-bottom: 0;"><strong>Ghi chú:</strong> ${note}</p>` : ''}
        </div>
        <h3>Chi tiết sản phẩm</h3>
        <ul>${itemListHtml}</ul>
        <h3 style="color: #0ea5e9;">Tổng thanh toán: ${formatPrice(order.totalAmount)}</h3>
        <p style="color: #64748b; font-size: 13px; margin-top: 30px;">Đây là email tự động, vui lòng không trả lời.</p>
      </div>
    `

    // Wait 2 seconds in background to avoid blocking the API response
    setTimeout(async () => {
      try {
        if (customerEmail && company?.email) {
          await mailService.sendEmail({
            to: customerEmail,
            subject: `[${companyName}] Xác nhận đơn hàng #${order.code || order._id}`,
            body: bodyHtml
          })

          // Notify Company
          await mailService.sendEmail({
            to: company.email,
            subject: `[ĐƠN HÀNG MỚI] #${order.code || order._id} từ ${shippingAddress?.fullName || 'Khách hàng'}`,
            body: bodyHtml
          })
        } else if (company?.email) {
          // Just notify company if customer email is missing
          await mailService.sendEmail({
            to: company.email,
            subject: `[ĐƠN HÀNG MỚI] #${order.code || order._id} từ ${shippingAddress?.fullName || 'Khách hàng'}`,
            body: bodyHtml
          })
        }
      } catch (e) {
        console.error('Async mail send error:', e)
      }
    }, 1000)

  } catch (mailErr) {
    console.error('Failed to prepare order email:', mailErr)
  }

  return {
    success: true,
    orderCode: order.code || order._id,
    message: 'Order created successfully'
  }
})
