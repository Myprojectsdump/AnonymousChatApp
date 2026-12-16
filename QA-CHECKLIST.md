# Amaze Chat: QA checklist

Each ticked line is one action that was carried out and checked automatically, with two or three simulated people (a phone and desktops) in real Chrome, on a local copy of the server.

| Suite | Passed | Failed | Where |
|---|---|---|---|
| Chat, encryption, matching, messages, games, translation, swipe | 138 | 0 | Browser |
| Friends, presence, karma, links, settings, install | 129 | 1 | Browser |
| Safety: human check, link shield, bans, reports, avoid, usernames | 23 | 1 | Browser |
| Alerts on a closed app, top banner, sound | 33 | 0 | Browser |
| Games and friend cards | 19 | 1 | Browser |
| Profiles, bell, friends and history, offline notes | 56 | 0 | Browser |
| Premium and invites | 10 | 3 | Browser |
| Conversation tips | 5 | 0 | Browser |
| Tonight's Vibe, waiting poll, share cards | 67 | 0 | Browser |
| Landing pages and offline start | 28 | 0 | Browser |
| Search engine data, headers and files | 52 | 0 | Plain requests |
| Database rules and attacks, 300 people at once | 350 | 0 | Postgres 17 |

## Still open

- [ ] Run the updated `supabase/migration.sql` in the Supabase SQL Editor
- [ ] Create the Edge Function `push` from `supabase/functions/push/index.ts`, with "Verify JWT" off
- [ ] A real alert on a real phone (the push services themselves were simulated)
- [ ] A real iPhone and a real Android phone (only simulated so far)
- [ ] Have a lawyer check `src/content/legal.ts`

## Chat, encryption, matching, messages, games, translation, swipe

### Terms

- [x] no entry without the tick
- [x] Escape cannot dismiss the gate
- [x] no account before acceptance
- [x] server maintenance shows an error and a retry
- [x] both phones have their own anonymous user

### Lobby

- [x] dice changes the face, not the name
- [x] no sideways scroll on mobile
- [x] edits reach public.users, tags normalised

### Name

- [x] username saved

### Search

- [x] queued with the key in the vault

### Edit

- [x] queue row has the new filters, paused tag left out
- [x] joined_at unchanged
- [x] pending ECDH key NOT rotated (vault and queue)
- [x] message loaded into the composer with a banner
- [x] live on the other phone with (edited)
- [x] fresh IV and ciphertext in the database, same position
- [x] draft is back afterwards
- [x] failure keeps the text and says so

### Fallback

- [x] notice appears after 8 s
- [x] first call strict, later call global, always the same key

### Rpc

- [x] no p_user_id argument

### Trending

- [x] B sees the live tag count

### Cancel

- [x] queue row removed
- [x] new search reuses the unused key

### General

- [x] closing the tab leaves the queue
- [x] terms are not asked again
- [x] only local servers were contacted
- [x] no unexpected console errors or dialogs

### Match

- [x] B enters the chat
- [x] A enters by Realtime
- [x] shared interest recorded
- [x] identical fingerprint 📻🍦🔌🥔
- [x] pending keys promoted to the chat id
- [x] alias shown as plain text

### Live

- [x] B receives
- [x] A receives

### Xss

- [x] shown as literal text
- [x] no element created

### Composer

- [x] Shift+Enter makes a new line
- [x] over the limit cannot be sent

### Order

- [x] same on both phones, no duplicates

### Database

- [x] only ciphertext, unique IVs
- [x] stickers, GIFs and games are only ciphertext

### Reload

- [x] both return to the chat
- [x] messages intact on both
- [x] same fingerprint
- [x] live messages still work
- [x] sticker, GIF and revealed games intact

### Hold

- [x] closing the tab did not end the chat
- [x] A comes back to the same chat with the missed message

### Two tabs

- [x] the first tab shows it as mine
- [x] simultaneous sends both arrive

### Offline

- [x] marked as not sent
- [x] chat stays active
- [x] delivered by itself after reconnecting
- [x] delivered once

### Socket drop

- [x] message still arrives

### Reply

- [x] preview bar above the composer
- [x] quote shown on the other phone
- [x] quote scrolls to the original and highlights it

### React

- [x] pill on both
- [x] second person makes it 2
- [x] from the sheet
- [x] stored under the emoji
- [x] fast taps settle correctly on both
- [x] failure is reported and undone

### Long press

- [x] action sheet opens and stays open
- [x] haptic tap
- [x] no edit or delete on a partner message

### Escape

- [x] leaves edit mode instead of arming Skip
- [x] closes the drawer first
- [x] closes the dialog first
- [x] closes the shield first
- [x] then arms Skip with a countdown
- [x] disarms after 3 s
- [x] once only asks
- [x] twice skips

### Delete

- [x] asks first
- [x] tombstone on both
- [x] ciphertext and IV cleared in the database
- [x] plaintext wiped from both local caches
- [x] a pending reply to it is dropped

### Sticker

- [x] animated on the other phone

### Gif

- [x] search finds by feeling
- [x] arrives as a drawn loop

### Icebreaker

