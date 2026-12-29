import { createContext, useContext, type ReactNode } from 'react'
import type { DataProvider } from '@solfege/core/practice'

const DataProviderContext = createContext<DataProvider | null>(null)

/**
 * 由主控在会话确定后注入 provider：
 * 云端 → SupabaseDataProvider；本机演示 → LocalDataProvider；登出 → 不挂载。
 */
export function DataProviderScope({
  provider,
  children,
}: {
  provider: DataProvider
  children: ReactNode
}) {
  return <DataProviderContext.Provider value={provider}>{children}</DataProviderContext.Provider>
}

export function useDataProvider(): DataProvider {
  const provider = useContext(DataProviderContext)
  if (!provider) {
    throw new Error('useDataProvider 必须在 DataProviderScope 内使用')
  }
  return provider
}
