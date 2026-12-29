// 无文件权限要求。只在试玩构建里替换乐理模块读取的两个存储对象。
function store() {
  const data = new Map<string, string>()
  // 用于在覆盖示例前判断是否已有本页临时进度。
  return {
    get size() { return data.size },
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
    clear: () => { data.clear() },
  }
}
export const localStorage = store()
export const sessionStorage = store()