- [x] command opens the dialog

### Wyr

- [x] sender waits
- [x] partner sees only that they locked in
- [x] both revealed on both phones
- [x] answers are not separate bubbles
- [x] a pick cannot be changed

### 2t1l

- [x] needs a marked lie
- [x] lie hidden from the guesser, shown to its author
- [x] revealed on both

### Typing

- [x] shown on the other phone
- [x] throttled, and carries no text
- [x] no database rows
- [x] stops when the draft is cleared
- [x] expires by itself

### Shield

- [x] same 60 digits and emojis
- [x] copy

### Translate

- [x] asks before text leaves the device
- [x] shown in place
- [x] original one tap away
- [x] consent asked once; failure explained
- [x] own messages have no button

### Reload a

- [x] edit, deletion, reaction and reply intact

### Reload b

- [x] edit, deletion, reaction and reply intact

### Catch-up

- [x] reaction on an old message after coming back
- [x] reaction made while offline

### Swipe

- [x] chat follows the finger, hint shown
- [x] early release springs back, chat stays
- [x] past the threshold says release, one 18 ms pulse
- [x] pulling back disarms
- [x] vertical movement scrolls and never skips
- [x] ignored when it starts on the composer
- [x] a mouse drag does nothing
- [x] may start on a finished card

### Skip

- [x] first press only asks
- [x] confirmation expires after 3 s
- [x] says so when the server is unreachable
- [x] a full swipe skips, and the partner is told
- [x] ended by A
- [x] composer is gone for the partner
- [x] A is searching again
- [x] saved to recent history on both

### Next

- [x] new chat for both

### Ended

- [x] back to lobby works

### Missed event

- [x] the waiting user is recovered by the retry

### Forged rows

- [x] flagged, not hidden, and all pages load

### Swapped key

- [x] warning shown, nothing decrypted, no composer
- [x] skip still works

### Wiped keys

- [x] clear notice instead of a crash
- [x] chat not ended by itself
- [x] new identity can chat again
- [x] messages flow again

### Debug

- [x] dashboard available and self-test passes
- [x] not shown in the normal app

## Friends, presence, karma, links, settings, install

### Link

- [x] address bar is cleaned
- [x] tags survive the gate and a reload, normalized, no duplicates
- [x] banner names the tags
- [x] banner can be closed

### Gate

- [x] Enter button in view without scrolling, phone
- [x] Enter button in view without scrolling, desktop
- [x] full terms open
- [x] full privacy text opens
- [x] no sideways scrolling at 360px

### Share

- [x] link copied with the active tags
- [x] phones open the share sheet

### Lobby

- [x] no sideways scrolling at 360px

### Drawer

- [x] empty states
- [x] rest of the app is inert
- [x] Escape closes it
- [x] opens with a swipe from the left edge
- [x] closes with a swipe back
- [x] a short slow pull springs back
- [x] a swipe from the middle does nothing

### Sidebar

- [x] open on desktop
- [x] collapses
- [x] stays collapsed after a reload
- [x] opens again

### Searching

- [x] share button present

### General

- [x] match
- [x] only local servers were contacted
- [x] no unexpected console errors

### Chat

- [x] header fits 360px

### Request

- [x] sender sees Request Sent
- [x] banner appears live in the chat
- [x] partner is not offered Add friend too
- [x] counted on the bell
- [x] listed under the bell
- [x] waiting in the outgoing list
- [x] cancel
- [x] decline
- [x] the one who declined can ask

### Bell

- [x] count is gone after looking

### Accept

- [x] both see the confirmation
- [x] same chat, same messages, same key
- [x] Skip and Add friend are gone
- [x] Esc and swipe no longer skip
- [x] messages keep flowing in place

### Presence

- [x] friend is online in the header
- [x] dot in the sidebar
- [x] friend row shows name and preview
- [x] last seen after leaving
- [x] leaving ends no chat
- [x] online again

### Dm

- [x] closing it returns to the lobby
- [x] opens while searching
- [x] a match in the background shows the way back
- [x] header with return bar fits 360px
- [x] return bar counts new messages
- [x] works beside the random chat
- [x] return lands in the same random chat, still active
- [x] random chat has Skip and Add friend
- [x] edit
- [x] reaction by long press
- [x] my reaction is in view above the message box
- [x] reply with quote
- [x] sticker
- [x] delete for both
- [x] typing shows the name

### Unread

- [x] badge on the drawer button
- [x] pill and preview in the list
- [x] survives a reload
- [x] cleared by reading
- [x] never counted for the open chat

### Search

- [x] no match message
- [x] finds by name

### Preview

- [x] follows the edit
- [x] sticker described
- [x] follows the deletion

### Sizes

- [x] sticker drawer
- [x] drawer
- [x] chat screen
- [x] icebreaker dialog
- [x] security dialog
- [x] safety dialog

### Dm menu

- [x] friend wording

### Sound

- [x] a soft cue in the open chat
- [x] cue for a friend message elsewhere
- [x] a soft cue for the chat in front

### Streak

- [x] shown after the next day
- [x] hidden after a missed day

### Return

