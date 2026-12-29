import { Navigate, useParams } from 'react-router-dom'
import { findLevel } from './levels'
import { TheoryPage } from './TheoryPage'

/** /theory/:levelId 的路由入口；未知关卡回到列表，不渲染空白页。 */
export function TheoryLevelRoute({ withStudio = true }: { withStudio?: boolean }) {
  const { levelId } = useParams()
  const level = findLevel(levelId)
  if (!level) return <Navigate to="/theory" replace />
  // 换关后重建组件。概念预览保留旧稿，开始新关前再确认是否替换。
  return <TheoryPage key={level.id} level={level} withStudio={withStudio} />
}
