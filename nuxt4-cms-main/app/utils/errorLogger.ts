/**
 * Error Logging Utility
 * Centralized error logging with categorization and external service integration
 */

export interface ErrorLogOptions {
  context?: string
  userId?: string
  metadata?: Record<string, any>
  severity?: 'low' | 'medium' | 'high' | 'critical'
}

export interface ErrorLog {
  timestamp: number
  message: string
  stack?: string
  context?: string
  userId?: string
  metadata?: Record<string, any>
  severity: 'low' | 'medium' | 'high' | 'critical'
  userAgent?: string
  url?: string
}

class ErrorLogger {
  private logs: ErrorLog[] = []
  private maxLogs = 100 // Keep last 100 errors in memory

  /**
   * Log an error with context
   */
  log(error: Error | string, options: ErrorLogOptions = {}) {
    const errorLog: ErrorLog = {
      timestamp: Date.now(),
      message: typeof error === 'string' ? error : error.message,
      stack: typeof error === 'object' ? error.stack : undefined,
      context: options.context,
      userId: options.userId,
      metadata: options.metadata,
      severity: options.severity || 'medium',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      url: typeof window !== 'undefined' ? window.location.href : undefined
    }

    // Add to in-memory logs
    this.logs.push(errorLog)
    if (this.logs.length > this.maxLogs) {
      this.logs.shift() // Remove oldest
    }

    // Console log in development
    if (process.dev) {
      console.error(`[ErrorLogger] ${errorLog.severity.toUpperCase()}:`, errorLog)
    }

    // Send to external service (Sentry, LogRocket, etc.)
    this.sendToExternalService(errorLog)
  }

  /**
   * Log API errors specifically
   */
  logApiError(error: any, endpoint: string, method: string = 'GET') {
    this.log(error, {
      context: 'API',
      severity: this.getApiErrorSeverity(error),
      metadata: {
        endpoint,
        method,
        statusCode: error.statusCode || error.status,
        response: error.data || error._data
      }
    })
  }

  /**
   * Log authentication errors
   */
  logAuthError(error: Error | string, action: string) {
    this.log(error, {
      context: 'Authentication',
      severity: 'high',
      metadata: { action }
    })
  }

  /**
   * Log validation errors
   */
  logValidationError(error: Error | string, formName: string, fields?: string[]) {
    this.log(error, {
      context: 'Validation',
      severity: 'low',
      metadata: { formName, fields }
    })
  }

  /**
   * Get recent error logs
   */
  getRecentLogs(count: number = 10): ErrorLog[] {
    return this.logs.slice(-count)
  }

  /**
   * Clear all logs
   */
  clearLogs() {
    this.logs = []
  }

  /**
   * Determine API error severity
   */
  private getApiErrorSeverity(error: any): 'low' | 'medium' | 'high' | 'critical' {
    const statusCode = error.statusCode || error.status

    if (statusCode >= 500) return 'critical' // Server errors
    if (statusCode === 401 || statusCode === 403) return 'high' // Auth errors
    if (statusCode === 404) return 'low' // Not found
    if (statusCode >= 400) return 'medium' // Client errors

    return 'medium'
  }

  /**
   * Send error to external logging service
   * TODO: Integrate with Sentry, LogRocket, or custom service
   */
  private sendToExternalService(errorLog: ErrorLog) {
    // Example: Sentry integration
    // if (typeof window !== 'undefined' && window.Sentry) {
    //   window.Sentry.captureException(new Error(errorLog.message), {
    //     level: errorLog.severity,
    //     tags: {
    //       context: errorLog.context
    //     },
    //     extra: errorLog.metadata
    //   })
    // }

    // Example: Custom API endpoint
    // if (errorLog.severity === 'critical' || errorLog.severity === 'high') {
    //   $fetch('/api/v1/logs/error', {
    //     method: 'POST',
    //     body: errorLog
    //   }).catch(() => {
    //     // Silently fail - don't create infinite loop
    //   })
    // }
  }
}

// Singleton instance
const errorLogger = new ErrorLogger()

/**
 * Composable for error logging
 */
export const useErrorLogger = () => {
  const { user } = useAuth()

  const logError = (error: Error | string, options: ErrorLogOptions = {}) => {
    errorLogger.log(error, {
      ...options,
      userId: user.value?._id || options.userId
    })
  }

  const logApiError = (error: any, endpoint: string, method: string = 'GET') => {
    errorLogger.logApiError(error, endpoint, method)
  }

  const logAuthError = (error: Error | string, action: string) => {
    errorLogger.logAuthError(error, action)
  }

  const logValidationError = (error: Error | string, formName: string, fields?: string[]) => {
    errorLogger.logValidationError(error, formName, fields)
  }

  return {
    logError,
    logApiError,
    logAuthError,
    logValidationError,
    getRecentLogs: () => errorLogger.getRecentLogs(),
    clearLogs: () => errorLogger.clearLogs()
  }
}

export default errorLogger