- [x] active random chat resumes

### Karma

- [x] offered after the end
- [x] sent once
- [x] already sent, not offered again

### History

- [x] ended chat listed
- [x] read-only view with decrypted text

### Retroactive request

- [x] pending
- [x] other side is told

### Accept from the bell

- [x] offers to go to the chat

### Accept from the list

- [x] requester is brought into the live DM
- [x] reopened chat works

### Remove

- [x] chat closes for both
- [x] gone from the friends

### Report

- [x] needs a reason
- [x] stored without any message text

### Block

- [x] asks first
- [x] Escape backs out
- [x] done, chat over, back in the lobby
- [x] the blocked person is not told
- [x] hidden from my history
- [x] never matched again

### Settings

- [x] new face, same name
- [x] name saved on the server
- [x] both toggles off
- [x] haptics on again buzzes once
- [x] anonymous ID shown
- [x] Terms tab
- [x] Privacy tab
- [x] fits 360px
- [x] Escape closes

### Name

- [x] two changes a week, then closed with a date

### Reset

- [x] can be canceled
- [x] buttons are in view
- [x] needs two confirmations
- [x] back at the terms gate
- [x] nothing left on the device
- [x] other tab is reset too
- [x] a new identity

### Pwa

- [x] only own static files are cached
- [x] opens offline
- [x] manifest
- [x] install offer
- [x] install opens the browser prompt

## Safety: human check, link shield, bans, reports, avoid, usernames

### Username

- [x] given automatically and shown
- [x] spaces and capitals are fixed while typing
- [x] taken one is refused with a reason

### Names

- [x] same display name, two separate accounts

### Match

- [x] both in the chat

### Shared interests

- [x] in the middle of the chat, phone
- [x] in the welcome, phone
- [x] in the middle of the chat, desktop
- [x] in the welcome, desktop

### Header

- [x] username shown

### Skip

- [x] a visible button on both

### Link

- [x] refused, explained, text kept
- [x] counted, without the link itself
- [x] normal sentence goes through
- [x] disguised one refused, last warning

### General

- [x] chat goes on after a warning

### Ban

- [x] third try ends it at once
- [x] says why and until when
- [x] the other person is free
- [x] survives a reload
- [x] over when its time is up

### Avoid

- [x] confirmed on screen
- [x] both search for 12 seconds and never meet

## Alerts on a closed app, top banner, sound

### General

- [x] match
- [x] no errors in the console

### Banner

- [x] friend request with Accept
- [x] accepts right there
- [x] gone once answered
- [x] none for the chat on screen
- [x] message while in the lobby, with its text
- [x] the newest replaces it
- [x] tap opens the chat
- [x] x puts it away
- [x] leaves by itself

### Sound

- [x] for a message in the open chat
- [x] none for my own message
- [x] plays with it

### Alerts

- [x] off until asked for
- [x] on, saved on the server
- [x] the function made its keys
- [x] message reaches the push service
- [x] opens on the device, says who
- [x] never the words
- [x] signature is right
- [x] strangers cannot call the function
- [x] quiet while the app is being looked at
- [x] shown by the system when closed
- [x] name, sound, one per chat
- [x] the second one replaces the first
- [x] tap opens the app
- [x] in the right chat
- [x] address bar is clean again
- [x] the rest is cleared
- [x] still on after coming back
- [x] off deletes the address
- [x] a dead address is removed

## Games and friend cards

### General

- [x] match
- [x] no errors in the console

### Rps

- [x] nine outcomes, told correctly to both

### Quick quiz

- [x] arrives
- [x] nothing is given away
- [x] the right answer is marked once for both

### Emoji riddle

- [x] arrives
- [x] nothing is given away
- [x] the right answer is marked once for both

### Same mind

- [x] the fourth choice works, and matches

### Again

- [x] a new question each time

### Friends

- [x] "you sent" in the chat
- [x] request with answers in their chat
- [x] declined, told on both sides
- [x] "friends now" on both sides
- [x] cards stand where they happened
- [x] games stay in the friend chat
- [x] cards survive a reload

### Spacing

- [x] never less than 5 px between two things

## Profiles, bell, friends and history, offline notes

### Privacy

- [x] lobby says friends only
- [x] choice is saved at once
- [x] theirs stay closed while they say friends only
- [x] both say everyone, so both are visible
- [x] no one closes it again
- [x] and they cannot see others either
- [x] asking the server directly gives nothing
- [x] friends see the interests

### General

- [x] match
- [x] no errors in the console

### Profile

- [x] name, username and join date
- [x] interests closed to strangers by default, with the reason
- [x] offers Add Ben Desktop as a friend
- [x] offers Don’t match again
- [x] offers Report
- [x] offers Block
- [x] request can be taken back
- [x] Open chat works
- [x] block from the list works

### Presence

- [x] stranger shown online

### Send

- [x] the bubble is animated
- [x] arrives

### Offline

- [x] the other person is told
- [x] header says so
- [x] no read or sent marks anywhere
- [x] everything sent meanwhile is there, in order
- [x] back online is announced
- [x] the note leaves again

### Tunnel

