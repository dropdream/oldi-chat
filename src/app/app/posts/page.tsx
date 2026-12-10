'use client'

import { useShell } from '@/components/oldi/shell-context'
import { Composer } from '@/components/wall/Composer'
import { PostList, Trending } from '@/components/wall/ProfileWall'

export default function PostsPage() {
  const { me } = useShell()
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-bold text-blue-700">Posts</h1>
        <Composer userId={me.id} />
        <Trending />
        <PostList />
      </div>
    </div>
  )
}
