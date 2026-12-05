/**
 * Friends — a silly, optional overlay of the office dogs. Like the caption,
 * friends have a small URL contract shared by the live page ("/") and the
 * playground ("/playground") so a configured overlay rides along on the
 * shareable URL and renders identically in both places. A friend sits *behind*
 * the caption (the caption pill is `z-10`; the friend is unlayered), so
 * enabling both keeps the caption on top.
 *
 * Only one friend ever shows at a time. `friends` lists which ones are allowed
 * to appear; each request/shuffle picks one of them at random, then one of that
 * friend's photos at random (see {@link rollFriend}). Each photo carries its
 * own natural resting spot (edge, position, size), used whenever the URL/config
 * doesn't explicitly override that setting. `sides` is the set of edges the
 * friend is allowed to sit on — with one side picked, they sit there; with two
 * or more, one is chosen at random each time the config changes (a
 * side-selection roll, kept separate from the `random`-position roll below).
 *
 * URL params (all optional):
 *   friends=chico,abby    which friends may appear, comma-separated ids from
 *                         {@link FRIENDS}; one is picked at random per load
 *                         (unknown ids are dropped; none = no friend shown)
 *   friendSides=bottom,left  candidate edges, comma-separated — one is picked
 *                            at random when more than one is listed
 *                            (default: the picked photo's own edge; unknown
 *                            values are dropped)
 *   friendRandom=true     randomize position along whichever edge is picked;
 *                         `friendPos` is ignored (default false)
 *   friendPos=<0-100>     percent along the edge's axis, centered on the point
 *                         (default: the picked photo's own position; ignored
 *                         when friendRandom=true)
 *   friendSize=<5-60>     size as a percent of the frame's shorter side
 *                         (default: the picked photo's own size)
 *
 * Legacy aliases (from when Chico was the only friend), still honored so old
 * URLs keep working — each is only read when its `friend*` counterpart is
 * absent: `chico=true` (≈ `friends=chico`), `chicoSides`, `chicoRandom`,
 * `chicoPos`, `chicoSize`.
 */
import type {CSSProperties} from 'react'

/** Which edge of the frame a friend can sit on. */
export type FriendSide = 'top' | 'bottom' | 'left' | 'right'

export const FRIEND_SIDES: readonly FriendSide[] = [
  'top',
  'bottom',
  'left',
  'right'
]

/**
 * One friend photo and the resting spot it was shot/cropped for — its own
 * intrinsic pixel size (also `next/image`'s required width/height) and the
 * edge/position/size it defaults to when nothing in the URL/config overrides
 * that setting. A photo posed hanging down from the top, for instance, would
 * set `side: 'top'` here rather than relying on a bottom-posed photo getting
 * rotated onto the top edge.
 */
export interface FriendVariant {
  url: string
  width: number
  height: number
  side: FriendSide
  pos: number
  size: number
}

/** One friend: a URL-safe id (used in `friends=`), a display name, and their photos. */
export interface Friend {
  id: string
  name: string
  /** At least one photo — a friend with none has nothing to show. */
  variants: readonly [FriendVariant, ...FriendVariant[]]
}

/**
 * The friend roster, in a stable order (also the order `friends=` serializes
 * in). To add a friend, upload their photos (`scripts/upload-friend.mjs`) and
 * add an entry here — this array is the only place that needs to change. Use
 * transparent PNGs (JPG has no alpha channel), so they cut out cleanly over
 * the photo.
 */
export const FRIENDS: readonly Friend[] = [
  {
    id: 'chico',
    name: 'Chico',
    variants: [
      {
        url: 'https://ikytztnux2hjbem7.public.blob.vercel-storage.com/Chico_1.png',
        width: 1797,
        height: 1673,
        side: 'bottom',
        pos: 15,
        size: 25
      },
      {
        url: 'https://ikytztnux2hjbem7.public.blob.vercel-storage.com/Chico_2.png',
        width: 2056,
        height: 2330,
        side: 'top',
        pos: 15,
        size: 25
      }
    ]
  }
]

