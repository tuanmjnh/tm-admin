// Currency metadata with symbols and default decimal digits
export const CURRENCIES = [
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', decimal_digits: 0 },
  { code: 'USD', symbol: '$', name: 'US Dollar', decimal_digits: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimal_digits: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimal_digits: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimal_digits: 0 },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimal_digits: 2 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimal_digits: 0 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', decimal_digits: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimal_digits: 2 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimal_digits: 2 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimal_digits: 0 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimal_digits: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimal_digits: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimal_digits: 2 },
  { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', decimal_digits: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimal_digits: 2 },
  { code: 'RUB', symbol: '₽', name: 'Russian Ruble', decimal_digits: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimal_digits: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimal_digits: 2 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimal_digits: 2 }
] as const

export type CurrencyCode = typeof CURRENCIES[number]['code']
export type CurrencyDisplay = 'symbol' | 'code' | 'name'

export interface FormatCurrencyOptions {
  currency?: CurrencyCode
  display?: CurrencyDisplay
  thousandSeparator?: string
  decimalSeparator?: string
  decimalDigits?: number
  showCurrency?: boolean
}

export const useCurrency = () => {
  const appConfig = useAppConfig()

  // Get finance settings from app config
  const financeSettings = computed(() => appConfig.system.finance_settings || {
    default_currency: 'VND',
    currency_display: 'symbol',
    thousand_separator: '.',
    decimal_separator: ',',
    decimal_digits: 0
  })

  /**
   * Get currency metadata by code
   */
  const getCurrencyInfo = (code?: string) => {
    const currencyCode = code || financeSettings.value.default_currency
    return CURRENCIES.find(c => c.code === currencyCode) || CURRENCIES[0]
  }

  /**
 * Get currency code
 */
  const getCurrencyCode = (code?: string): string => {
    return getCurrencyInfo(code).code
  }

  /**
   * Get currency symbol
   */
  const getCurrencySymbol = (code?: string): string => {
    return getCurrencyInfo(code).symbol
  }

  /**
   * Format number with separators
   */
  const formatNumber = (value: number, decimalDigits: number, thousandSeparator: string, decimalSeparator: string): string => {
    const fixed = value.toFixed(decimalDigits)
    const [integerPart = '0', decimalPart] = fixed.split('.')

    // Add thousand separators
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator)

    // Combine with decimal part if exists
    if (decimalDigits > 0 && decimalPart)
      return `${formattedInteger}${decimalSeparator}${decimalPart}`

    return formattedInteger
  }

  /**
   * Format currency amount
   */
  const formatCurrency = (amount: number | null | undefined, options?: FormatCurrencyOptions): string => {
    if (amount === null || amount === undefined || isNaN(amount)) return '0'

    const settings = financeSettings.value
    const currencyInfo = getCurrencyInfo(options?.currency)

    const decimalDigits = options?.decimalDigits ?? settings.decimal_digits ?? currencyInfo.decimal_digits
    const thousandSeparator = options?.thousandSeparator ?? settings.thousand_separator ?? '.'
    const decimalSeparator = options?.decimalSeparator ?? settings.decimal_separator ?? ','
    const display = options?.display ?? settings.currency_display ?? 'symbol'
    const showCurrency = options?.showCurrency ?? true

    const formattedNumber = formatNumber(
      Math.abs(amount),
      decimalDigits,
      thousandSeparator,
      decimalSeparator
    )

    let currencyDisplay = ''
    if (showCurrency) {
      switch (display) {
        case 'symbol':
          currencyDisplay = currencyInfo.symbol
          break
        case 'code':
          currencyDisplay = currencyInfo.code
          break
        case 'name':
          currencyDisplay = currencyInfo.name
          break
      }
    }

    const sign = amount < 0 ? '-' : ''

    // For VND and some Asian currencies, symbol goes after the number
    const symbolAfter = ['VND', 'KRW', 'IDR'].includes(currencyInfo.code)

    if (symbolAfter)
      return `${sign}${formattedNumber}${currencyDisplay ? ' ' + currencyDisplay : ''}`
    else
      return `${sign}${currencyDisplay}${currencyDisplay ? ' ' : ''}${formattedNumber}`
  }

  /**
   * Parse currency string to number
   */
  const parseCurrency = (value: string | number): number => {
    if (typeof value === 'number') return value
    if (!value) return 0

    const settings = financeSettings.value

    // Remove currency symbols and spaces
    let cleaned = value.toString().trim()
    CURRENCIES.forEach(c => {
      cleaned = cleaned.replace(c.symbol, '').replace(c.code, '').replace(c.name, '')
    })

    // Replace separators
    cleaned = cleaned
      .replace(new RegExp(`\\${settings.thousand_separator}`, 'g'), '')
      .replace(new RegExp(`\\${settings.decimal_separator}`, 'g'), '.')
      .trim()

    const parsed = parseFloat(cleaned)
    return isNaN(parsed) ? 0 : parsed
  }

  /**
   * Validate if value is a valid currency amount
   */
  const validateAmount = (value: any): boolean => {
    if (value === null || value === undefined) return false
    const num = typeof value === 'number' ? value : parseCurrency(value)
    return !isNaN(num) && isFinite(num)
  }

  /**
   * Get list of all supported currencies for selection
   */
  const currencyList = computed(() => {
    return CURRENCIES.map(c => ({
      value: c.code,
      label: `${c.code} - ${c.symbol} - ${c.name}`,
      ...c
    }))
  })

  return {
    financeSettings,
    currencyList,
    getCurrencyInfo,
    getCurrencyCode,
    getCurrencySymbol,
    formatCurrency,
    parseCurrency,
    validateAmount,
    CURRENCIES
  }
}
