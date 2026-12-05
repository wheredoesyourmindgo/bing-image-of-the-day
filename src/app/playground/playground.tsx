'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import Image, {getImageProps} from 'next/image'
import Link from 'next/link'
import {AnimatePresence, motion} from 'motion/react'
import {Eye, Shuffle, X} from 'lucide-react'
import {Caption} from '@/components/caption'
import {FriendOverlay} from '@/components/friend'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import {CopyButton} from '@/components/CopyButton'
import {Avatar, AvatarFallback, AvatarImage} from '@/components/ui/avatar'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Field, FieldGroup, FieldLabel, FieldTitle} from '@/components/ui/field'
import {Label} from '@/components/ui/label'
import {Slider} from '@/components/ui/slider'
import {Switch} from '@/components/ui/switch'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {
  captionParamsToQuery,
  CaptionCorner,
  CaptionConfig,
  DEFAULT_CORNER,
  DEFAULT_OFFSET,
  MAX_OFFSET,
  MIN_OFFSET
} from '@/lib/caption'
import {
  friendParamsToQuery,
  initialFriendRoll,
  resolvedFriendPos,
  resolvedFriendSize,
  rollFriend,
  rollVariant,
  FRIENDS,
  Friend,
  FriendConfig,
  FriendRoll,
  FriendSide,
  MAX_FRIEND_SIZE,
  MIN_FRIEND_SIZE
} from '@/lib/friends'

/** How long the full-screen preview stays up before returning to the controls. */
const PREVIEW_SECONDS = 8

interface PlaygroundProps {
  imageUrl: string
  title: string
  copyright: string
  copyrightHref: string
}

const CORNER_OPTIONS: {value: CaptionCorner; label: string}[] = [
  {value: 'tl', label: 'Top left'},
  {value: 'tr', label: 'Top right'},
  {value: 'bl', label: 'Bottom left'},
  {value: 'br', label: 'Bottom right'}
]

const SIDE_OPTIONS: {value: FriendSide; label: string}[] = [
  {value: 'top', label: 'Top'},
  {value: 'bottom', label: 'Bottom'},
  {value: 'left', label: 'Left'},
  {value: 'right', label: 'Right'}
]

const DEFAULT_FRIEND_CONFIG: FriendConfig = {
  friends: [],
  random: false
}

/**
 * Each friend's avatar: their first photo, run through Next's image optimizer
 * at avatar size — the originals are full-resolution PNGs, far too heavy to
 * load just for a 32px circle.
 */
const FRIEND_AVATARS = new Map(
  FRIENDS.map((friend) => {
    const {url, width, height} = friend.variants[0]
    const {props} = getImageProps({
      src: url,
      width,
      height,
      alt: '',
      sizes: '32px'
    })
    return [
      friend.id,
      {src: props.src, srcSet: props.srcSet, sizes: props.sizes}
    ]
  })
)