/** Look up a friend by id (only ever called with ids validated against {@link FRIENDS}). */
export function getFriend(id: string): Friend {
  return FRIENDS.find((f) => f.id === id) ?? FRIENDS[0]
}

/** Size clamp (percent of the frame's shorter side), so a hand-edited URL stays sane. */
export const MIN_FRIEND_SIZE = 5
export const MAX_FRIEND_SIZE = 60

/**
 * The normalized, validated friend configuration. `sides`/`pos`/`size` are
 * `undefined` when not explicitly set (by the URL or a playground edit) — that
 * means "use whichever photo gets picked's own default," resolved via
 * {@link resolvedFriendSides}/{@link resolvedFriendPos}/{@link resolvedFriendSize}
 * once a {@link FriendVariant} is known.
 */
export interface FriendConfig {
  /** Ids of the friends allowed to appear, in roster order. Empty = none shown. */
  friends: string[]
  /** Candidate edges; one is picked (at random, if there's more than one). */
  sides?: FriendSide[]
  /** Randomize position along the picked edge, ignoring `pos`. Defaults to false. */
  random: boolean
  /** Percent (0-100) along the picked edge's axis, centered on the point. */
  pos?: number
  /** Size as a percent (5-60) of the frame's shorter side. */
  size?: number
}

/** The raw search params we read, as delivered by Next's `searchParams`. */
export interface FriendParams {
  friends?: string
  friendSides?: string
  friendRandom?: string
  friendPos?: string
  friendSize?: string
  /** Legacy aliases — see the module doc. */
  chico?: string
  chicoSides?: string
  chicoRandom?: string
  chicoPos?: string
  chicoSize?: string
}

function isSide(value: string): value is FriendSide {
  return (FRIEND_SIDES as readonly string[]).includes(value)
}

/** Parse a comma-separated list into lowercase, de-duped, trimmed entries. */
function parseList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  ]
}

/** Parse a comma-separated side list, dropping unknowns; `undefined` if none given. */
function parseSides(value: string | undefined): FriendSide[] | undefined {
  if (!value) return undefined
  const sides = parseList(value).filter(isSide)
  return sides.length > 0 ? sides : undefined
}

/** Keep only known friend ids, in roster order. */
function normalizeFriendIds(ids: readonly string[]): string[] {
  return FRIENDS.filter((f) => ids.includes(f.id)).map((f) => f.id)
}

/** The enabled friend ids, from `friends=` or (absent that) legacy `chico=true`. */
function parseFriendIds(params: FriendParams): string[] {
  if (params.friends !== undefined) {
    return normalizeFriendIds(parseList(params.friends))
  }
  return params.chico?.toLowerCase() === 'true' ? ['chico'] : []
}

/** Parse a clamped percentage; `undefined` if not given. */
function parsePercent(
  value: string | undefined,
  min: number,
  max: number
): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  return Math.min(max, Math.max(min, Math.round(n)))
}

/** Turn raw URL params into a validated {@link FriendConfig}. */
export function parseFriendParams(params: FriendParams = {}): FriendConfig {
  const random = params.friendRandom ?? params.chicoRandom
  return {
    friends: parseFriendIds(params),
    sides: parseSides(params.friendSides ?? params.chicoSides),
    random: random?.toLowerCase() === 'true',
    pos: parsePercent(params.friendPos ?? params.chicoPos, 0, 100),
    size: parsePercent(
      params.friendSize ?? params.chicoSize,
      MIN_FRIEND_SIZE,
      MAX_FRIEND_SIZE
    )
  }
}

/** The edges a friend is allowed to sit on, falling back to the picked photo's own edge. */
export function resolvedFriendSides(
  config: FriendConfig,
  variant: FriendVariant
): FriendSide[] {
  return config.sides && config.sides.length > 0 ? config.sides : [variant.side]
}

/** A friend's position, falling back to the picked photo's own position. */
export function resolvedFriendPos(
  config: FriendConfig,
  variant: FriendVariant
): number {
  return config.pos ?? variant.pos
}

