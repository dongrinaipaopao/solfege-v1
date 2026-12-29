/** DataProvider 的统一错误类型，便于 UI 区分“输入错误 / 需登录 / 冲突 / 存储不可用”。 */
export type DataErrorCode =
  | 'validation'
  | 'auth-required'
  | 'session-changed'
  | 'conflict'
  | 'access'

export class DataError extends Error {
  readonly code: DataErrorCode

  constructor(code: DataErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'DataError'
    this.code = code
  }
}

export class DataValidationError extends DataError {
  readonly field: string

  constructor(field: string, message: string, options?: { cause?: unknown }) {
    super('validation', message, options)
    this.name = 'DataValidationError'
    this.field = field
  }
}

export class AuthRequiredError extends DataError {
  constructor(message = '需要登录后才能访问练习数据', options?: { cause?: unknown }) {
    super('auth-required', message, options)
    this.name = 'AuthRequiredError'
  }
}

/**
 * 云端账号在操作期间发生变化（换号 / 另一标签页退出）。
 *
 * provider 会先把自己标记为失效再抛错，之后不再发起任何读写，
 * 调用方应丢弃当前页面并回到登录/演示入口。
 */
export class SessionChangedError extends DataError {
  constructor(
    message = '登录账号已变更，请用当前账号重新进入',
    options?: { cause?: unknown },
  ) {
    super('session-changed', message, options)
    this.name = 'SessionChangedError'
  }
}

export class DataConflictError extends DataError {
  constructor(message = '同一练习 ID 已存在且内容不同', options?: { cause?: unknown }) {
    super('conflict', message, options)
    this.name = 'DataConflictError'
  }
}

export class DataAccessError extends DataError {
  constructor(message = '数据存储不可用', options?: { cause?: unknown }) {
    super('access', message, options)
    this.name = 'DataAccessError'
  }
}