- [x] mine goes out by itself
- [x] theirs comes in by itself

### Bell

- [x] one new for the receiver
- [x] says who asks
- [x] face opens the profile with Accept
- [x] accepted, chat offered
- [x] goes to the chat
- [x] acceptance while the app was closed is noticed
- [x] says who accepted
- [x] opens that chat
- [x] stays read after a reload

### Bar

- [x] friend listed as online
- [x] search finds past chats
- [x] find a stranger while with a friend
- [x] search goes on and stays in sight

### Page

- [x] starts with the friends
- [x] friends step aside on a phone
- [x] nothing is wider than the phone
- [x] two sections side by side
- [x] no tabs on a computer
- [x] says who is online
- [x] Escape closes it
- [x] opens a chat and goes away

### Past chats

- [x] all there at once
- [x] in groups by day
- [x] exactly the last 40 people, newest first, nobody twice
- [x] add friend with one press
- [x] shown under requests you sent

## Premium and invites

### Premium

- [x] everyone starts with Any
- [x] the other three are locked
- [x] a locked choice explains Premium
- [x] the choice has not changed
- [x] one of two is ticked

### Invite

- [x] link with a code copied
- [x] address bar is clean again
- [x] both are noted

### General

- [x] match with guest
- [x] match with guest

## Conversation tips

### Tip

- [x] never changes by itself
- [x] the dice give another one
- [x] fills the message box without sending
- [x] gone once someone writes
- [x] also in the games tab

## Tonight's Vibe, waiting poll, share cards

### Lobby

- [x] card on both
- [x] same question for both
- [x] peak pill
- [x] links to the pages

### Tonight

- [x] search starts with one tap
- [x] the queue has the tag
- [x] says what it looks for
- [x] can be dropped while waiting
- [x] dropping keeps place and key
- [x] never part of the profile

### Poll

- [x] not there before 6 seconds
- [x] there after 6 seconds
- [x] on time
- [x] no numbers before the vote
- [x] in reach on a phone: Edit interests and filters
- [x] in reach on a phone: Cancel search
- [x] bars at once
- [x] real totals
- [x] can be changed
- [x] one row per person
- [x] buttons in reach at 320x568
- [x] buttons in reach at 375x553
- [x] buttons in reach at 360x640
- [x] buttons in reach at 375x667
- [x] buttons in reach at 412x915
- [x] buttons in reach at 740x360
- [x] buttons in reach at 667x375
- [x] buttons in reach at 768x1024
- [x] buttons in reach with an interest at 320x568
- [x] buttons in reach with an interest at 375x553
- [x] buttons in reach with an interest at 740x360

### Queue

- [x] same place and same key while voting
- [x] heartbeats go on after voting
- [x] one pending key in every call
- [x] never left

### Edit

- [x] opens
- [x] added next to the topic
- [x] poll comes back with my vote

### Cancel

- [x] leaves the queue

### General

- [x] match through the topic
- [x] no errors in the console

### Chat

- [x] says what brought them together
- [x] tag itself is not shown
- [x] opens with tonight’s question
- [x] a tap puts the question into the box
- [x] sent

### Share

- [x] opens from the long press menu
- [x] preview drawn
- [x] 1080 x 1920
- [x] rows fit the window
- [x] starts with the chosen one
- [x] grows to its neighbours
- [x] four
- [x] never more than four, still in a row
- [x] an end can be taken off
- [x] caption counts
- [x] file name of card-text
- [x] card-text is a PNG of 1080 x 1920
- [x] phone gets the picture as a file, nothing else
- [x] nothing goes to the server
- [x] a message deleted meanwhile is gone from the list
- [x] computer offers the download only
- [x] file name of card-game
- [x] card-game is a PNG of 1080 x 1920

### Game

- [x] no share button before the reveal
- [x] share button on the revealed card
- [x] opens

## Landing pages and offline start

### Anonymous-chat desk

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Anonymous-chat phone

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Strangers-chat desk

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Strangers-chat phone

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Chitchat-alternative desk

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Chitchat-alternative phone

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Encrypted-chat desk

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Encrypted-chat phone

- [x] no sideways scroll
- [x] button on the first screen
- [x] links big enough

### Worker

- [x] landing page opens as itself
- [x] offline, the start page is still the app

### General

- [x] topic link starts the app with the topic
- [x] no errors in the console

## Search engine data, headers and files

### General

