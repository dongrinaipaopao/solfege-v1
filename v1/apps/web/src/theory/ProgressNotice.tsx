import { Link } from 'react-router-dom'
import type { visitStudio } from './storage'

export function ProgressNotice({ issue }: { issue: ReturnType<typeof visitStudio>['issue'] }) {
  if (!issue) return null
  return (
    <p className="progress-notice" role="alert">
      {issue === 'damaged' ? (
        <>本机进度无法完整读取，已暂停保存以保护原记录。<Link to="/theory/report#learning-backup-title">去学习报告查看副本</Link></>
      ) : issue === 'temporary'
        ? '课表暂未保存。请检查可用空间，重新进店后再排特别课。'
        : '浏览器拒绝访问本机记录。请检查存储权限，本次进度暂时无法保存。'}
    </p>
  )
}
