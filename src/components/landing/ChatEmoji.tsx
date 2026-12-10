/** Emoji 💬 (Fluent Emoji 3D, MIT) usado como marca de Oldi Chat. */
export function ChatEmoji({ size = 120 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/chat-3d.webp" alt="" aria-hidden="true" width={size} height={size} draggable={false} />
  );
}

export default ChatEmoji;
