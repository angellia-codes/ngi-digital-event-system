# Stage display setup (projector laptop)

> The screens show **English** by default (tap ID for Indonesian). This guide uses the Indonesian button names. English: KONFIRMASI = CONFIRM, TIDAK HADIR = NOT HERE, MULAI ACAK = START ROLL, STOP = STOP, BATALKAN ACAK = CANCEL ROLL, TAMPILKAN HADIAH = SHOW PRIZE, LAYAR KOSONG = BLANK SCREEN, UNDIAN BERIKUTNYA = NEXT DRAW, TERCATAT = RECORDED, KONFIRMASI SEMUA = CONFIRM ALL, CARI = LOOK UP.

Used at Rehearsal 2 (at the venue) and on 8 December. About 15 minutes.

## What you need

- A laptop with Chrome or Edge and a cable to the projector.
- **Its own internet connection**, separate from guest Wi-Fi: a phone hotspot or a cable. A crowded venue Wi-Fi is the most likely thing to slow the stage down.
- Power, and the laptop's sleep and screensaver turned off (the page also asks the screen to stay awake, but do both).
- A second device (tablet or laptop) charged and ready as a spare display. Two displays can be open at once; both are read-only.

## Steps

1. **Get the link.** Admin, Settings, Stage display, **Create display key**. The link is shown once. Copy it and keep it in the HR password manager. Making a new key signs out every open display.
2. **Open the link on the projector laptop.** The address bar changes to `…/stage` (the key disappears). The board shows the wordmark and "UNDIAN DIMULAI SEBENTAR LAGI". The cookie lasts 36 hours; opening the link again is always safe.
3. **Full screen.** Press **F** (or move the mouse and click "Layar penuh"). Set the laptop display to 1920 × 1080 or 1280 × 720, mirrored to the projector. The picture scales to any 16:9 screen; it is never cropped.
4. **Sound.** The laptop's audio goes into the venue mixer (ask the sound vendor for a channel). Press **S** (or click "Aktifkan suara") once; you hear a short beep and the button turns to "Suara aktif" once the cue files are loaded. Browsers refuse audio until someone clicks, so this must be done on the day, and again after any reload. The stage then plays its own cues (table below). Set the laptop volume to 100% and let the vendor set the level on the mixer during the test draw.
5. **Look.** If the projector is dim or washes out colours, tick **Projector-safe look** in Admin, Settings, Stage display (flat black, white names, no glows; the sound cues still play). Decide at Rehearsal 2, on the real projector, and leave it.
6. **Connection check.** On the MC phone, open the draw screen. The dot at the top turns green ("LAYAR PANGGUNG TERHUBUNG") within about 15 seconds. Pink means no heartbeat for 15 seconds or more.
7. **Test a draw** (rehearsal mode only, never after Go live): MC taps TAMPILKAN HADIAH, then MULAI ACAK (numbers spin on the screen; nobody is picked yet), then STOP (the winner is picked at that tap and the number lands), then KONFIRMASI. Check that the number is readable from the back row, the name appears only after KONFIRMASI, and nothing says "selamat" or "congratulations".

## Sound cues the stage plays by itself

These play automatically from the draw and the awards. Nobody plays them by hand.

| When | Sound |
| :---- | :---- |
| MULAI ACAK (numbers spin) | Looping snare roll, as long as the spin runs |
| STOP (number lands) | Roll stops, cymbal crash |
| BATALKAN ACAK | Roll stops, silent |
| A number lands with no roll (reduced effects) | Short TV-static flip |
| KONFIRMASI (one winner or a whole batch) | Winner stinger + crowd cheer |
| TIDAK HADIR | Old-TV power-off zap |
| Awards: an award title appears (or is re-shown) | Short TV-static flip |
| Awards: REVEAL | Winner stinger + crowd cheer |
| Awards: REVEAL of Best Employee of the Year | Confetti cannon + stinger + cheer |
| Standby / closing title, prize shown, videos | Silent |

Reopening or reloading the display never plays a cue for what is already on screen.

## Sound board (Admin → Sound)

Every other cue (opening, BOD walk-up/walk-off and speech background, MC transitions, awards background and extra
hits, GOT intro/outro, closing) is played by the **HR sound operator** from **Admin → Sound** on a phone or a laptop
that is **not** the stage laptop. The stage laptop plays the cue through the PA; the sound vendor only runs the mics
and the DJ.

1. On the stage laptop, after step 4, wait until the sound button stops counting (`Suara aktif`, no `n/19`): every
   cue is then stored on the laptop.
2. On the operator's device, open Admin → Sound. The top card must read **Connected · Sound ON**. "Sound OFF" means
   step 4 was not done (or the stage page was reloaded): press S on the stage laptop again.
3. Tap a cue to play it; ■ fades it out over a second. Backgrounds loop until stopped, and starting one fades the
   other out. **■ Stop all sounds** fades everything out, including a running door-prize roll.
4. If the connection drops, a tap is still played when it arrives within 5 seconds; older taps are skipped rather
   than played late.

## Messages on a black page

| Message | Meaning | Do this |
| :---- | :---- | :---- |
| Buka link layar panggung dari Admin → Settings. | No valid cookie | Open the display link from the password manager |
| Kunci layar tidak valid. | Wrong or old key | Open the current link; if lost, make a new key |
| Terlalu banyak percobaan. Tunggu beberapa menit. | 20 wrong keys from this network | Wait 5 minutes, then use the right link |
| Kunci layar belum dibuat. | No key yet | Admin, Settings, Create display key |
| Koneksi bermasalah. Muat ulang halaman. | Database did not answer | Reload (F5) |
| Kunci layar sudah diganti. (over the board) | Someone made a new key | Open the new link |

