# Release Notes

### Version 2.22.1
- On phones and tablets, a tap on the camera of a player or the Storyteller opens a bar at the bottom with large, labelled buttons for a private talk, a message and information
- Writing to somebody opens the closed voice panel on phones, before that the message box stayed hidden

### Version 2.22.0
- The buttons for a private talk, a message and information appear when the mouse is over the camera (or its placeholder) next to a seat, no longer on the token
- A click on the token of a player opens the selection of the character again

### Version 2.21.0
- Dead characters have no night order number at their seat, unless they still act, like the Zombuul or a Ravenkeeper who died this night

### Version 2.20.0
- After choosing an edition or a custom script, "Choose & Assign" opens by itself, with at least 5 players

### Version 2.19.0
- The bar at the top counts the nights and days of a game ("Night 1", "Day 1", "Night 2" …), starting over when characters are dealt or sent

### Version 2.18.0
- The Storyteller can switch between day and night with a click on "Day" or "Night" in the bar at the top

### Version 2.17.0
- new design with its own colors, background and logo, cameras of players in the Town Square are shown next to their seats (a placeholder with the initial otherwise), also while talking elsewhere
- at night, private talks are only possible with the Storyteller and hidden from everybody else, the corners are closed and cameras in the Town Square are off
- edition, number of players and teams moved from the middle to the lower right corner
- players can be asked for a private talk from the night order sheet
- the Storyteller can show a player information, mostly at night: from the seat or the night order sheet, a message is put together from cards ("This is the Demon", "You are" …), short answers, numbers, players, characters, the Demon bluffs and own words ("This is the Demon" adds the Demon players, "These are your Minions" the Minions and "These characters are not in play" the bluffs); only that player sees it, until they confirm with "Got it", and the Storyteller sees that they have seen it; a closed eye above the seat shows information not seen yet, an open eye that it was seen, which can be clicked away; players can see the last information again with the eye in the bar at the top
- players can answer the Storyteller's information with players, characters, yes, no, good, evil, numbers and own notes; the Storyteller sees an arrow above the seat, reads the answer with everything sent back and forth in the dialog, and can answer again
- buttons to turn the microphone and camera on and off in the bar at the top
- the information window shows the player's token at the top left with the night order text of the character, blue for good and red for evil; a text that is the same for every night is shown only once
- the Storyteller can add more players to an information with "More players"; each of them gets the same information as an own message that can be seen and answered
- players keep their seat when the window was in the background for a while: a seat is only freed after 5 minutes without a sign of life, the page says hello at once when it is shown again, and a lost seat is taken back automatically if it is still free
- the Storyteller can sit down on an empty seat as a player ("Sit here as a player") and give up the role; the grimoire waits on the server, and any player can take the free seat of the Storyteller with "Become Storyteller", leaving their own seat and getting the grimoire
- camera and microphone settings are in the menu at the top; the Storyteller and every player who claims a seat join voice by themselves, with microphone and camera off, and players leave voice when they stand up; the messages are always at the bottom of the side panel, with the messages for everybody open by default and a badge for new private messages
- Voting characters: the Thief and Bureaucrat reminders change how a vote counts (the Storyteller sees the counted total), a Banshee with her reminder may vote with both hands, the Beggar needs a vote token that dead players can give, a living Voudon lets only the dead and the Voudon vote without a majority, the Butler counts only with the Master, Legion and Zealot get hints, and the dead spend their vote token after an execution vote
- Organ Grinder: while a living Organ Grinder is not drunk by the own ability, players see only their own vote, no count, no majority and no mark; their votes go only to the Storyteller
- Nomination hands in the style of a gothic tower clock: wrought iron hands with a lancet tip, quatrefoil tracery and a counterweight ring, turning on a golden rosette
- Larger character and fabled tokens on phones when changing a character or adding a fabled, the list scrolls
- The fabled sit in the lower left corner above the Demon bluffs instead of over the Storyteller camera, in rows on phones
- The popular custom scripts come live from botcscripts.com: 3 trending and 2 with the most likes, Teensyville below 7 seats, each with a link to its page
- Players can rename themselves, and take name and pronouns along to another seat; the seat they leave is called "Seat 2" again, by its position
- The interface is available in English and German, everybody chooses with the flag in the upper right corner; the texts of the characters are fetched with `npm run translation`
- The texts of the jinxes are fetched together with those of the characters, the character reference fits on a phone
- Abilities and jinxes that had changed are up to date again (Riot, Acrobat, Lycanthrope, Alchemist, King, Lil' Monsta and others), with new reminder tokens for Riot, Acrobat and Lycanthrope
- The character reference looks like a printed script sheet, with one character per line; the night order looks like its back
- The overview of script and teams in the lower right corner is smaller on phones
- The night order fades characters that are not in play or dead, for the Storyteller with the grimoire open; characters like the Ravenkeeper keep their color in the night of their death; a click on the reminder token next to a character switches it off for this and the following nights, a click on the empty place switches it on again
- All characters of the script are shown in a row at the bottom of the Town Square, with their ability under the mouse or after a tap (not on phones and not with more than 26 characters)
- A guide leads the Storyteller through a new round: seats, link for the players, script, characters, sending them, first night; after the grim reveal it goes on with the next round
- Security: a broken message no longer stops the server; nobody can connect with the ID of another player anymore, because it is made from a secret key in the browser; the server checks who may send what, so players can't pass themselves off as the Storyteller or somebody else; the limit for messages can't be avoided and connections are limited; characters and grimoires are no longer written to the log; `ws` updated
- Everybody with an account can change their password, which logs out all other devices; guessing a password from many addresses is limited too; the page sends security headers, so it only runs its own code and can't be embedded in other pages; packages updated, those for building are no longer needed on the server
- Vue 3 and Vite instead of Vue 2 and Vue CLI, both no longer maintained; looks and works the same, but the page is a third of the size; `VUE_APP_LIVE_URL` is now called `VITE_LIVE_URL`
- The Acrobat is a Townsfolk now, as in the official list of characters
- House rules that come with the Bootlegger are read from the script and shown at the end of the character reference and at the Bootlegger token
- The alignment of a player can be changed in the menu of the seat ("Make evil", "Make good"): the icon on the token turns red or blue which counts for the reveal and Legion like the reminders "Good" and "Evil"; these are only shown at the seat if the icon does not say the same
- Reminder "Is the Lunatic": the seat keeps the token of the Demon the Lunatic believes to be, while the night order, the information window, the character reference and the reveal treat the player as the Lunatic
- On phones the menu of a seat opens at the bottom of the screen, where all of it can be seen
- The numbers of the night order at the seats are smaller and only shown at night
- It stays night when the Storyteller reloads the page
- Quiet sounds like breathing and typing are not transmitted; everybody can set the level with the mark on the microphone bar in "Camera & microphone", all the way to the left switches it off
- "Grim reveal" in the menu: all tokens of the players are turned over and empty, the Storyteller reveals them one by one or all at once with their real character (also Drunk, Marionette and Alchemist) and side, and announces with an effect for everybody if good or evil has won
- hovering a seat shows buttons to ask for a private talk and to write a message, the character is now chosen from the menu of the name
- the reminder selection has a "More" button that shows the reminders of all characters on the script, and it is no longer empty while the grimoire is hidden
- the character sheet ends with the jinxes of all characters on the script, the list of jinxes follows the official wiki (131 jinxes)
- 39 characters from the official wiki that were missing: 27 experimental characters and Travellers, and 12 Fabled and Loric (Loric are listed with the Fabled); they have the icons from the wiki
- the night order follows a new list in src/nightorder.json, which also places the Minion and Demon info
- the Balloonist has the current ability and its "Know" reminder from the wiki
- the vote panel moved to the upper right corner (to the bottom on phones) and can be folded to one line; the hands stay in the middle
- cameras sit closer to their seats and overlap them by a tenth, the token is always in front; the name sits on the edge away from the middle, below the camera in the lower half
- the character selection has larger tokens on phones and scrolls when the script is long
- written messages: players write to the Storyteller and to their neighbours, also at night; the Storyteller writes to everybody and reads along, others only see a dashed line between neighbours who write; a public conversation "Everybody" can be read and written by all
- the camera of the Storyteller is in the upper left corner, the voice panel shows no pictures in the Town Square
- dead players get the original pennant again instead of the black ribbon
- custom scripts can be searched on botcscripts.com and loaded after a confirmation, for logged in accounts; the server asks botcscripts.com for the browser
- a glowing border shows who is speaking, the name sits on the upper edge of the camera with a crossed out microphone when muted
- soft sound when somebody asks for a private talk
- large cameras while talking outside of the Town Square, a click moves them to the header and Backspace leaves the talk; each camera shows the character set for that player in your own grimoire
- added voice and video chat with public rooms and private talks by invitation
- camera and microphone can be selected and tested before joining
- only approved accounts can host sessions, new accounts are approved by an admin
- added a 10 second countdown for the Storyteller that returns everybody to the Town Square
- live session server now also serves the page and can run behind a TLS proxy
- new sessions get a name that is hard to guess

---

### Version 2.16.2
- fixed custom script format to support new script tool JSON
- updated packages to be compatible with Node >= 18 again

---

### Version 2.16.1
- Updated character night order to be consistent with script tool

---

### Version 2.16.0
- Add ability to use json from clipboard to upload script (by @alexanderfletcher)

---

### Version 2.15.4
- fixed flickering of add reminder token
- added redirect to Chinese version

---

### Version 2.15.3
- add Huntsman/Damsel, Noble, Al-Hadikhia, Golem, Fearmonger, Puzzlemaster, Alchemist, Engineer, Riot, Psychopath, Atheist, Nightwatchman to list of available characters
- fixed game state JSON not handling custom Fabled correctly

---

### Version 2.15.2
- added mobile web application support
- show correct number of leaves on roles with global reminders
- fixed a bug with traveler list showing up when assigning demon bluffs
- fixed a bug with homebrew scripts that contained negative night order positions

---

### Version 2.15.1
- fix Mephit not showing up on scripts, futureproof Mephit name change
- add Boomdandy to list of available characters

---

### Version 2.15.0
- clean up transparent portions of icons
- add Magician & LLeech to list of available characters

---

### Version 2.14.0
- added Farmer to list of available characters

---

### Version 2.13.0
- fix players being moved or removed during nomination
- add vue linter
- use "Exile" rather than "Banishment" for exiles
- added global animation toggle for better performance
- added record vote history toggle to session menu, and clear vote history button
- add support for custom Fabled characters
- show Jinxed interactions on character reference list
- add 'marked for execution' indicator

---

### Version 2.12.0
- tweak reference sheet to better fit screen in single column layout
- add warning icon overlay for setup roles on character assignment modal
- added Heretic and Marionette plus King/Choirboy and the Gangster to list of available characters

---

### Version 2.11.0
- new design for character reference sheet
- automatically switch to grimoire view when joining a session through a link
- fixed demon bluffs showing on public town square
- fixed a bug that prevented connecting to a session when previously being connected and joining through a link

---

### Version 2.10.0
- added [nomination log indicator](https://fontawesome.com/icons/book-dead).  When a nomination log [v] is available, the number of currently visible entries is displayed. Clicking the indicator can reveal/hide the nomination log.
- fix issue where a player and storyteller updating the same players pronouns at around the same time causes an infinite loop disconnecting the session.
- fix bug with shifting roles when the storyteller deletes a player
- added Poppygrower to list of available characters

---

### Version 2.9.1
- fix gamestate JSON not showing (custom) roles and failing to load states with custom scripts properly
- fix gamestate not stripping out special characters from role.id on load
- made character assignment modal a bit prettier
- got rid of the extra pixels on the  Soldier icon
- fixed lengthy live session channel names not being correctly cut off
- hide player names in night order / character reference popup when town square is public
- fix (pre-)vote calculation being off by one if the nominee votes

---

### Version 2.9.0
- added support for assigning pronouns to players and display of the pronouns in a tooltip on the player name.
- added button to modals that allows the user to maximize them
- added Mephit and Snitch to roles.json

---

### Version 2.8.0
- added hands-off live session support for homebrew / custom characters again!
- added custom image opt-in that will prevent any (potentially malicious / harmful) images from loading until a player manually allows them to

---

## Version 2.7.0
- added support for assigning duplicate characters to more than one player (like Legion)
- further live session bandwidth optimizations
- sessions can now be joined by pasting the whole link into the popup (thanks @davotronic5000)
- fabled night order bug fixed
- added Legion to list of available characters (thanks @eddgabriel)
- added support for mp4/webm video backgrounds
- added tooltips to night order popup

---

## Version 2.6.0
- night mode can be toggeled with [S] now (thanks @davotronic5000)
- night order shows which players are dead

---

## Version 2.5.0
- all travelers from the base editions are now optionally available (thanks @davotronic5000)
- night order shows player names near roles now

---

## Version 2.4.0
- added spoiler role (Pixie!)
- fixed bug with ST sending out roles that are not part of the current edition / script (ie. travelers or base set roles)
- better Lycanthrope icon (thanks @AWConant)

---

## Version 2.3.1
- better vote history design and added timestamps
- adjusted player menu styling on smaller screens
- improved CONTRIBUTING.md description of hosting your own copy

---

## Version 2.3.0
- added spoiler role (Lycanthrope!)
- fixed copy to clipboard in Firefox
- fixed non-countdown votes still playing countdown sound for a split second

---

## Version 2.2.1
- clearing players / roles now also clears Fabled
- fix list of locked votes showing unlocked votes sometimes

---

## Version 2.2.0
- added [V] hotkey to open nomination history (thanks @lilserf)
- updated roles according to official Wiki changes
- adjusted roles night order

---

## Version 2.1.1
- show vote results at the end of a vote
- fixed global reminders not showing up anymore when the associated role is assigned to a player
- adjusted backend metrics


---

## Version 2.1.0
- reduced countdown volume by 10db
- added a mute toggle to the Grimoire menu (currently only silences the countdown)
- pressing [J] while in a session will now leave the session
- always show reminder add button when on a mobile device that doesn't support hovering
- removed screenshot feature as it is no longer useful

---

## Version 2.0.4
- fix bug with live sessions that contain travelers from a different set
- fix server channel cleanup

---

## Version 2.0.3
- load roles that belong to different editions (like travelers) from gamestate
- close session when missing custom roles and open edition modal
- added a few more metrics

---

## Version 2.0.2
- fix nomination history type not detecting travelers
- fix live session domain whitelist
- fix build path
- fix changelog version numbering

---

## Version 2.0.1
- clearing the nomination history as the Storyteller clears it for the players too
- vote buttons should work in all situations correctly now
- fixed some minor styling and live session issues

---

## Version 2.0.0
- The project is now available under its own domain: [clocktower.online](https://clocktower.online)
- Added a feature that allows a live session Storyteller to automatically (and safely) distribute assigned
  characters to all players that have claimed a seat, eliminating the need to manually tell every player their role
- Visible "night phase" that can be toggled by the Storyteller
- Voting history added with nomination and vote results
- Optional, audible voting countdown added (featuring an actual clock tower bell!)
- Fabled show up on the Night Order sheet and affect Grimoire night order counters
- Current game state can now be easily exported and imported in the form of a JSON text code
- Voting can be paused and sped up / slowed down in 0.5 second increments by the Storyteller
- Voting terminology changed to "Hand UP" / "Hand DOWN" and iconography updated
- Added meta-data support for custom scripts, that currently supports `name`, `author` and a custom `logo` through a
  `_meta` role (note that a customized logo will not be synced to players in a live session)
- Players can no longer claim seats that are already occupied and only the Storyteller can vacate seats of other players
  (players can still vacate their own seat)
- Characters selected in the bluff window now also show up in the list of reminder tokens
- Homebrew scripts / custom characters no longer automatically load in live sessions, for 2 reasons:
  - the players in a live session have no control over the script that the storyteller loads,
    so a malicious storyteller could load a custom script that contains harmful / inappropriate images
  - some homebrew scripts are quite big JSON files and synching these through the live session
    server can cause traffic / performance issue easily
  - this change may be reverted in the future when I figure out a way to sync custom characters safely and without
    such a big impact on performance constraints
- Buggy (spamming) live session connections will now be terminated on the server side and display an error message
- Balloonist reminder tokens adjusted
- Live session URLs shortened
- Deus Ex Fiasco and Stormcatcher Fabled added / updated
- Custom Reminder text looks better when there is a lot of text
- added a README for the backend server