- [x] / 200 HTML
- [x] / one H1
- [x] / canonical
- [x] / own title and description
- [x] / Open Graph and Twitter
- [x] / FAQ data equals the visible text
- [x] / WebApplication, price 0
- [x] / five questions
- [x] / noscript has text and links
- [x] / title
- [x] /anonymous-chat/ 200 HTML
- [x] /anonymous-chat/ one H1
- [x] /anonymous-chat/ canonical
- [x] /anonymous-chat/ own title and description
- [x] /anonymous-chat/ Open Graph and Twitter
- [x] /anonymous-chat/ FAQ data equals the visible text
- [x] /anonymous-chat/ no JavaScript
- [x] /anonymous-chat/ four benefits, button, topics, other pages
- [x] /strangers-chat/ 200 HTML
- [x] /strangers-chat/ one H1
- [x] /strangers-chat/ canonical
- [x] /strangers-chat/ own title and description
- [x] /strangers-chat/ Open Graph and Twitter
- [x] /strangers-chat/ FAQ data equals the visible text
- [x] /strangers-chat/ no JavaScript
- [x] /strangers-chat/ four benefits, button, topics, other pages
- [x] /chitchat-alternative/ 200 HTML
- [x] /chitchat-alternative/ one H1
- [x] /chitchat-alternative/ canonical
- [x] /chitchat-alternative/ own title and description
- [x] /chitchat-alternative/ Open Graph and Twitter
- [x] /chitchat-alternative/ FAQ data equals the visible text
- [x] /chitchat-alternative/ no JavaScript
- [x] /chitchat-alternative/ four benefits, button, topics, other pages
- [x] /encrypted-chat/ 200 HTML
- [x] /encrypted-chat/ one H1
- [x] /encrypted-chat/ canonical
- [x] /encrypted-chat/ own title and description
- [x] /encrypted-chat/ Open Graph and Twitter
- [x] /encrypted-chat/ FAQ data equals the visible text
- [x] /encrypted-chat/ no JavaScript
- [x] /encrypted-chat/ four benefits, button, topics, other pages
- [x] robots.txt names the sitemap
- [x] missing asset is a 404, not the app
- [x] unknown address opens the app
- [x] banner 1200 x 630

### Sitemap

- [x] five addresses

### Headers

- [x] assets forever
- [x] fresh /sw.js
- [x] fresh /manifest.webmanifest
- [x] security
- [x] clipboard and notifications stay allowed

## Database rules and attacks, 300 people at once

### General