export function Playground({
  imageUrl,
  title,
  copyright,
  copyrightHref
}: PlaygroundProps) {
  const [config, setConfig] = useState<CaptionConfig>({
    show: true,
    corner: DEFAULT_CORNER,
    x: DEFAULT_OFFSET,
    y: DEFAULT_OFFSET,
    wrap: false
  })
  const [friends, setFriends] = useState<FriendConfig>(DEFAULT_FRIEND_CONFIG)

  // The resolved friend/photo/side/position actually shown. Kept out of
  // `friends` (and the URL) and only ever rolled from a user interaction
  // (never at mount / in an effect), so the SSR and first-client render agree
  // — no hydration mismatch. Starts at the deterministic default (the roster's
  // first friend's first photo, at its own side and position).
  const [roll, setRoll] = useState<FriendRoll>(initialFriendRoll)

  // Re-roll when:
  // - a friend is newly checked: show them right away (a random photo of
  //   theirs), so checking a box visibly does something;
  // - the friend on screen is unchecked: pick again from whoever's left;
  // - the candidate sides change (a fresh side pick, if there's more than one)
  //   or random position turns on: side/position only — the photo stays put,
  //   see `rollFriend`'s `rerollPhoto`.
  // Other edits (pos/size, or random turning off) keep the current roll.
  const handleFriendsChange = useCallback(
    (next: FriendConfig) => {
      setFriends(next)
      const added = next.friends.find((id) => !friends.friends.includes(id))
      const shownWasRemoved =
        next.friends.length > 0 && !next.friends.includes(roll.friend)
      const sidesChanged = next.sides !== friends.sides
      const randomTurnedOn = next.random && !friends.random
      if (added) {
        setRoll(rollFriend({...next, friends: [added]}))
      } else if (shownWasRemoved) {
        setRoll(rollFriend(next))
      } else if (sidesChanged || randomTurnedOn) {
        setRoll(rollFriend(next, roll))
      }
    },
    [friends, roll]
  )

  const currentVariant = rollVariant(roll)

  // `roll` only holds outcomes that are actually random (which friend and
  // photo; the side pick, when ambiguous; the position, when
  // `friends.random`). For everything else, read straight from
  // `friends`/the current photo's own defaults so e.g. dragging the position
  // slider — which never triggers a re-roll above — shows up immediately,
  // instead of only taking effect the next time something re-rolls.
  const resolvedRoll: FriendRoll = {
    friend: roll.friend,
    variant: roll.variant,
    side:
      friends.sides && friends.sides.length > 1
        ? roll.side
        : (friends.sides?.[0] ?? currentVariant.side),
    pos: friends.random ? roll.pos : resolvedFriendPos(friends, currentVariant)
  }
  const friendSize = resolvedFriendSize(friends, currentVariant)

  const query = useMemo(
    () =>
      [captionParamsToQuery(config), friendParamsToQuery(friends)]
        .filter(Boolean)
        .join('&'),
    [config, friends]
  )

  return (
    <>
      <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            Image of the Day · playground
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Configure the display, preview it live, then copy the URL to use —
            the same settings drive the{' '}
            <Link href="/" className="underline underline-offset-4">
              live page
            </Link>
            .
          </p>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <Controls
            config={config}
            onChange={setConfig}
            friends={friends}
            friendRoll={resolvedRoll}
            friendSize={friendSize}
            onFriendsChange={handleFriendsChange}
          />

          <div className="flex min-w-0 flex-col gap-6">
            <PreviewPane
              config={config}
              friends={friends}
              friendRoll={resolvedRoll}
              imageUrl={imageUrl}
              title={title}
              copyright={copyright}
              copyrightHref={copyrightHref}
            />
            <ShuffleButton
              show={friends.friends.length > 0}
              onShuffle={() =>
                setRoll(rollFriend(friends, resolvedRoll, {rerollPhoto: true}))
              }
            />
            <motion.div layout transition={{duration: 0.2}}>
              <UrlBox query={query} />
            </motion.div>
          </div>
        </div>
      </main>

      <FullScreenPreview
        config={config}
        friends={friends}
        friendRoll={resolvedRoll}
        imageUrl={imageUrl}
        title={title}
        copyright={copyright}
        copyrightHref={copyrightHref}
      />
    </>
  )
}

