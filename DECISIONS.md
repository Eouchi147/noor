# NOOR: what the owner decided

Dated, newest first, in his words where the words matter. A decision here binds every
agent. `NOOR.md` holds the standing rules; this file holds the calls made along the way.

## 18 December 2026, the Atlas design

- **The owner chose the Atlas design and asked for the whole site to be redone in it.** Light
  ground, ink and teal, DM Sans and Literata. It replaces the night theme of 16 September; the
  five doors of that evening (Today, Qur'an, Story, Words, Search) are superseded.
- **The dock is Home, Ask, Qur'an, Path, Kids.** Home is the library: all 46 rooms in eight
  sections, a search, and a pop-up on each section that lists its rooms.
- **Every picture is painted art; code draws only interface.** The figures of the old rooms are
  the next item, not an exception to it.
- **No dark surfaces.** The site is light; `tests/atlas.mjs` measures a sample of 18 pages.
  The painted night scenes inside four children's games (the cradle, ark pairs, letters, strong)
  are art, not surfaces, and were left as they were; they sit above that line and are the owner's
  to rule on.
- **Infographics are restyled faithfully, with no controls added.**
- **The Mushaf's Day and Night toggle was removed with the night theme.** Awaiting the owner's
  word if he wants a night reading mode back.
- **The masjid session helper's content awaits the owner's review.** The page and its plan
  builder are built; what each activity says is not to be released unread.
- **Nothing is released until the owner says so.** The work sits on the branch
  `claude/project-thread-vt14ke`, seven commits after `f3141d4`; `main` still holds the old design.

## 16 September 2026, the evening

- **The words**: "you need to step it up with the videos story telling ... the text is
  cryptic ... we are trying to reach people with low IQ or people that are too busy to
  break their heads with complicated things ... rework everything to bring the overall
  quality up, not down." The writing law in `tools/films/TEMPLATE.md`; every brief
  rewritten to it and checked by the refuter; the retell test on every film.
- **The bells**: "relax with the bell sounds, they are too loud and too present, I said
  subtle, with reverb." The sound law: at most eight marks, about 9 dB quieter, felt,
  a long wet hall.
- **The light**: no hard edge anywhere ("gradual, even if small"); the plate's frame no
  longer clips a halo; every halo a radial fade under the strokes.
- **YouTube**: both shapes, the Short first, the 16:9 as an ordinary video with the
  story, "as long as it doesn't flag duplicate".
- **Sound in every film**: the score step had died on the Mac (scipy missing); fixed.

## 16 September 2026, the afternoon

- **The base template is locked** on the dark room ("good enough to be published ... lock
  this as the bare minimum, or the base template"): `tools/films/TEMPLATE.md`. The nine
  researched briefs are brought up to it, not shipped as they were.
- **Volume**: content for at least 90 days at two to four films a week, each taking a
  reel's slot in the rota or an extra slot where a network's daily limit has room.
- **Mac first**: "before we render on github I need to see the finished result by
  rendering it quick on my mac ... then you can even use the rendered one to upload on
  the system". The GitHub films workflow is the later path, not the first.
- **The posts**: the films are scheduled in the social machine like the reels, "routed
  to all the proper socials with the proper meta data specific to the social media it's
  posting to ... and a very long version description in order to have the full story
  there": the story from the library's own page, per network limits.
- **Facebook**: the duplicate sends and the page's zero reach diagnosed; the machine
  fixed and deployed; the second copies on the page are the owner's to delete; the
  follower base is the owner's to build.

## 16 September 2026, the morning (the owner's verdict on the night)

- The night's proof was rejected: "lagging and stuttery" (a 12 fps proof was handed
  over as the thing to watch), a voice that "sounds clearly like an AI voice with no
  rhythm", and a picture that "doesn't show a wall when the narrator talks about the light
  path going into the hole and on the opposite wall". "It is even worse than before when
  you used the SVG animated infographics from the website ... the illustrations on the
  website are accurate and simple. All I really want is a clean result."
- **The picture**: the site's SVG plate, animated (the plate engine). The 3D room is set
  aside.
- **The voice**: none. "Words, score and marks" until the owner records the lines; and
  the captions must be "smooth and slow fading in from transparent blur", never popping.
- **Delivery**: rendered on the owner's Mac (`./plates.sh plate-darkroom`), both shapes;
  the missing horizontal video was called out.
- No proof at a low frame rate is ever handed over as the thing to judge again.

## 16 September 2026, the night (Director's calls while the owner slept; the picture was overruled in the morning, the pipeline stands)

- The first prototype is "The dark room" (Ibn al-Haytham), first person, ten scenes, the
  words and facts from the Light `camera-obscura-dark-room` and heroes.html only.
- The engine keeps the frame exact browser renderer and puts the scene under it in the
  existing light layer (`web/lume.js`), rather than a new renderer.
- The spec's camera field of view is horizontal (`hfov`), so one spec composes both
  shapes; the stage converts it.
- A stand in voice (Piper, en-us-ryan-medium) speaks proofs and is marked as such; the
  owner's voice replaces it. The spec's music is the Suno score C.
- `music/`, `figs/`, `voice/` and renders stay out of the repository; the engine's code,
  specs, briefs and compiled chapters go in.
- "I am going to sleep, continue and finish everything possible from the masterplan. I
  want to be able to see major progress when I wake up."

## 16 September 2026

- **The workflow itself.** The Director orchestrates; specialists do the work: scout on
  Haiku, researcher and builder on Sonnet, refuter on Opus, debugger on Fable only for what
  the others failed at. "I should never have to decide which model to use. I will
  communicate only with you." No agent for a trivial fix; batch related work; never two
  agents on the same files at once; strict marching orders; concise reports, detail in
  files. Persistent state documents. The video engine rebuild waits until this works.
- **The change archive**: "a simple detailed line of what edit or implement or delete was
  made", accessible and downloadable from the admin console. Live as `changes.txt`.
- **/license**: "Remove." The Stripe subscription door and its code go.
- **tools/films**: stays; it is the base the engine is rebuilt from ("isn't it in the
  masterplan to rebuild the engine so I can generate on command?").
- **The orphan files**: "Go ahead, yes" to their removal by pull request.
- **Pinterest**: still waiting on Standard access; nudge them so they have not forgotten.
- **YouTube**: it seems to post properly every time; make sure.
- **Commits**: "you can commit yourself and do everything yourself, just let me know
  simply if you need me to do something you can't." Files still reach GitHub through the
  owner's browser (uploads and merges), never a push from the house.
- "Let me know with a pop up prompt if there is anything of importance or urgent."

## 15 September 2026

- "Ignore the last request, do what's in the PDF instead": `NOOR_Codex_Masterplan_2026.pdf`
  governs, in its implementation order; "make sure audit and correct everything first".
- Reels pull requests are merged by the house under the standing permission of 9
  September; the merge description carries the attribution lines.

## 9 September 2026 (from NOOR.md)

- The five daily cards are stories only (`social.cardsFeed` off); the reels keep the feed.
- The Codex reel retired: it praised the house and taught nothing.
- A reel leaves the shelf once every network has it.
- One muted, damped, cinematic drum in the beds; no daf; nothing at all under the Qur'an.
- The bar is five doors, no two alike: Today, Qur'an, Story, Words, Search.
- Language auto detect and per language SEO paused.

## Standing constraints (never relaxed)

No em dash or en dash anywhere. Nothing invented; every fact from source, sources on
screen. No symbol of another faith; no faces of prophets or companions. Journal anonymity
absolute. The owner types every secret himself. No `git push`, no remote, no local commit.
Every hand over is a simple organised page the owner can act on. Everything original; a
thing is used once. Delete permission on `NOOR Films` only.
