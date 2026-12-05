import Image from 'next/image'
import {Caption} from '@/components/caption'
import {FriendOverlay} from '@/components/friend'
import {parseCaptionParams, type CaptionParams} from '@/lib/caption'
import {parseFriendParams, rollFriend, type FriendParams} from '@/lib/friends'
import {getPhotoOfTheDay} from '@/lib/bing'

type HomeProps = {
  searchParams?: Promise<CaptionParams & FriendParams>
}

export default async function Home({searchParams}: HomeProps) {
  const [{imageUrl, copyright, copyrightHref, title}, params] =
    await Promise.all([getPhotoOfTheDay(), searchParams])

  const config = parseCaptionParams(params)
  const friends = parseFriendParams(params)
  // Rolled fresh per request (this page isn't hydrated): picks one of the
  // enabled friends and one of their photos at random, a side at random when
  // multiple are candidates, and a position when `friendRandom=true`.
  const friendRoll = rollFriend(friends)

  return (
    // `[container-type:size]` makes the frame a size container so a friend can
    // size themselves in `cqmin` (percent of the shorter side). It's pinned to
    // the window with `fixed inset-0` and clips the oversized photo below.
    <main className="@container-size fixed inset-0 overflow-hidden">
      {/*
       * Paint the page's root (canvas) background black on this page only, so
       * the moment before the photo arrives reads as black rather than the
       * light theme's white. React hoists this into <head>.
       */}
      <style href="photo-page-canvas" precedence="default">
        {'html{background-color:#000}'}
      </style>
      {/*
       * The photo overhangs the frame by a few pixels on every side. Older
       * WebKit (e.g. the system WebKit Plash uses on older macOS) paints a thin
       * light border around an image while it's loading, which CSS can't style
       * (https://bugs.webkit.org/show_bug.cgi?id=243601). Over a full-bleed
       * photo it showed as a white outline on all four edges; overhanging
       * pushes that border outside the visible area.
       */}
      <div className="absolute -inset-1">
        <Image
          fill
          priority
          quality={100}
          src={imageUrl}
          alt={title || 'Bing Image of the Day'}
          className="object-cover"
        />
      </div>

      {/* The friend sits behind the caption (which is z-10). */}
      <FriendOverlay config={friends} roll={friendRoll} />

      <Caption
        config={config}
        copyright={copyright}
        copyrightHref={copyrightHref}
      />
    </main>
  )
}