function Controls({
  config,
  onChange,
  friends,
  friendRoll,
  friendSize,
  onFriendsChange
}: {
  config: CaptionConfig
  onChange: (next: CaptionConfig) => void
  friends: FriendConfig
  friendRoll: FriendRoll
  friendSize: number
  onFriendsChange: (next: FriendConfig) => void
}) {
  const placementIsDefault =
    config.corner === DEFAULT_CORNER &&
    config.x === DEFAULT_OFFSET &&
    config.y === DEFAULT_OFFSET

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Settings</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        <Section title="Caption">
          <ToggleRow
            id="show-caption"
            label="Show caption"
            checked={config.show}
            onChange={(show) => onChange({...config, show})}
          />

          <fieldset
            className="flex flex-col gap-4 disabled:opacity-50"
            disabled={!config.show}
          >
            <StackedField label="Corner">
              <div className="flex flex-col gap-2">
                <CornerToggleRow
                  options={CORNER_OPTIONS.slice(0, 2)}
                  corner={config.corner}
                  onChange={(corner) => onChange({...config, corner})}
                />
                <CornerToggleRow
                  options={CORNER_OPTIONS.slice(2, 4)}
                  corner={config.corner}
                  onChange={(corner) => onChange({...config, corner})}
                />
              </div>
            </StackedField>

            <OffsetSlider
              label="Horizontal offset"
              value={config.x}
              onChange={(x) => onChange({...config, x})}
            />
            <OffsetSlider
              label="Vertical offset"
              value={config.y}
              onChange={(y) => onChange({...config, y})}
            />

            <ToggleRow
              id="wrap-caption"
              label="Allow line breaks"
              checked={config.wrap}
              onChange={(wrap) => onChange({...config, wrap})}
            />

            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 self-start"
              disabled={placementIsDefault}
              onClick={() =>
                onChange({
                  ...config,
                  corner: DEFAULT_CORNER,
                  x: DEFAULT_OFFSET,
                  y: DEFAULT_OFFSET
                })
              }
            >
              Reset placement
            </Button>
          </fieldset>
        </Section>

        <Accordion className="-mt-2 overflow-visible rounded-none border-0">
          <AccordionItem
            value="friends"
            className="border-b-0 data-open:bg-transparent"
          >
            <AccordionTrigger className="-mx-2 px-2 py-0">
              Advanced
            </AccordionTrigger>
            <AccordionContent className="pt-4 pb-0">
              <FriendControls
                friends={friends}
                roll={friendRoll}
                size={friendSize}
                onChange={onFriendsChange}
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  )
}

