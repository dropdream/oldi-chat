// Logo de Oldi Chat: emoji 💬 (Fluent Emoji 3D, MIT) servido desde /public/brand.
// Se mantiene el nombre BuddyLogo como alias para no romper importaciones existentes.
export function ChatLogo({ size = 48, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/chat-3d.webp"
      alt=""
      aria-hidden
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size, objectFit: 'contain' }}
      draggable={false}
    />
  )
}

export const BuddyLogo = ChatLogo