- [x] upgrades the version in the cloud, then applies twice
- [x] upsert twice
- [x] interests normalised
- [x] insert user as someone else [42501 new row violates row-level security policy for table "users"]
- [x] forge karma [42501 permission denied for table users]
- [x] update other user = 0 rows
- [x] private jwk rejected [23514 new row for relation "users" violates check constraint "user]
- [x] anon cannot read users [42501 permission denied for table users]
- [x] anon cannot call rpc [42501 permission denied for function get_trending_interests]
- [x] a queued
- [x] b cannot see queue
- [x] trending
- [x] requeue keeps joined_at
- [x] live edit
- [x] cannot edit joined_at [42501 permission denied for table match_queue]
- [x] cannot insert queue directly [42501 permission denied for table match_queue]
- [x] b matches a, keys exchanged
- [x] a resumes same chat with b key
- [x] 30 day old chat resumes
- [x] peer now visible
- [x] outsider sees no chats
- [x] last_message_at bumped
- [x] outsider send [42501 new row violates row-level security policy for table "messag]
- [x] spoof sender [42501 new row violates row-level security policy for table "messag]
- [x] replayed seq [23505 duplicate key value violates unique constraint "uq_messages_]
- [x] b same seq allowed
- [x] outsider reads no messages
- [x] sender cannot change id [42501 permission denied for table messages]
- [x] sender cannot change chat_id [42501 permission denied for table messages]
- [x] sender cannot change sender_id [42501 permission denied for table messages]
- [x] sender cannot change seq_num [42501 permission denied for table messages]
- [x] sender cannot change created_at [42501 permission denied for table messages]
- [x] sender cannot change reactions [42501 permission denied for table messages]
- [x] b reacts through the RPC
- [x] reaction leaves content alone, bumps updated_at
- [x] both under one emoji
- [x] several emojis per person
- [x] toggling off prunes empty arrays
- [x] reaction outside the allowed set [22023 That reaction is not available]
- [x] null reaction [22023 That reaction is not available]
- [x] outsider reacts [42501 You can only react to messages in your active chats]
- [x] unknown message [42501 You can only react to messages in your active chats]
- [x] anon cannot react [42501 permission denied for function toggle_message_reaction]
- [x] 62 simultaneous taps lose nothing
- [x] edit reusing iv [22023 An edited message must use a fresh IV]
- [x] a edits; reactions stay; server clock wins
- [x] react to a deleted message [55000 This message was deleted]
- [x] deletion is final
- [x] replica identity is full
- [x] swap public key in chat [42501 permission denied for table chats]
- [x] friend_dm without friendship [42501 permission denied for table chats]
- [x] client creates chat [42501 permission denied for table chats]
- [x] direct insert of a pending row [42501 permission denied for table friendships]
- [x] direct insert of a accepted row [42501 permission denied for table friendships]
- [x] direct insert of a blocked row [42501 permission denied for table friendships]
- [x] request from a chat I was never in [42501 You can only add someone you have chatted with]
- [x] request for an unknown chat [42501 You can only add someone you have chatted with]
- [x] request without a chat [42501 You can only add someone you have chatted with]
- [x] anon cannot ask [42501 permission denied for function send_friend_request]
- [x] asking twice keeps one row
- [x] addressee sees the request, outsider does not
- [x] no direct update of status [42501 permission denied for table friendships]
- [x] no direct update of streak_count [42501 permission denied for table friendships]
- [x] no direct update of last_streak_day [42501 permission denied for table friendships]
- [x] no direct update of dm_chat_id [42501 permission denied for table friendships]
- [x] no direct delete [42501 permission denied for table friendships]
- [x] requester cannot accept [42501 This request is not available]
- [x] outsider cannot accept [42501 This request is not available]
- [x] unknown request [42501 This request is not available]
- [x] requester cannot decline [55000 This request is no longer open]
- [x] addressee cannot cancel [55000 This request is no longer open]
- [x] cannot unfriend before being friends [55000 You are not friends with this person]
- [x] cancel
- [x] accept after cancel [55000 This request is no longer open]
- [x] ask again after canceling
- [x] decline
- [x] cannot nag after a decline [42501 This person is not accepting friend requests]
- [x] decline twice [55000 This request is no longer open]
- [x] end chat stamps ended_by
- [x] send to ended chat [42501 new row violates row-level security policy for table "messag]
- [x] react in an ended chat [42501 You can only react to messages in your active chats]
- [x] no edit in an ended chat [0 rows]
- [x] no delete in an ended chat [0 rows]
- [x] reopen random chat [42501 An ended random chat cannot be reopened]
- [x] accept returns the origin chat as the DM
- [x] ended chat reopens as a friend DM, same keys
- [x] accept twice [55000 This request is no longer open]
- [x] asking a friend changes nothing
- [x] old messages are still there
- [x] friend dm does not block new match
- [x] outsider cannot unfriend [55000 You are not friends with this person]
- [x] ex-friend cannot reopen the DM [42501 A friend DM requires an accepted friendship]
- [x] ex-friend cannot write [42501 new row violates row-level security policy for table "messag]
- [x] asking someone who already asked makes you friends
- [x] asking from a newer chat moves the origin
- [x] block a stranger [42501 You can only block someone you have chatted with]
- [x] block myself [42501 You can only block someone you have chatted with]
- [x] block with a chat that is not ours [42501 You can only block someone you have chatted with]
- [x] blocked person cannot ask [42501 This person is not accepting friend requests]
- [x] blocked person cannot accept [42501 This request is not available]
- [x] blocked person cannot unfriend the block away [55000 You are not friends with this person]
- [x] blocked person cannot reopen [42501 A friend DM requires an accepted friendship]
- [x] blocked person cannot write [42501 new row violates row-level security policy for table "messag]
- [x] blocking back changes nothing
- [x] blocking twice is harmless
- [x] blocked pair not matched
- [x] blocking during a pending request flips the row and ends the chat
- [x] simultaneous requests end as one friendship
- [x] anon cannot call accept_friend_request [42501 permission denied for function accept_friend_request]
- [x] anon cannot call decline_friend_request [42501 permission denied for function decline_friend_request]
- [x] anon cannot call cancel_friend_request [42501 permission denied for function cancel_friend_request]
- [x] anon cannot call remove_friend [42501 permission denied for function remove_friend]
- [x] anon cannot call block_user_and_end_chat [42501 permission denied for function block_user_and_end_chat]
- [x] anon cannot call give_chat_karma [42501 permission denied for function give_chat_karma]
- [x] helper is not callable [0A000 trigger functions can only be called as triggers]
- [x] friendships replica identity is full
- [x] report
- [x] reported cannot see it
- [x] report stranger [42501 new row violates row-level security policy for table "report]
- [x] no overlap waits
- [x] best overlap wins over earlier join
- [x] newcomer is kept for shared interests first
- [x] global fallback matches without overlap
- [x] closed-tab ghost not matched
- [x] everyone paired
- [x] realtime tables
- [x] safety functions closed to signed-out callers [42501 permission denied for function start_human_check]
- [x] account deletion cascades
- [x] re-run on used db

### Username

- [x] people from before get one
- [x] made for everyone, unique
- [x] direct change refused [42501 permission denied for table users]
- [x] survives reconnecting
- [x] two people at once, one gets it

### Users

- [x] only self visible

### Rls

- [x] b cannot rewrite a ciphertext [0 rows]
- [x] b cannot delete a message [0 rows]
- [x] b cannot flag as edited [0 rows]
- [x] b cannot hard-delete [42501]

### A deletes

- [x] content and reactions wiped

### A asks

- [x] pending, from this chat

### The one who declined may ask

- [x] roles swap

### Streak

- [x] first day is 1
- [x] same day counts once
- [x] next day is 2
- [x] third day is 3
- [x] a missed day starts again at 1
- [x] simultaneous messages count once

### Unfriend

- [x] DM ends for both

### Karma

- [x] first vote counts
- [x] second vote does not
- [x] 12 simultaneous votes count once
- [x] outsider [42501 You can only thank someone you have chatted with]
- [x] forged vote row [42501 permission denied for table chat_karma_votes]
- [x] cannot delete vote to repeat it [42501 permission denied for table chat_karma_votes]
- [x] votes visible only to the voter
- [x] too short a chat [55000 This chat was too short to vote on]
- [x] 4 messages are enough

### Block

- [x] one row, from the blocker, DM ended
- [x] hidden from the blocked person

### Accept racing a block

- [x] the block wins

### Gender

- [x] man seeking female skips man
- [x] mutual, skips nobody wrongly
- [x] filter edited while waiting is obeyed

### Gender matrix

- [x] all 512 combinations correct, 98 pairs allowed

### Gender crowd

- [x] 54 pairs from 120 people searching at once, none against a preference
- [x] nobody in two chats

### Matching

- [x] still closed to signed-out callers

### 60 users x 2 tabs concurrent

- [x] nobody double matched

### Crowd

- [x] 300 people join at once with one and the same name, nobody fails
- [x] separate accounts, keys and usernames, shared display name
- [x] everyone can search at once
- [x] after one early second look almost nobody still waits
- [x] nobody is in two chats
- [x] nobody is matched against their preference

### Links

- [x] every kind is found
- [x] normal writing is not touched
- [x] first and second try only warn
- [x] third try bans at once, for 7 days

### Human check

- [x] no first chat without it [AC001 A quick human check comes before the first chat]
- [x] standing says so
- [x] puzzle is fair
- [x] too fast fails
- [x] one answer per puzzle [55000 Start the check again]
- [x] wrong picture fails
- [x] missing work fails
- [x] passes
- [x] matched afterwards
- [x] 8 failures, then a pause [55000 That was a lot of tries. Please wait an hour and try again]

### Standing

- [x] hidden from clients [42501 permission denied for table standing]
- [x] cannot verify yourself [42501 permission denied for table standing]

### Ban

- [x] not callable by clients [42501 permission denied for function ban_user]
- [x] cannot look others up [42501 permission denied for function is_banned]
- [x] the other person is released
- [x] no searching [AC002 Your account is banned]
- [x] no renaming [42501 Your account is banned]
- [x] private
- [x] no writing to friends [42501 new row violates row-level security policy for table "messag]
- [x] no editing [42501 new row violates row-level security policy for table "messag]
- [x] the friend chat itself stays
- [x] ends by itself
- [x] the second one does not end

### Terms

- [x] no account without accepting [23502 null value in column "terms_accepted_at" of relation "users"]

### Name

- [x] direct change is ignored
- [x] refused tries cost nothing
- [x] saving the same costs nothing
- [x] changed and cleaned
- [x] both used, next date given
- [x] third in a week refused [55000 You can change your name twice a week, and both changes are ]
- [x] allowed again after a week

### Name refused

- [x] ["xxxxxxxxxxxx","okname"] [55000 A name needs 1 to 32 characters]
- [x] ["Ok","ab"] [55000 A username needs 3 to 20 letters, digits or underscores, and]
- [x] ["Ok","1abc"] [55000 A username needs 3 to 20 letters, digits or underscores, and]
- [x] ["Ok","has space"] [55000 A username needs 3 to 20 letters, digits or underscores, and]
- [x] ["Ok","aaaaaaaaaaaa"] [55000 A username needs 3 to 20 letters, digits or underscores, and]
- [x] ["evil.com","okname"] [55000 Links are not allowed in names]
- [x] ["Amaze Chat","okname"] [55000 That name is reserved. Please choose a different one]
- [x] ["Admin","okname"] [55000 That name is reserved. Please choose a different one]
- [x] ["Ok","official_x"] [55000 That name is reserved. Please choose a different one]
- [x] ["","okname"] [55000 A name needs 1 to 32 characters]
- [x] ["Ok","A_738"] [55000 That username is taken]

### Interests

- [x] links are dropped
- [x] friends only by default
- [x] own ones always
- [x] common ones named at the match
- [x] all 9 combinations between strangers, both ways
- [x] a request alone opens nothing
- [x] open once they are friends
- [x] all 9 combinations between friends, both ways
- [x] closed again after removing a friend
- [x] unknown choice refused [23514 new row for relation "users" violates check constraint "user]
- [x] cannot change the choice of others
- [x] no one means not named at the match either

### Avoid

- [x] chat goes on
- [x] never matched again, either way round
- [x] others still match
- [x] only people you met [42501 You can only choose someone you have chatted with]

### Profile

- [x] column not readable: interests [42501 permission denied for table users]
- [x] column not readable: interests_visible_to [42501 permission denied for table users]
- [x] column not readable: seeking_gender [42501 permission denied for table users]
- [x] column not readable: region [42501 permission denied for table users]
- [x] column not readable: terms_accepted_at [42501 permission denied for table users]
- [x] column not readable: * [42501 permission denied for table users]
- [x] strangers who never met [42501 You can only see people you have chatted with]
- [x] signed-out callers [42501 permission denied for function get_profile]
- [x] name, gender, karma and join date

### Report

- [x] one person cannot ban anyone
- [x] the two never match again
- [x] two people, not yet
- [x] three people ban
- [x] ends the chat, reporter not named
- [x] harmful links need only two people

### Premium

- [x] without it a gender choice is ignored
- [x] cannot be slipped in while waiting
- [x] table closed: premium [42501 permission denied for table premium]
- [x] table closed: invites [42501 permission denied for table invites]
- [x] cannot be granted by a user [42501 permission denied for function grant_premium]
- [x] not for signed-out visitors [42501 permission denied for function get_my_premium]
- [x] starts without, with a code
- [x] the code stays the same
- [x] ends by itself
- [x] after it ends, anyone again

### Invite

- [x] own link refused
- [x] unknown code refused
- [x] accepted once
- [x] not back to the guest
- [x] people from before do not count
- [x] joined, not counted yet
- [x] chatting with the inviter does not count
- [x] two guests of one person chatting do not count
- [x] a monologue does not count
- [x] two answers are not enough
- [x] a real chat counts the man, no reward yet
- [x] waits until they say man or woman

### Reward

- [x] a man and a woman give 2 days
- [x] the choice works, strictly
- [x] the chosen gender is met
- [x] again with two new people, days add up, one man is kept for later
- [x] never more than 14 days ahead
- [x] both counted at the same moment, given exactly once

### Trial

- [x] off
- [x] when switched on, 2 days, once
- [x] the file switches it off again

### Alerts

- [x] matched
- [x] no key before setup
- [x] message goes through before setup
- [x] refuses http://fcm.googleapis.com/x [42501 This browser cannot receive alerts]
- [x] refuses https://fcm.googleapis.com.evil.com/x [42501 This browser cannot receive alerts]
- [x] refuses https://evil.com/fcm.googleapis.com/x [42501 This browser cannot receive alerts]
- [x] refuses https://fcm.googleapis.com@evil.com/x [42501 This browser cannot receive alerts]
- [x] refuses https://localhost/x [42501 This browser cannot receive alerts]
- [x] refuses https://169.254.169.254/x [42501 This browser cannot receive alerts]
- [x] refuses https://fcm.googleapis.com:99/x [42501 This browser cannot receive alerts]
- [x] refuses https://a.b.push.apple.com.evil.io/x [42501 This browser cannot receive alerts]
- [x] refuses https://fcm.googleapis.com/x y [42501 This browser cannot receive alerts]
- [x] refuses null [42501 This browser cannot receive alerts]
- [x] refuses broken keys [42501 This browser cannot receive alerts]
- [x] accepts Apple, Mozilla, Microsoft
- [x] authenticated cannot push_setup [42501 permission denied for function push_setup]
- [x] anon cannot push_setup [42501 permission denied for function push_setup]
- [x] authenticated cannot push_load( [42501 permission denied for function push_load]
- [x] anon cannot push_load( [42501 permission denied for function push_load]
- [x] authenticated cannot push_drop( [42501 permission denied for function push_drop]
- [x] anon cannot push_drop( [42501 permission denied for function push_drop]
- [x] cannot read push_config [42501 permission denied for table push_config]
- [x] cannot read push_subscriptions [42501 permission denied for table push_subscriptions]
- [x] cannot read push_sent [42501 permission denied for table push_sent]
- [x] first key stays
- [x] wrong secret gets nothing
- [x] a failing call never stops a message
- [x] six quick messages make one
- [x] says who and where, nothing else
- [x] nothing for people without them
- [x] five places at most, newest kept
- [x] cannot switch off somebody else
- [x] a shared browser follows its new account

### Poll

- [x] empty day says zero and no choice
- [x] vote counts
- [x] same vote twice counts once
- [x] a changed vote moves
- [x] second person adds up, own choice only
- [x] coming back shows my vote and the totals
- [x] answer holds nothing but totals and mine
- [x] the table shows only my own row
- [x] nobody else through a filter
- [x] no direct insert [42501 permission denied for table daily_poll_votes]
- [x] no vote for somebody else [42501 permission denied for table daily_poll_votes]
- [x] no direct update [42501 permission denied for table daily_poll_votes]
- [x] no direct delete [42501 permission denied for table daily_poll_votes]
- [x] refuses choice 2 [22023 Invalid choice]
- [x] refuses choice -1 [22023 Invalid choice]
- [x] refuses choice null [22023 Invalid choice]
- [x] refuses a day before [22023 This poll is closed]
- [x] refuses a day after [22023 This poll is closed]
- [x] refuses a day long ago [22023 This poll is closed]
- [x] refuses no day [22023 This poll is closed]
- [x] a day either side is fine, for midnight and wrong clocks
- [x] days do not mix
- [x] anon cannot get_daily_poll [42501 permission denied for function get_daily_poll]
- [x] anon cannot vote_daily_poll [42501 permission denied for function vote_daily_poll]
- [x] helper is out of reach [42501 permission denied for function daily_poll_totals]
- [x] anon cannot read votes [42501 permission denied for table daily_poll_votes]
- [x] needs a profile [P0002 Create a profile before voting]
- [x] banned people do not vote [AC002 Your account is banned]
- [x] 120 simultaneous votes of 40 people add up
- [x] not sent over Realtime
- [x] the queue row, its key and the heartbeat stay as they are
- [x] votes go with the account

### Tonight

- [x] joins people with the tag or a shared interest
- [x] the tag pairs two people with nothing else in common
