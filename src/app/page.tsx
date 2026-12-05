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
    // size themselves in `cqmin` (percent of the shorter side). `fixed inset-0`
    // pins the frame to the window's actual edges; `h-screen w-screen` sized it
    // from viewport units instead, which some WebKit views (e.g. Plash) round
    // a hair short, leaving the page background showing as a thin outline.
    <main className="@container-size fixed inset-0">
      {/*
       * Paint the page's root (canvas) background black on this page only.
       * When a web view is resized or repainted before the page re-lays out
       * (Plash does this as a desktop wallpaper), WebKit fills the uncovered
       * area with the root background — white in the light theme — showing up
       * as a thin outline around the photo. It's also what shows before the
       * photo has downloaded. React hoists this into <head>.
       */}
      <style href="photo-page-canvas" precedence="default">
        {'html{background-color:#000}'}
      </style>
      <Image
        fill
        priority
        quality={100}
        src={imageUrl}
        alt={title || 'Bing Image of the Day'}
        className="object-cover"
      />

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