/** A friend's size, falling back to the picked photo's own size. */
export function resolvedFriendSize(
  config: FriendConfig,
  variant: FriendVariant
): number {
  return config.size ?? variant.size
}

/** Serialize a config back into a query string (e.g. for the "copy URL" box). */
export function friendParamsToQuery(config: FriendConfig): string {
  const q = new URLSearchParams()
  const friends = normalizeFriendIds(config.friends)
  if (friends.length === 0) return ''
  q.set('friends', friends.join(','))
  if (config.sides && config.sides.length > 0) {
    q.set('friendSides', config.sides.join(','))
  }
  if (config.random) q.set('friendRandom', 'true')
  // `pos` is meaningless while random, so only serialize it otherwise.
  if (!config.random && config.pos !== undefined) {
    q.set('friendPos', String(config.pos))
  }
  if (config.size !== undefined) q.set('friendSize', String(config.size))
  // URLSearchParams percent-encodes the commas; keep them readable.
  return q.toString().replaceAll('%2C', ',')
}

/** A resolved friend instance: who, which photo, which side, and how far along it. */
export interface FriendRoll {
  /** The friend's id (see {@link FRIENDS}). */
  friend: string
  /** Index into that friend's `variants`. */
  variant: number
  side: FriendSide
  pos: number
}

/** The roll's photo. */
export function rollVariant(roll: FriendRoll): FriendVariant {
  const {variants} = getFriend(roll.friend)
  return variants[roll.variant] ?? variants[0]
}

