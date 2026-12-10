'use client'

import { useShell } from '@/components/oldi/shell-context'
import { ProfileWall } from '@/components/wall/ProfileWall'
import { WallSidebar } from '@/components/wall/WallSidebar'

export default function MyWallPage() {
  const { me } = useShell()
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 lg:flex-row lg:items-start">
        <div className="min-w-0 max-w-xl flex-1">
          <ProfileWall userId={me.id} editable trending={false} />
        </div>
        <WallSidebar />
      </div>
    </div>
  )
}
