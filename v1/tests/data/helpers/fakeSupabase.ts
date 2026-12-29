import type {
  PostgrestErrorLike,
  SupabaseClientLike,
  SupabaseFilterLike,
  SupabaseInsertLike,
  SupabaseResponse,
} from '../../../apps/web/src/data/supabaseProvider'

export interface FakeCall {
  table: string
  op: 'select' | 'insert'
  columns?: string
  filters: [string, unknown][]
  order?: { column: string; ascending?: boolean }
  payload?: Record<string, unknown>
  single?: 'single' | 'maybeSingle'
}

export type FakeHandler = (
  call: FakeCall,
) => SupabaseResponse<unknown> | Promise<SupabaseResponse<unknown>>

export interface FakeSupabase {
  client: SupabaseClientLike
  calls: FakeCall[]
  setHandler(next: FakeHandler): void
  setUser(user: { id: string; email?: string | null } | null): void
}

type FilterResult = SupabaseResponse<unknown[] | null>

function createBuilder(
  call: FakeCall,
  run: (call: FakeCall) => Promise<SupabaseResponse<unknown>>,
): SupabaseFilterLike {
  const filter = {
    eq(column: string, value: unknown) {
      call.filters.push([column, value])
      return filter
    },
    order(column: string, options?: { ascending?: boolean }) {
      call.order = { column, ascending: options?.ascending }
      return filter
    },
    maybeSingle() {
      call.single = 'maybeSingle'
      return run(call) as Promise<SupabaseResponse<unknown | null>>
    },
    single() {
      call.single = 'single'
      return run(call) as Promise<SupabaseResponse<unknown>>
    },
    then(
      onfulfilled?: ((value: FilterResult) => unknown) | null,
      onrejected?: ((reason: unknown) => unknown) | null,
    ) {
      return (run(call) as unknown as Promise<FilterResult>).then(onfulfilled, onrejected)
    },
  }
  return filter as unknown as SupabaseFilterLike
}

function createInsertBuilder(
  call: FakeCall,
  run: (call: FakeCall) => Promise<SupabaseResponse<unknown>>,
): SupabaseInsertLike {
  const insert = {
    select(columns?: string) {
      call.columns = columns
      return createBuilder(call, run)
    },
    then(
      onfulfilled?: ((value: FilterResult) => unknown) | null,
      onrejected?: ((reason: unknown) => unknown) | null,
    ) {
      return (run(call) as unknown as Promise<FilterResult>).then(onfulfilled, onrejected)
    },
  }
  return insert as unknown as SupabaseInsertLike
}

/** 可编程的 supabase-js 替身：记录调用，按测试提供的 handler 返回结果。 */
export function createFakeSupabase(options: {
  user?: { id: string; email?: string | null } | null
  userError?: PostgrestErrorLike | null
  handler?: FakeHandler
} = {}): FakeSupabase {
  const calls: FakeCall[] = []
  let user = options.user === undefined ? null : options.user
  let userError = options.userError ?? null
  let handler: FakeHandler =
    options.handler ?? (() => ({ data: null, error: null }))

  const run = async (call: FakeCall) => handler(call)

  const client: SupabaseClientLike = {
    auth: {
      async getUser() {
        return {
          data: { user },
          error: userError,
        }
      },
    },
    from(table: string) {
      return {
        select(columns?: string) {
          const call: FakeCall = { table, op: 'select', columns, filters: [] }
          calls.push(call)
          return createBuilder(call, run)
        },
        insert(payload: Record<string, unknown>) {
          const call: FakeCall = { table, op: 'insert', filters: [], payload }
          calls.push(call)
          return createInsertBuilder(call, run)
        },
      }
    },
  }

  return {
    client,
    calls,
    setHandler(next) {
      handler = next
    },
    setUser(next) {
      user = next
    },
  }
}

export function findCalls(fake: FakeSupabase, table: string, op: FakeCall['op']) {
  return fake.calls.filter(call => call.table === table && call.op === op)
}