/** The hidden "Friends" toy, tucked inside the Advanced accordion. */
function FriendControls({
  friends,
  roll,
  size,
  onChange
}: {
  friends: FriendConfig
  roll: FriendRoll
  size: number
  onChange: (next: FriendConfig) => void
}) {
  const sideCount = friends.sides?.length ?? 0
  const isDev = process.env.NODE_ENV === 'development'
  const placementIsDefault =
    friends.sides === undefined &&
    !friends.random &&
    friends.pos === undefined &&
    friends.size === undefined
  return (
    <Section title="Friends">
      <FriendPicker
        selected={friends.friends}
        onChange={(ids) => onChange({...friends, friends: ids})}
      />
      {friends.friends.length > 1 && (
        <p className="text-muted-foreground -mt-2 text-xs">
          One friend shows at a time, picked at random on each load.
        </p>
      )}

      <fieldset
        className="flex flex-col gap-4 disabled:opacity-50"
        disabled={friends.friends.length === 0}
      >
        {isDev && (
          <>
            <StackedField label="Sides">
              <ToggleGroup
                variant="outline"
                spacing={0}
                multiple
                value={friends.sides ?? [roll.side]}
                onValueChange={(value) => {
                  // An empty selection reverts to "auto" — whichever photo is
                  // showing uses its own default edge.
                  const sides = value as FriendSide[]
                  onChange({
                    ...friends,
                    sides: sides.length > 0 ? sides : undefined
                  })
                }}
                className="w-full"
              >
                {SIDE_OPTIONS.map(({value, label}) => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    aria-label={label}
                    className="flex-1"
                  >
                    <span className="text-xs">{label}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {sideCount > 1 && (
                <p className="text-muted-foreground text-xs">
                  With more than one side picked, the friend shows up on one of
                  them at random (separate from the random position option
                  below).
                </p>
              )}
            </StackedField>

            <ToggleRow
              id="friend-random"
              label="Random position"
              checked={friends.random}
              onChange={(random) => onChange({...friends, random})}
            />

            {!friends.random && (
              <PercentSlider
                label="Position"
                value={friends.pos ?? roll.pos}
                min={0}
                max={100}
                onChange={(pos) => onChange({...friends, pos})}
              />
            )}
          </>
        )}

        <PercentSlider
          label="Size"
          value={size}
          min={MIN_FRIEND_SIZE}
          max={MAX_FRIEND_SIZE}
          onChange={(size) => onChange({...friends, size})}
        />

        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 self-start"
          disabled={placementIsDefault}
          onClick={() =>
            onChange({
              ...friends,
              sides: undefined,
              random: false,
              pos: undefined,
              size: undefined
            })
          }
        >
          Reset placement
        </Button>
      </fieldset>
    </Section>
  )
}

/**
 * One checkbox card per friend in {@link FRIENDS} (avatar, name, photo count),
 * after ReUI's avatar card checkbox (c-checkbox-15). Checked friends are the
 * ones allowed to appear; the selection is kept in roster order.
 */
function FriendPicker({
  selected,
  onChange
}: {
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const toggle = (friend: Friend, checked: boolean) =>
    onChange(
      FRIENDS.filter((f) =>
        f.id === friend.id ? checked : selected.includes(f.id)
      ).map((f) => f.id)
    )

  return (
    <FieldGroup className="gap-2">
      {FRIENDS.map((friend) => {
        const photoCount = friend.variants.length
        return (
          <FieldLabel key={friend.id} className="relative p-0">
            <Field orientation="horizontal">
              <FieldTitle className="flex items-center gap-2">
                <Avatar>
                  <AvatarImage {...FRIEND_AVATARS.get(friend.id)} alt="" />
                  <AvatarFallback>{friend.name.charAt(0)}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col items-start">
                  <span className="text-sm font-semibold">{friend.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                  </span>
                </div>
              </FieldTitle>
              <Checkbox
                checked={selected.includes(friend.id)}
                onCheckedChange={(checked) => toggle(friend, checked)}
              />
            </Field>
          </FieldLabel>
        )
      })}
    </FieldGroup>
  )
}

/** A titled group of related settings. New setting groups slot in as siblings. */
function Section({title, children}: {title: string; children: ReactNode}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A label paired with an inline control (e.g. a switch), on one row. */
function ToggleRow({
  id,
  label,
  checked,
  onChange
}: {
  id: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id}>{label}</Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

/** A label stacked above its control. */
function StackedField({label, children}: {label: string; children: ReactNode}) {
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

/**
 * One row of a joined, toolbar-style toggle group (shared borders, rounded
 * only at the row's two ends) — full corner labels don't fit in a single row,
 * so {@link CORNER_OPTIONS} renders as two of these, split top/bottom.
 */
function CornerToggleRow({
  options,
  corner,
  onChange
}: {
  options: {value: CaptionCorner; label: string}[]
  corner: CaptionCorner
  onChange: (corner: CaptionCorner) => void
}) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={0}
      value={[corner]}
      onValueChange={(value) => {
        // Base UI toggle-groups carry an array; ignore the empty case so a
        // corner is always selected (radio-like).
        const next = value[0]
        if (next) onChange(next as CaptionCorner)
      }}
      className="w-full"
    >
      {options.map(({value, label}) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          className="flex-1"
        >
          <span className="text-xs">{label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function OffsetSlider({
  label,
  value,
  onChange
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <span className="text-muted-foreground font-mono text-xs">
          {value}px
        </span>
      </div>
      <Slider
        min={MIN_OFFSET}
        max={MAX_OFFSET}
        step={1}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
    </div>
  )
}

/** Like {@link OffsetSlider} but reads out a percentage over a caller-set range. */
function PercentSlider({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <span className="text-muted-foreground font-mono text-xs">
          {value}%
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
    </div>
  )
}

function PreviewPane({
  config,
  friends,
  friendRoll,
  imageUrl,
  title,
  copyright,
  copyrightHref
}: {
  config: CaptionConfig
  friends: FriendConfig
  friendRoll: FriendRoll
} & PlaygroundProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="@container-size relative aspect-video w-full overflow-hidden rounded-lg border">
        <Image
          fill
          quality={75}
          src={imageUrl}
          alt={title || 'Bing Image of the Day'}
          className="object-cover"
          sizes="(min-width: 1024px) 60vw, 100vw"
        />
        <FriendOverlay config={friends} roll={friendRoll} />
        <Caption
          config={config}
          copyright={copyright}
          copyrightHref={copyrightHref}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Live preview — offsets are shown in real pixels, so they look larger
        here than on a full-screen display. Use{' '}
        <span className="font-medium">Preview</span> for the true result.
      </p>
    </div>
  )
}

/** Fades in/out with the friend selection, so it's only offered when there's a friend to shuffle. */
function ShuffleButton({
  show,
  onShuffle
}: {
  show: boolean
  onShuffle: () => void
}) {
  return (
    <AnimatePresence mode="popLayout">
      {show && (
        <motion.div
          layout
          initial={{opacity: 0, y: -8}}
          animate={{opacity: 1, y: 0}}
          exit={{opacity: 0, y: -8}}
          transition={{duration: 0.2}}
          className="self-start"
        >
          <Button variant="outline" size="xs" onClick={onShuffle}>
            <Shuffle className="size-3.5" />
            Shuffle friend
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** window.location.origin never changes for the life of the page, so there's nothing to subscribe to. */
function subscribeToOrigin() {
  return () => {}
}

function UrlBox({query}: {query: string}) {
  // Origin is only known in the browser. useSyncExternalStore renders the SSR
  // snapshot ('') on the server and on the first client pass, then swaps in
  // the real origin through a normal (non-hydration) commit — no effect, no
  // hydration mismatch to suppress.
  const origin = useSyncExternalStore(
    subscribeToOrigin,
    () => window.location.origin,
    () => ''
  )

  const url = `${origin}${query ? `?${query}` : ''}`

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">URL to use</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="bg-muted flex items-center overflow-hidden rounded-md">
          <code className="min-w-0 flex-1 overflow-x-auto py-2 pl-3 font-mono text-sm whitespace-nowrap">
            {url || '…'}
          </code>
          <CopyButton
            variant="ghost"
            content={url}
            label="Copy URL"
            className="mr-1 shrink-0"
          />
        </div>
      </CardContent>
    </Card>
  )
}

function FullScreenPreview({
  config,
  friends,
  friendRoll,
  imageUrl,
  title,
  copyright,
  copyrightHref
}: {
  config: CaptionConfig
  friends: FriendConfig
  friendRoll: FriendRoll
} & PlaygroundProps) {
  const [open, setOpen] = useState(false)
  const [remaining, setRemaining] = useState(PREVIEW_SECONDS)

  const start = useCallback(() => {
    setRemaining(PREVIEW_SECONDS)
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!open) return

    const tick = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(tick)
          setOpen(false)
          return 0
        }
        return r - 1
      })
    }, 1000)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)

    return () => {
      clearInterval(tick)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <>
      <Button
        size="lg"
        onClick={start}
        className="fixed right-4 bottom-4 z-20 shadow-lg"
      >
        <Eye className="size-4" />
        Preview
      </Button>

      {open && (
        <div className="animate-in fade-in @container-size fixed inset-0 z-50 bg-black duration-300">
          <Image
            fill
            priority
            quality={100}
            src={imageUrl}
            alt={title || 'Bing Image of the Day'}
            className="object-cover"
          />
          <FriendOverlay config={friends} roll={friendRoll} />
          <Caption
            config={config}
            copyright={copyright}
            copyrightHref={copyrightHref}
          />

          <div className="absolute top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black/50 px-4 py-2 text-sm text-white backdrop-blur">
            <span className="flex items-center gap-1">
              <span>Returning in</span>
              <span className="font-mono tabular-nums">{remaining}s</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-xs hover:bg-white/25"
            >
              <X className="size-3" />
              Exit
            </button>
          </div>
        </div>
      )}
    </>
  )
}