/** A deterministic starting roll: the first friend's first photo, at its own spot. */
export function initialFriendRoll(friendId = FRIENDS[0].id): FriendRoll {
  const variant = getFriend(friendId).variants[0]
  return {friend: friendId, variant: 0, side: variant.side, pos: variant.pos}
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

/**
 * Pick which side the friend actually shows on. With one candidate it's used
 * directly; with two or more, one is chosen at random — only one friend is
 * ever shown, so there's no picking "a couple" of the selected sides.
 *
 * `exclude`, if given, is left out of the draw when there's another option —
 * so re-rolling from a side that's currently showing (e.g. the playground's
 * Shuffle button) always lands somewhere new, instead of a coin-flip chance
 * of landing right back where it started with only two candidates.
 */
export function pickFriendSide(
  sides: FriendSide[],
  exclude?: FriendSide
): FriendSide {
  if (sides.length <= 1) return sides[0] ?? 'bottom'
  const candidates = exclude ? sides.filter((s) => s !== exclude) : sides
  return pickRandom(candidates.length > 0 ? candidates : sides)
}

/**
 * Pick which friend, and which of their photos, to show — the friend first
 * (each enabled friend equally likely, however many photos they have), then
 * one of their photos. `exclude`, if given, is the currently showing
 * friend/photo pair, left out of the draw when there's another option so a
 * forced re-roll always changes something visible.
 */
export function pickFriendPhoto(
  friendIds: readonly string[],
  exclude?: Pick<FriendRoll, 'friend' | 'variant'>
): Pick<FriendRoll, 'friend' | 'variant'> {
  const ids = normalizeFriendIds(friendIds)
  const pool = ids.length > 0 ? ids : [FRIENDS[0].id]
  const all = pool.flatMap((friend) =>
    getFriend(friend).variants.map((_, variant) => ({friend, variant}))
  )
  const candidates = exclude
    ? all.filter(
        (c) => c.friend !== exclude.friend || c.variant !== exclude.variant
      )
    : all
  const choices = candidates.length > 0 ? candidates : all
  const friend = pickRandom([...new Set(choices.map((c) => c.friend))])
  return pickRandom(choices.filter((c) => c.friend === friend))
}

/** Roll a fresh position (0-100). */
export function rollFriendPosition(): number {
  return Math.round(Math.random() * 100)
}

/**
 * Resolve a config into one {@link FriendRoll}, rolling only the parts that
 * are actually random: which friend and photo (see {@link pickFriendPhoto}),
 * the side (if multiple are candidates), and the position (if `config.random`
 * is on). Callers own when this runs so a render stays deterministic — the
 * live page rolls once per request; the playground rolls from state, only on
 * the interactions that should produce a new look.
 *
 * `previous`, if given, is the roll currently on screen — its side is excluded
 * from the redraw (see {@link pickFriendSide}), and its friend/photo is kept
 * as-is unless `rerollPhoto` is set (or that friend is no longer enabled) — so
 * incidental config edits (e.g. dragging the size slider) don't secretly swap
 * the photo out from under the side/pos roll, while an explicit reroll (e.g.
 * the playground's Shuffle button) can still draw a fresh one.
 */
export function rollFriend(
  config: FriendConfig,
  previous?: FriendRoll,
  {rerollPhoto = previous === undefined}: {rerollPhoto?: boolean} = {}
): FriendRoll {
  const keepPrevious =
    previous !== undefined &&
    !rerollPhoto &&
    config.friends.includes(previous.friend)
  const photo = keepPrevious
    ? {friend: previous.friend, variant: previous.variant}
    : pickFriendPhoto(config.friends, previous)
  const variant = rollVariant({...photo, side: 'bottom', pos: 0})
  return {
    ...photo,
    side: pickFriendSide(resolvedFriendSides(config, variant), previous?.side),
    pos: config.random
      ? rollFriendPosition()
      : resolvedFriendPos(config, variant)
  }
}

/**
 * How far to rotate the friend so their feet (not their head or side) are the
 * part touching the edge they're placed on — upside down at the top, sideways
 * at the left/right, upright at the bottom.
 */
function rotationForSide(side: FriendSide): number {
  switch (side) {
    case 'bottom':
      return 0
    case 'top':
      return 180
    case 'left':
      return 90
    case 'right':
      return -90
  }
}

/**
 * The two style objects needed to render a resolved friend:
 *
 * - `box`: the anchor — sized, positioned, and centered along its edge's axis
 *   (`pos`), with NO rotation. Left/right sides get the upright width/height
 *   swapped here, so the box's footprint already matches what they'll look
 *   like once rotated.
 * - `art`: centered inside `box` at the natural upright size, then rotated.
 *
 * Splitting these is what keeps the friend flush with the edge on left/right:
 * a photo isn't necessarily square (see its `height`/`width`), so a single
 * rotated element would leave a gap between the rotated content and the edge
 * it's anchored to — rotating a box doesn't change the box's own
 * (still-upright) layout size, only how its content is painted inside it.
 */
export interface FriendPlacement {
  box: CSSProperties
  art: CSSProperties
}

/**
 * A length in the friend sizing unit — `cqmin`, or `vmin` on WebKit too old
 * for container-query units (see `--friend-unit` in globals.css).
 */
function friendLength(n: number): string {
  return `calc(${n} * var(--friend-unit, 1cqmin))`
}

export function friendPlacement(
  {side, pos}: Pick<FriendRoll, 'side' | 'pos'>,
  size: number,
  variant: FriendVariant
): FriendPlacement {
  const aspect = variant.height / variant.width
  const rotated = side === 'left' || side === 'right'
  const width = rotated ? size * aspect : size
  const height = rotated ? size : size * aspect

  const box: CSSProperties = {
    position: 'absolute',
    width: friendLength(width),
    height: friendLength(height)
  }
  switch (side) {
    case 'bottom':
      Object.assign(box, {
        bottom: 0,
        left: `${pos}%`,
        transform: 'translateX(-50%)'
      })
      break
    case 'top':
      Object.assign(box, {
        top: 0,
        left: `${pos}%`,
        transform: 'translateX(-50%)'
      })
      break
    case 'left':
      Object.assign(box, {
        left: 0,
        top: `${pos}%`,
        transform: 'translateY(-50%)'
      })
      break
    case 'right':
      Object.assign(box, {
        right: 0,
        top: `${pos}%`,
        transform: 'translateY(-50%)'
      })
      break
  }

  const art: CSSProperties = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: friendLength(size),
    height: friendLength(size * aspect),
    transform: `translate(-50%, -50%) rotate(${rotationForSide(side)}deg)`
  }

  return {box, art}
}
