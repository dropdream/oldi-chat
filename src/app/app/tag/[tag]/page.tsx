'use client'

import { useParams } from 'next/navigation'

import { PostList } from '@/components/wall/ProfileWall'

export default function TagPage() {
  const { tag } = useParams<{ tag: string }>()
  const t = decodeURIComponent(tag)
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-bold text-blue-700">#{t}</h1>
        <PostList tag={t} />
      </div>
    </div>
  )
}