## Good to know

- Reloading the page is harmless: it rebuilds the screen from the database. A winner already confirmed stays on screen.
- If the stage lags, the MC phone is unaffected. The MC can read the number and name from the phone.
- If Realtime is blocked on the network, the page polls every 3 seconds on its own; the delay is a few seconds, not a failure.

## Stage videos (background loops)

Nine silent loops can play on the stage display: Welcome, Synthwave Sunset, Retro TV, Neon City, Sunset, Candid Cam, the two BOD speech backgrounds (Elle Georgiou, Made Bagia Arsana), and Neon Dancer (dance / party segment). They are controlled from **Admin → Stage videos** only.

**Once, before Rehearsal 1:** upload the nine MP4s in the Supabase dashboard → Storage → bucket `stage-videos`, with exactly these names:

| Loop | File name |
| :---- | :---- |
| Welcome | `nf26-welcome.mp4` |
| Synthwave Sunset | `nf26-synthwave-sunset.mp4` |
| Retro TV | `nf26-retro-tv.mp4` |
| Neon City | `nf26-neoncity.mp4` |
| Sunset | `nf26-sunset.mp4` |
| Candid Cam | `nf26-candid-cam-v2.mp4` |
| BOD — Elle Georgiou | `nf26-bod-elle-georgiou.mp4` |
| BOD — Made Bagia Arsana | `nf26-bod-made-bagia-arsana.mp4` |
| Neon Dancer | `nf26-neon-dancer.mp4` |

Each file must be under 50 MB. To replace a file, upload it under a **new** name (e.g. `-v2`) and ask for the app to point at it, then on the projector laptop click **Videos 9/9 ready** (bottom-left; move the mouse) to download them again. A same-name upload can keep playing the old copy from the laptop and CDN caches.

**On the day:**

1. Open the stage link at least 10 minutes early on the event connection (hotspot or cable). The laptop downloads all nine loops in the background. Move the mouse: the button bottom-left must say **Videos 9/9 ready** before doors open. After that the loops play from the laptop itself, even if the internet drops.
2. Admin → Stage videos → **▶ Play** on a loop. It appears within a second or two and repeats until you stop it. Tap another loop's Play to switch straight to it.
3. **■ Stop video** returns the screen to the draw board.
4. When the MC taps SHOW PRIZE, the draw takes the screen automatically. Play is refused while a number is waiting for the MC's confirmation.

A loop always fills as much of the screen as it can without cropping. Loops made for the LED wall (1520 × 640) fill the wall edge to edge; on a 16:9 projector they show with black bars above and below.

## Awards images

The Nourish Awards show on the stage display as 15 images. They are made in Canva, exported as PNG, and uploaded on **Admin → Awards**. The stage laptop downloads them like the videos, so they play even if the internet drops.

**Once, before Rehearsal 1:** export every page as **PNG at 1520 × 640** and upload it on `/admin/awards` in its slot.

| Image | Canva file | Page |
| :---- | :---- | :---- |
| Awards title | Deck "Nourish Awards 2026" | 10 |
| MVP of Department, winners | Deck "Nourish Awards 2026" | 3 |
| Social Butterfly, winners | Deck "Nourish Awards 2026" | 4 |
| Nourish Heart, winners | Deck "Nourish Awards 2026" | 5 |
| Unsung Hero, winners | Deck "Nourish Awards 2026" | 6 |
| Breakthrough, winners | Deck "Nourish Awards 2026" | 7 |
| Google Review, winners | Deck "Nourish Awards 2026" | 8 |
| Best Employee of the Year, winners | Deck "Nourish Awards 2026" | 9 |
| MVP of Department, title | Design "Nourish Awards 2026 — Stage titles (do not present)" | 1 |
| Social Butterfly, title | same design | 2 |
| Nourish Heart, title | same design | 3 |
| Unsung Hero, title | same design | 4 |
| Breakthrough, title | same design | 5 |
| Google Review, title | same design | 6 |
| Best Employee of the Year, title | same design | 7 |

Deck pages 1 and 2 are not used.

**Upload limits:** PNG or JPEG, LED shape 1520 × 640, at most 4 MB per image. If an export is over 4 MB, export that page again as JPEG and upload that.

**To change a name or photo:** fix it in Canva, export that page again, then **Replace** on Admin, Awards. The stage swaps by itself, even if that page is on screen.

**Never open Admin → Awards on the stage laptop or on any screen that feeds the LED or a projector — it shows all winner images.**

**MC notes:** type the words the MC says for each award on Admin, Awards. They show on the MC phone, Awards tab.

**On the day:**

1. With the stage link open on the event connection, move the mouse. The counter bottom-left must say **Awards 15/15** (next to **Videos 9/9 ready**) before doors open. If it says less, click it to download again.
2. Admin, Awards has the same stage controls as the MC phone, with English labels: **START AWARDS**, **SHOW: <award>**, **REVEAL**, **NEXT: <award>**, **CLOSING**, **CLEAR**. (MC phone: MULAI AWARDS, TAMPILKAN, REVEAL, BERIKUTNYA, CLOSING, CLEAR STAGE.) Use the admin page as the backup when no MC phone works.
3. A live door-prize draw blocks the award buttons until it is finished.
4. Images fill the screen without cropping. On the LED wall (1520 × 640) they fill it edge to edge; on a 16:9 screen they show with black bars above and below.
5. **Backup:** keep the Canva deck "Nourish Awards 2026" (or its PowerPoint export) on a spare laptop. If the stage laptop or the connection fails, the LED vendor switches the wall to it.
