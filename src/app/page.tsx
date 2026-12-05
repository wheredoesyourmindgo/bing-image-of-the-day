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
