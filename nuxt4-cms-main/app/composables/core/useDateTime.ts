import { format as dfFormat, formatDistanceToNow, parseISO, isValid } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'

export type DateFormat = string
export type TimeFormat = string

export interface DateTimeOptions {
    date?: Date | string | number | null
    format?: string
    locale?: any
}

export const useDateTime = () => {
    const appConfig = useAppConfig()
    const { locale } = useI18n()
    // Get date settings from app config
    const dateSettings = computed(() => appConfig.system.date_settings || {
        date_format: 'dd/MM/yyyy',
        time_format: 'HH:mm',
        datetime_format: 'dd/MM/yyyy HH:mm',
        timezone: 'Asia/Ho_Chi_Minh',
        display_timezone: true,
        first_day_of_week: 1
    })

    // Get date-fns locale
    const getDateFnsLocale = () => {
        return locale.value === 'vi' ? vi : enUS
    }

    /**
     * Helper to ensure we have a Date object
     */
    const toDate = (date: Date | string | number | null | undefined): Date | null => {
        if (!date) return null
        const d = typeof date === 'string' ? parseISO(date) : new Date(date)
        return isValid(d) ? d : null
    }

    /**
     * Format just the date part
     */
    const formatDate = (date: Date | string | number | null | undefined, formatOverride?: string): string => {
        const d = toDate(date)
        if (!d) return ''
        return dfFormat(d, formatOverride || dateSettings.value.date_format, { locale: getDateFnsLocale() })
    }

    /**
     * Format just the time part
     */
    const formatTime = (date: Date | string | number | null | undefined, formatOverride?: string): string => {
        const d = toDate(date)
        if (!d) return ''
        return dfFormat(d, formatOverride || dateSettings.value.time_format, { locale: getDateFnsLocale() })
    }

    /**
     * Format both date and time
     */
    const formatDateTime = (date: Date | string | number | null | undefined, formatOverride?: string): string => {
        const d = toDate(date)
        if (!d) return ''

        let formatted = dfFormat(d, formatOverride || dateSettings.value.datetime_format, { locale: getDateFnsLocale() })

        if (dateSettings.value.display_timezone && !formatOverride) {
            // Simple TZ display, could be enhanced with date-fns-tz if added
            // formatted += ` (${dateSettings.value.timezone})`
        }

        return formatted
    }

    /**
     * Return relative time (e.g., "2 minutes ago")
     */
    const formatRelative = (date: Date | string | number | null | undefined): string => {
        const d = toDate(date)
        if (!d) return ''
        return formatDistanceToNow(d, { addSuffix: true, locale: getDateFnsLocale() })
    }

    /**
   * Get list of days in week starting from configured first day
   */
    const getDaysInWeek = () => {
        const days = []
        const firstDay = dateSettings.value.first_day_of_week

        for (let i = 0; i < 7; i++) {
            const dayIndex = (firstDay + i) % 7
            // Create a date for each day of the week (2024-01-07 is Sunday)
            const d = new Date(2024, 0, 7 + dayIndex)
            days.push({
                value: dayIndex,
                label: dfFormat(d, 'EEEE', { locale: getDateFnsLocale() })
            })
        }
        return days
    }

    const getDateFormatOptions = () => [
        { label: 'DD/MM/YYYY (31/12/2024)', value: 'dd/MM/yyyy' },
        { label: 'MM/DD/YYYY (12/31/2024)', value: 'MM/dd/yyyy' },
        { label: 'YYYY-MM-DD (2024-12-31)', value: 'yyyy-MM-dd' },
        { label: 'MMM dd, yyyy (Dec 31, 2024)', value: 'MMM dd, yyyy' },
        { label: 'dd MMM yyyy (31 Dec 2024)', value: 'dd MMM yyyy' }
    ]

    const getTimeFormatOptions = () => [
        { label: '24-hour (HH:mm)', value: 'HH:mm' },
        { label: '24-hour with seconds (HH:mm:ss)', value: 'HH:mm:ss' },
        { label: '12-hour (hh:mm a)', value: 'hh:mm a' },
        { label: '12-hour with seconds (hh:mm:ss a)', value: 'hh:mm:ss a' }
    ]

    const getDayOptions = () => [
        { label: locale.value === 'vi' ? 'Chủ nhật' : 'Sunday', value: 0 },
        { label: locale.value === 'vi' ? 'Thứ hai' : 'Monday', value: 1 },
        { label: locale.value === 'vi' ? 'Thứ ba' : 'Tuesday', value: 2 },
        { label: locale.value === 'vi' ? 'Thứ tư' : 'Wednesday', value: 3 },
        { label: locale.value === 'vi' ? 'Thứ năm' : 'Thursday', value: 4 },
        { label: locale.value === 'vi' ? 'Thứ sáu' : 'Friday', value: 5 },
        { label: locale.value === 'vi' ? 'Thứ bảy' : 'Saturday', value: 6 }
    ]

    const getTimezones = () => {
        try {
            // Intl.supportedValuesOf might not be in types yet
            return (Intl.supportedValuesOf('timeZone') || []).map(tz => ({
                label: tz.replace(/_/g, ' '),
                value: tz
            }))
        } catch (e) {
            return [{ label: 'Asia/Ho Chi Minh', value: 'Asia/Ho_Chi_Minh' }, { label: 'UTC', value: 'UTC' }]
        }
    }

    return {
        dateSettings,
        formatDate,
        formatTime,
        formatDateTime,
        formatRelative,
        getDaysInWeek,
        getDateFormatOptions,
        getTimeFormatOptions,
        getDayOptions,
        getTimezones,
        toDate
    }
}
