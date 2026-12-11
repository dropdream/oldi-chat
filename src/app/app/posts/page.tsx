'use client'

import { useShell } from '@/components/oldi/shell-context'
import { Composer } from '@/components/wall/Composer'
import { FeedSidebar, SortPanel, useFeedSort } from '@/components/wall/FeedColumns'
import { FeedList } from '@/components/wall/FeedList'
import { MentionsFeed } from '@/components/wall/MentionsFeed'

export default function PostsPage() {
  const { me } = useShell()
  const [sort, setSort] = useFeedSort()
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row lg:items-start">
        <div className="hidden w-52 shrink-0 lg:sticky lg:top-0 lg:block">
          <SortPanel sort={sort} onChange={setSort} variant="radios" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 lg:max-w-xl">
          <h1 className="text-2xl font-bold text-blue-700">Posts</h1>
          <div className="lg:hidden">
            <SortPanel sort={sort} onChange={setSort} variant="chips" />
          </div>
          <Composer userId={me.id} />
          {sort === 'menciones' ? <MentionsFeed /> : <FeedList sort={sort} />}
        </div>
        <FeedSidebar />
      </div>
    </div>
  )
}
