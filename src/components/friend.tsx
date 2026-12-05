import Image from 'next/image'
import {
  friendPlacement,
  resolvedFriendSize,
  rollVariant,
  type FriendConfig,
  type FriendRoll
} from '@/lib/friends'

interface FriendOverlayProps {
  config: FriendConfig
  /**
   * The resolved friend/photo/side/position to render. The caller owns the
   * roll so a render stays deterministic (the live page rolls once per
   * request; the playground keeps it in state, only re-rolling on the
   * interactions that warrant it).
   */
  roll: FriendRoll
}

/**
 * The optional office-dog overlay — only ever one friend at a time, sized in
 * `cqmin` (percent of the frame's shorter side), so the parent frame MUST
 * establish a size container (`[container-type:size]`). Sits behind the
 * caption pill and never intercepts clicks, so an enabled caption stays usable.
 */
export function FriendOverlay({config, roll}: FriendOverlayProps) {
  if (config.friends.length === 0) return null

  const variant = rollVariant(roll)
  const size = resolvedFriendSize(config, variant)
  const {box, art} = friendPlacement(roll, size, variant)

  return (
    <div
      aria-hidden
      style={box}
      className="pointer-events-none absolute select-none"
    >
      <div style={art}>
        <Image
          src={variant.url}
          alt=""
          width={variant.width}
          height={variant.height}
          className="size-full drop-shadow-lg"
          sizes="60vw"
        />
      </div>
    </div>
  )
}
