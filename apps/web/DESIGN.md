# Design system

Dark only. Deep blue ground, light blue structure, white for the thing to press. Round shapes, light instead of boxes. The live reference is the site itself: `/` and `/app`. Tokens live in [src/styles.css](src/styles.css). Match by eye. The tables are starting values, not limits.

## Colour

| Token | Hex | Use |
| --- | --- | --- |
| `abyss` | `#050A1C` | Deepest ground, chat sidebar, text on light fills |
| `night` | `#0A1433` | Page top, chat surface |
| `deep` | `#101E48` | Composer fill, raised fills |
| `raised` | `#13245A` | Dialogs |
| `popover` | `#16296A` | Menus |
| `navy` | `#1A3072` | Aurora, deep glass |
| `royal` | `#2B55C8` | Glow pools behind visuals |
| `azure` | `#5B9BFF` | Gradients, glow |
| `sky` | `#A3CEFF` | Diagram structure, links, focus ring, selected |
| `ice` | `#EEF5FF` | Text, primary action, the chosen answer |
| `mist` | `#A9BBDD` | Secondary text |
| `haze` | `#7C90BA` | Hints, group labels, placeholder |
| `coral` | `#FF9D8F` | Error, delete |
| `last` | `#F0605D` | The last Animal's arc and letter on every diagram |
| `correct` | `#3ECF8E` | A correct answer |
| `incorrect` | `#F0605D` | A wrong answer |

| Mix | Value |
| --- | --- |
| Resting / hover fill | `sky` at 8% / 15% |
| Hairline / ring | `sky` at 14% / 30%, as an inset ring |
| Page | `night` to `abyss`, top to bottom |
| Glow pool | `radial-gradient(closest-side, royal 42%, transparent)` behind each visual |
| Spectrum bar | `#2247B0`, `azure`, `sky`, near white, left to right |
| Primary button | White to `#CFE3FF`, `abyss` icon or text, soft `sky` glow |

The interface has no accent hue. Emphasis is brightness.

### OPS function colours

| Token | Hex | Function |
| --- | --- | --- |
| `fn-t` | `#4F8FFF` | Thinking (Ti, Te) |
| `fn-n` | `#F2CF47` | Intuition (Ni, Ne) |
| `fn-s` | `#38C98B` | Sensory (Si, Se) |
| `fn-f` | `#EE5A5E` | Feeling (Fi, Fe) |

Only on function coins. Never on buttons, text or states.

### Chart group colours

Groups on a chart take these in order, first group first. A group keeps its colour whatever else is shown. They were checked together on the panel for colour-blind separation, lightness and contrast. Text never wears them.

| Token | Value | Use |
| --- | --- | --- |
| `cohort-1` | `#5b9bf5` | First group, and the only one when there is one |
| `cohort-2` | `#e07c3e` | Second group |
| `cohort-3` | `#b07ce8` | Third group |

### Social Type colours

| Token | Hex | Level |
| --- | --- | --- |
| `social-1` | `#EE5A5E` | 1, apex |
| `social-2` | `#F29A4A` | 2 |
| `social-3` | `#38C98B` | 3 |
| `social-4` | `#4F8FFF` | 4, base |

Only on the Social Type mark.

## Logo

The mark is the Academy's own: a hexagon outline holding a split head above an open book, the book's right-hand page crossed by a diagonal slash. It is one hand-drawn vector file, [public/logo.svg](public/logo.svg), traced from the original so every shape sits where it did.

| Part | Rule |
| --- | --- |
| Hexagon | Outline only, `#a3ceff`, 23 thick on an 852 canvas, with softly rounded corners |
| Head | `#eef5ff`. A disc with the part of its inside up and left of the slash left open |
| Book | One shape, `#bbdfff` at the top to `#5b9bff` at the bottom, with two open triangles either side of the slash on its right-hand page |
| Open space | Everything that was black in the original is open, so the mark sits on any surface. No fill behind it, no glow, no speckle |
| One file | The same file is the mark beside the wordmark and the tab icon. Never redraw it, recolour it or set it on a plate |
| Size | 30 beside the wordmark in the header, the footer and the chat list. Never smaller than 20 |
| Wordmark | “Personality Academy” in Manrope bold beside the mark. Below 520 wide in the landing header the wordmark drops and the mark stands alone |

## Type

| Role | Font | Size / leading |
| --- | --- | --- |
| `type-display` | Manrope 600, tracking -0.035em | 72, 60 from 700, 40 phone / 1.06 |
| `type-h2` | Manrope 600, tracking -0.03em | 38, 30 phone / 1.14 |
| `type-h3` | Manrope 700 | 18 / 1.35 |
| `type-lead` | Manrope 400, `mist` | 18, 17 phone / 1.6 |
| body | Manrope 400 | 16 / 1.625. Chat replies 16.5 |
| control | Manrope 600 | 15 |
| `type-code` | Geist Mono 500, tracking -0.02em | 15 / 1.45. Type codes only |
| `type-small` | Manrope 500 | 13.5 / 1.5 |

One family for text and headings. A heading is one colour and one style, with no eyebrow above it. Fonts are local files in `src/fonts` with their licences.

## Copy

| Do | Skip |
| --- | --- |
| Say what the control does or what happened | A label that repeats the heading or the diagram beside it |
| State only what is on record about a real person | Narrating a comparison ("Both lead with…") |
| Keep state text for stops and errors | Captions under visuals, credits inside visuals |
| Give each section one action that names what it starts | "Ask this in chat" |

Featured portraits resolve through the listed directory and use its thumbnail, card and full-profile variants.

## Surfaces

| Surface | Recipe |
| --- | --- |
| `surface-panel` | Translucent blue top to deeper blue, bright 1px top edge, faint ring. Chat visuals sit in one. |
| `surface-bubble` | Lit glass: `azure` 34% to `royal` 30%, bright top edge, ring, glow underneath. Visitor messages. |
| `surface-glass` | Navy at 62% with 18px blur, a bright top edge, a faint `sky` ring and a soft shadow. The landing nav capsule once the page scrolls. |
| `surface-menu` | A solid blue fill in the composer’s gradient rim, with a soft shadow and a faint glow. What opens above a composer. |
| `glow-pool` | Behind each landing visual, no card. |
| `silk-ground` | One ribbon of fine threads that twists across the top of a page, `azure` to `sky`, drawn by [scripts/silk.ts](scripts/silk.ts) into [src/silk.svg](src/silk.svg). Each thread is almost see-through, so the light gathers only where the ribbon folds. It is brightest at the top, gone by 410 down, and clears round the heading and the big field. The two bright folds sit about 60 down, between the page's name and its heading. Keep them there: small text on a fold cannot be read. Behind Home, Type Search, Type Chart, Analytics and a dead share link, and at 60% on Learn, which has a sky of its own. On the landing page the whole ribbon runs through the open room under the starter pills. Never behind a conversation, live or shared: that ground is flat, and the ribbon fades out in 300ms on the way in. It stands still, and content scrolls over it. |
| Portrait | Every photo carries a `focus` point (the centre of the face, in percent). Crops use it as `object-position`, so the face stays framed in a card, a circle or a tall panel. |
| Person card | One card for a person everywhere, in search results and on the homepage (`PersonTile`). The photo is inset in the card with a small margin, 4:5, corners 15. Beneath it: the name, then the type code with a very small Social Type mark at the end of the same line when there is one. Nothing floats over the photo. A long name is cut with an ellipsis. With no photo, initials stand in. |
| Answer option | All options are the same compact size, always. Right: `correct` tint, ring, glow and a tick. Wrong pick: `incorrect` tint, ring, glow and a cross. The reason appears beside the Next button once answered. No prompt text before that. |

| Shape | Radius |
| --- | --- |
| Controls, pills, stack rows | Fully round |
| Message bubbles | 24 on all corners. Single lines form pills, longer messages keep their text clear of the curves. |
| Options, clue cards | 20 to 22 |
| Panels, composer, dialogs | 26 to 28. Hero composer 32. Person cards 20 |

## Composer

| State | Inside | Ring | Outside |
| --- | --- | --- | --- |
| Rest | Solid `deep` | 1px gradient | Hero only: soft glow |
| Hover | Unchanged | Unchanged | Glow on all sides |
| Focus | Unchanged | A highlight travels round it every 5s | Stronger glow |

The inside is one solid colour in every state, and only a file held over it changes which. Never tint it, layer translucent fills in it, or move light across it.

## Layout

| Thing | Value |
| --- | --- |
| Widths | Page 1200, chat column 720, sidebar 252, hero composer 680 |
| Breakpoints | `md` 700 (sidebar, gutters, type), `lg` 1000 (features go two-column) |
| Visuals | Lay themselves out with container queries, so they fit the landing and the chat column |
| Gutters | 20, 40 from `md` |
| Touch | 44 minimum |
| Focus | 2px `sky` outline, 3px offset |
| Workspace header | Home, Type Search, Type Chart and Analytics share one heading slot and one place for the big field. Home, Type Chart and Analytics have the hero composer there, with the same bounds at any given viewport. Type Search has its bar, with the same top, width, corners, ring and glow. On a phone Type Search has no heading. Reserve the same heading height for wrapped titles. |
| Prompt examples | Rotate three examples specific to the current view. Pause while focused, while a draft exists and under reduced motion. Examples never become input. |
| Home | “What would you like to ask?” above the composer. Leave 40px on phones and 28–48px on desktop, depending on viewport height, before the illustrated Learn, Type Search, Type Chart and Analytics links. |
| Learn | A winding path through 11 chapters, with an illustration for each chapter and a chapter navigator that follows scrolling. Open any lesson in any order. The composer appears when a lesson starts. |
| Lesson | Each lesson has its own persistent conversation per visitor. Reopen it from Learn. Keep it out of Recent and Pinned on desktop and mobile. Preview objectives before Start, Continue, or Revisit. Opening the preview leaves progress unchanged. Attach the lesson title and progress segments to the composer. Expand upward in flow. Completion offers Next lesson and keeps the conversation open. |
| Chat origin | Above the first turn, one quiet line says where the chat began: “From Type Search”, “From Type Chart”, “From Analytics”. Never list filters, counts or a type code there. The assistant still receives them. Lesson context lives with the composer. Preserve it on reload and in shared snapshots. |
| Activity | A compact disclosure above the answer shows actual tool activity. Never expose raw inputs or model reasoning. |
| Type Search | One bar for everything: a type, a trait, a name, a mix of them, or a question. No Filters button and no composer. From `md` the bar takes the hero composer's place under “Discover People and Their Types”, 64 high, with one centred line under it, and the cards start where the other tools' content does. Nothing moves when results arrive. On scrolling the heading goes and the bar and its line stay, under the page's name, on the panel's own ground (`page-ground`) with the glow off. On a phone they are there from the start, above what scrolls and never sticky, because iOS draws the text cursor outside a field that sits in something sticky. The bar grows downwards as the words wrap, 38 a line, in 240ms, and never scrolls. The words that became a filter sit in a pill inside it, 30 high, reaching 9 past the words, 7 from the next one: a `sky` tint and thin ring for what is wanted, a ring alone for what is ruled out. A pill moves to the next line whole, and only breaks where a line cannot hold it. Editing is ordinary typing: a pill whose words change goes, the others stay. Punctuation after a pill stands outside it. Under the bar, while nothing is typed, “Try:” and four searches as unlike as can be in what they ask and how they are written, all on one line of a phone. Then only how many people match. While a query is read the icon pulses and the old people dim. A question gets a panel with Ask in chat, above any people it also describes. Nothing is sent until that is pressed. The address holds the query and the page, replaced rather than added to history. |
| Type Chart | One quiet background for the checklist and diagram. Use spacing to separate the two columns. Ten equally spaced switches keep both labels and icons inside a subtle track. Reserve strong contrast for selections and a visible outline for keyboard focus. Reset sits opposite the code above the diagram. Below 640px of chart width, center the code over the diagram with a 44px reset icon button on the left. Leave unknown positions blank in the diagram and Animal stack. As soon as an Animal is certain for its position, use the standard stack row with its rank badge and rank shading. The fourth row is dashed with its name in parentheses. Add modalities and function coins as they become known. The Masculine and Feminine answers show the bars and waves they put behind a coin, never gender signs. Hide the code until the first choice. Only the partial code uses question marks. No count, code input, Compare action or introductory text. |
| Analytics | One spectrum-style surface per chart. Donut and columns side by side where space permits, ranking across the full width below. Keep the cohort label inside each chat chart. |
| Starters | Four ways in, on the landing page, defined once as `STARTERS` in `src/script.ts`: Teach me from scratch, Help me find my type, See famous types, Compare two people. They are illustrated pills in a centred two by two grid of equal widths under the composer, still two across at 390 and 320, where a label may wrap. Each sends its own prompt. Pictures come from the site's notation (`StarterArt`): a small type diagram, the same diagram with unknown coins and a question mark, the four portraits overlapped, two diagrams side by side. No descriptions under the labels. |
| Results grid | Two cards across, four from 560 wide. Never three, so four and twelve always fill their rows. |
| Cards in cards | A group of cards never gets a card around it. Subjects, trait cards and the questions sit straight in the thread. |

## Stability

Nothing on the page may jump. A control inside a visual either leaves everything around it where it was, or the change is a movement the reader can follow.

| Case | How |
| --- | --- |
| Steps of an exercise | Lay every step out in the same grid cell and show one. Hidden ones are `invisible` and `inert`. |
| Reserved room | Keep the tallest step short, so little is reserved. Four short options sit two by two at every width. |
| Text or a button that appears on answer | Always render it and keep it `invisible` until needed, so its space is reserved. Reserve it in a row of its own, never inside an option, or one option looks swollen. |
| A label that changes | Give it a fixed or absolutely placed box. |
| Dialogs | `scrollbar-gutter: stable` on the page, so locking scroll cannot shift it sideways. |
| Content that has to change size | Wrap it in `Smooth` from [src/ui.tsx](src/ui.tsx). The box eases to the new height, so what sits below slides to its place. Used for the grid of search results. |
| Something closing above what the reader pressed | Hold the pressed thing at the same place on screen while the other closes. Let go the moment the reader scrolls. |
| Photos | The frame has its final size before the picture loads. The picture fades in over initials. |

## Motion

| What | Value |
| --- | --- |
| Hover, press | 150ms. Press scales to 0.96 |
| Menus, dialogs | 150 to 240ms, scaling from 0.95 |
| Section reveal | 600ms, 18px rise, once |
| Ease | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Hero lights | Four soft lights orbiting behind the headline, 37 to 83s a turn, moved by transform only |
| Arch glint | Light travelling along the arch, 11s a pass |
| Composer shine | 5s a turn, only while focused |
| A message, card or notice arriving | Rises 10px and fades in, 420ms. The first turn of a new chat arrives this way too, whether it was started in chat or from the landing page. Opening an older chat plays nothing: it is shown as it stands. |
| Reply words | Each word fades in as it lands, 380ms |
| Workspace switch | Only the content below the composer enters and exits. Keep the heading and field anchored. Skip motion under reduced motion. |
| A height that changes | 420ms on the strong ease (`Smooth`) |
| Cards joining a grid | The same rise, each 24ms after the one before. Cards that were already there do not replay it. |
| Cards leaving a grid | Fade where they stand, 200ms, while the grid closes over them. They are `inert` from the first frame. |
| Changing page | The old page stays in place at 40% until the new one can be swapped in, at least 140ms, so a swap never flashes. |
| Steps of the typing case | The old step fades out in 150ms, then the next fades in over 240ms in the same space |
| A new chat in the list | The row opens from nothing in 300ms, so the rows under it slide down |
| Thread scrolling | A long move, as when a question has just been sent, is one smooth glide that is left to land. While a reply grows the thread steps down with the text, with no glide. It stops the moment the reader scrolls, and never fights them. |

Reduced motion stops all of it: sizes change at once, cards appear and leave without fading, and the thread moves without easing. Only the hero lights, glint and idle composer examples loop automatically.

Everything that moves down, up, open or shut gets a transition. A change with none is a bug.

## Energy spectrum

| Part | Rule |
| --- | --- |
| Data | `ORDERS` in `src/ops.ts`: the sixteen Animal orders ranked from most introverted to most extroverted, with no ties. |
| Internal spacing | `energyOf`: each rank's normal score, scaled so the ends are 100% introverted and 100% extroverted. A bell curve, so most orders sit near the middle. Derived from the ranking, not measured. |
| Markers | All sixteen on one horizontal line across the bar at their percentage. Close together in the middle, further apart toward the ends. `PB/C(S)` is alone at the extroverted end, `BP/C(S)` next to it. |
| Selected | A ring on the same line. Smaller on a narrow rail. |
| Label | The order's code with “Position n of 16” beneath. Centred over the ring with a short stem, held inside the rail at the ends. |
| Never | Raise a marker off the line or stack two markers. |

## OPS notation

Keep this exact. It follows Personality Academy's own diagram.

| Part | Rule |
| --- | --- |
| Ring | One circle carries the four Animals. |
| Coins | Four filled circles on the ring, in the order first, second, last, third. Radii 86, 54, 31, 44 on a 390 wide drawing. |
| Axes | A line joins each function to its opposite. The first-to-last axis is about 1.45 times the middle one. |
| Saviors | The leading pair. Lit discs: bright gradient in their function colour, white ring, coloured glow, dark label. |
| Demons | The other two. Dark glass: near-navy inside with a faint glow of the hue, a crisp contour and a label in their function colour. |
| Telling them apart | Filled with a white ring against dark with a coloured contour. The difference holds without colour, in the diagram and in the small coins of every stack row. |
| Depth | Every coin casts a drop shadow, so it sits above the ring. |
| Modality | The ground inside the coin. Masculine: three straight upright bars in a deeper tone of the coin's own hue. Feminine: three waves running across in a paler tone. Direction, form and brightness all differ, so it reads at 16px and without colour. It never changes the coin's outline, ring or hue. A coin whose modality is not known is plain. One drawing for every coin, mark and switch: [src/modality.tsx](src/modality.tsx). `m` or `f` still stands before the name, smaller, except in stack rows, where the two letters are beside the coins. The label keeps a thin edge of the coin's colour, so it stays readable. |
| `2x` | A small mark on the two functions that are not in the last Animal. |
| Animal arcs | The ring between two neighbouring coins, one width. First, second and third step down in brightness. |
| Last Animal | Always a red dotted arc (`last`), wherever it falls on the ring, with its letter red and in brackets. |
| Animal letters | `C`, `P`, `B` or `S` outside the ring beside its arc, sized by rank. |
| Identifier | `TypeId`: the type code, then the Social Type mark, as one unit. Use it wherever a type is named. With `pill` it sits in its own capsule, which is how it heads a diagram: above the chart on a type card, top left of the type panel in a profile. The code, the pyramid's base and the number share one baseline, and the pyramid is sized in em so it scales with the text. |
| Stack | Vertical, first on top, full Animal names. The opposite of the last Animal is double activated and says `2x` at the right of its row, in plain `sky` text on the name's baseline. The first row has a light outline and a soft glow. The last is dashed, bracketed and red (`last`), like its arc on the diagram. |
| Stack detail | To the right of each row: modalities, then the two functions as small coins, a filled Savior or an outlined Demon exactly as in the diagram. |
| Social Type | A four-band pyramid with only the person's level lit in its colour, and the number beside it in the same colour. Red 1 at the apex to blue 4 at the base. |
| Accessible name | Every chart names its functions, its Animals in order, and the double-activated pair. |

The type diagram is a picture. Nothing in it responds to pointing or pressing.

## Screens

| Screen | Notes |
| --- | --- |
| Landing nav | Logo left. Join the Discord (plain text link with the external-link icon after it, new tab) then Open app on the right, nothing else. Both stay visible in both states. Below 520 wide the wordmark drops and the mark stands alone, so nothing wraps down to 320. At the top of the page it is full width and clear. Once the page scrolls it contracts over 500ms into a centred glass capsule, 760 wide at most, inset 10 from the top. The header itself keeps one height (68) and stays sticky, so the page never shifts. On a phone the capsule spans the screen with a 12 inset. |
| Landing hero | Aurora arch with orbiting lights, headline, composer, four starter pills. The hero fills the first screen under the 68 header at every screen height, phone and desktop, so the first feature starts below the fold with its own top space above it and nothing of it peeks into the hero. The hero's content does not move to fill the height: it stays at the top and the extra room goes underneath. |
| Landing features | Four sections, alternating sides: a type diagram (static), four trait spectrum cards comparing Will Smith and Keanu Reeves on Extroversion, Thinking, Gather and Intuition, the very cards the chat draws at their usual size, with the row of names centred and the cards always two and two in the middle of their area, never three and one, a typing case (answer four questions, green for right, red for wrong). |
| Landing close | “What do you want to understand?” above a second composer on a glow pool. The section adds no space above the heading, because the exercise before it already ends in reserved room. It leaves 144 below the composer on a phone and 176 from `md`, which matches the visible gap above the heading (about 146 and 178) in the exercise's starting state. |
| Landing footer | Roomy and minimal, under a hairline: the brand mark and wordmark with © 2026 on the left, Open app and Join the Discord (new tab) on the right. Nothing else. Stacks on a phone. |
| Profile dialog | On a wide screen, a centred card: the photo fills the left side edge to edge and full height (about 45% of the width), with a dark fade at its top and the name over it, top left. On the right: the identifier pill at the top left of the panel, on the same left edge as the Animal rows, with Close at the top right, then the diagram, the stack, and two small links at the bottom right. On a phone it is a bottom sheet: the photo runs edge to edge across the top (200 tall) with the name over it, and the rest follows beneath. |
| Bottom sheets | Below 700 wide, or on any small touch screen, every dialog is a bottom sheet instead of a centred card: the profile, the chat list, Rename chat and Delete this chat. Full width, anchored to the bottom edge, rounded 28 at the top only, a grab handle at the top, never taller than the screen less 28, the page dimmed behind it. Long content scrolls inside it. A swipe down, Escape, a press outside or its own Close or Cancel closes it, and focus returns to what opened it. Use the SDK dialog with `presentation` decided at the moment of opening (`sheetNow()` in `src/ui.tsx`), the `sheet` classes and `SheetHandle`. Keep centred-card positioning under the `card:` variant so it never applies to a sheet. |
| Sheet height | A sheet is as tall as what it holds, up to 12 below the top of the screen, or below the notch. It rests at that height. On a tall phone the profile's photo grows with the screen, from 200 up to 260, so the sheet rests higher there too. The profile's links have 24 under them, clear of the home bar, so the last thing in a sheet is easy to reach. |
| Delete on a phone | Still asks first, as a sheet with Cancel and Delete chat side by side. Swiping it away or pressing outside cancels. Only Delete chat deletes. |
| Sharing a chat | A chat is private until its owner opens Share. Share sits at the top right of a chat that has something in it: an icon on a phone, the icon and the word from 700 wide. It opens a small menu under the button, styled as the thread menu, the same on a phone and a desktop. Opening it makes a link to the chat as it stands, and an unchanged chat keeps the link it had. The menu holds only what to do with the link: Copy link, and Share (the device's own share, where there is one). Both are dimmed for the moment the link takes to make. The address itself is never shown, and there is nothing here to create, renew or revoke. Copy link stays open and changes to Copied with a check. Share closes the menu. When there is nothing finished to share, the menu says “Nothing to share yet. Wait for the reply to finish.” under the dimmed actions, and when the link could not be made, “That did not work. Close this and try again.” Every opening asks again, so a link from an earlier opening is never handed out. If the browser will not copy, the link is shown in a prompt to copy by hand. |
| A shared chat | What a link opens. The brand and Open app at the top, “Shared on” and the date, the chat's title, then the whole conversation drawn by the same renderer the owner saw. It is only for reading: no composer, no retry, no menus, nothing of the owner's. Cards still open and page, since that changes nothing for anyone else. “Ask your own question” closes the page, at the foot of the screen under a short chat and a comfortable distance under a long one. A link that was revoked says “This link no longer works”. |
| Link card | The picture a pasted link shows, 1200 by 630, is the landing hero held still: the dark sky, the blue glow, the horizon's arcs, and the travelling light caught on the outer arc. The brand sits small at the top left. The words are centred, in Manrope bold only. The homepage's card says “Personality Made Simple” with the hero's line under it. A shared chat's card says the chat's title in its place, set as large as its longest line allows, up to 90, in at most three balanced lines, with “Shared to you” under it. A title is always text, never markup. |
| Chat list on a phone | Home lives in the drawer. Guests can log in at the top right beside Share. Open chats, top left, raises a bottom sheet titled Chats, with a visible close button at the right of the title, 44 to the finger. The navigation sheet opens to 92dvh, capped below the safe area even with a short history. It holds Home, the tools, the pinned and recent chats each with its menu, and today's count at the foot. Each chat's menu button is always visible below 700 wide, on any pointer, and the handle is centred. The list scrolls inside the sheet and pages as it does on a desktop. Choosing a chat or destination closes the sheet. Pin acts in place. Rename and Delete take the sheet's place, one sheet at a time, never one on another, and when they close the cursor returns to Open chats. A desktop keeps its sidebar. |
| Chat | Sidebar with Home, Type Search, Type Chart, Analytics, Pinned, Recent. Title opens pin, rename, delete. Plain reply text. Diagrams, profiles and pairs sit in panels. Search results sit straight in the thread. |
| Navigation | Keep Home and More visible. Toggle More by click, tap or keyboard activation. Keep it stable on hover and focus changes. Only pinned tools and the current tool stay visible when closed. Pins are local to the browser. |
| Guest | Offer Log in at the top and free signup below Recent. Hide usage. After a completed lesson or a second conversation, offer a dismissible save reminder. At the guest limit offer an upgrade to 50 free messages per day. |
| Saved type | Account settings shows the type with Change and Remove, or Add your type. The picker takes a code or the Type Chart switches, in two columns on a desktop so everything shows at once, and the Social Type marks. Under a saved type, Settings also has the “Use my type in chat” switch. A “My type” pill always sits at the foot of the hero composer. Once a type is saved it is a switch with a “?”, which says, on hover or tap, whether chat knows the type. Never spell the code on the pill or in its “?”. Before that it is muted and looks switched off, with no “?”. Its own tooltip, on hover or keyboard focus, says “Add your type” and one short line: “Tailors answers to your type.”, or “Sign in to save your type.” for a guest. Pressing it goes to log in, or for someone logged in opens Settings at Your type. A tap goes straight there with no tooltip. It is a real link or button, never marked disabled. An open chat never gives My type a row of its own. Once a type is saved, a person icon sits beside Attach inside the composer, in the very same bare button (`button.tool`), with no ring or disc of its own: a `mist` outline like the paperclip while this chat does not use the type, filled and lit in `azure` while it does. The two icons sit 28 apart, centre to centre (`composer-tools`), each still with its own 44 by 44 to press. It opens a small menu, 208 wide on `surface-menu`, its words level with the icon: the saved type’s code in `mist`, without the Social Type mark, a “Use my type” switch, and Change, which opens Settings. No heading, no explanation, no divider. A failed save takes the top line’s place, so no row moves. The switch is one choice for the account and reaches every chat’s next reply, the open one too. Only which type a chat uses is fixed when it starts: after a change or removal the icon stays, the menu’s top line is “Keeping your earlier type here”, and Settings says the change starts with the next chat. With the type removed, Change becomes Add your type. A guest, or someone with nothing saved, gets no icon in a chat. With nothing saved, a reply can hold a “Put in your type” button that opens the picker. In the same way a reply can hold “Create free account” for a guest, or “Connect Discord” for someone signed in who has not connected it. Each is a ghost button, once to a reply, and is left out for anyone it does not suit. |
| Discord | Settings has a Discord section under Your type. Not connected: one short line and Connect Discord. Connected: one row with the person’s Discord picture, their name and a small status pill, then one row of actions. The pill moves under a name that needs the width. Join server leads until membership is verified. Never show the Discord ID or explain the status in prose. The Discord mark takes the text colour, never Discord’s own. |
| Usage meter | Inside the account menu at the foot of the chat list, show a thin bar and “N of 50 messages today”, or 200 for a verified Discord member. Drawn only once the count is known. At the limit it adds “Resets” and the time. Sample mode says “Sample replies”, nothing louder. |
| Limit and error | A quiet notice in the thread, in place of a reply. Daily and network limits read as normal assistant prose with a local reset time. An account at 50 is told how Discord raises it to 200, with Join the server and Connect Discord, or Open Settings once connected. The two buttons stack at equal width on a phone. Everyone else gets an inline community link. Failed replies offer Retry. |
| Reply text | Replies are Markdown (`Markdown` in [src/markdown.tsx](src/markdown.tsx)), set at 16.5 on 28 like the plain text they replace. Headings are bold and a step larger, never page-sized. Lists have sky bullets or haze numbers. Bold is `ice`. Links are sky, underlined, and open in a new tab. A quote has a sky rule down its left and is set in `mist`. Inline code sits on a faint chip in the code face. A reply with no Markdown in it reads exactly as before. |
| Reply tables and code | A table sits in a rounded frame with a tinted header row. A code block sits in a dark rounded box and keeps its spacing. When either is wider than the column it scrolls inside its own frame, and can be scrolled from the keyboard. The reply and the page never scroll sideways. |
| Reply safety | Raw HTML in a reply is shown as the text it is: no tag the model writes becomes an element. Only web and mail addresses become links, and the words of any other link stay as plain words. Only YouTube videos from the no-cookie host can appear in frames. |
| Pictures in a reply | A Markdown picture loads only from a plain https address: a named host, no name or password in it, not a bare machine name or a number. It is never wider than the column or taller than 340, has rounded corners and a hairline ring, loads only when near the screen, and is fetched without a referrer. A picture that is refused or fails to load is replaced by its description in `mist`. |
| Video in a reply | A bare or named YouTube link remains clickable with a player below its paragraph or list item. It is recognised only on YouTube's own hosts over https, as a watch, youtu.be, Shorts or embed address, with an id of exactly eleven characters. It plays from `youtube-nocookie.com`, never starts by itself, can go full screen, and is titled with the link's name. It is 16:9 at the full width of the column, or upright and at most 300 wide for a Short. |
| Web sources | Show inline citations only. Omit source pills and Google suggestions from all replies, including saved chats. |
| Web sources, sealed | Each suggestion sits in a frame of its own that scrolls sideways inside itself. The frame may style itself and open its search in a new tab. It cannot run script, load anything, send a form, or act as this site. None of the supplied HTML is ever put into the page itself. |
| Reply while arriving | Each word fades in as it lands, 380ms, inside whatever it belongs to: a heading, a list item, a table cell. Code arrives whole. An open bold mark is bold already, so asterisks never flash. A reply read back from history is simply there. |
| Cards in a reply | A reply can hold several cards and say where each belongs. Its words are cut at those places and the cards go between the pieces, in order. Cards with no place of their own follow the last words. A reply saved with one card and no place reads as before: its words, then the card. A place whose card has not arrived yet is simply empty. The marker itself never shows, even half-arrived. Each card in a reply is its own: opening one search in full does not open another, and the one-open rule still holds between them. |
| Refreshing a chat | A page that is still reading things back shows their shape, never an empty state. The chat list shows five soft rows. Today's count shows a soft bar and line at the size of the meter. A chat opened by its own address shows a soft title, a soft conversation (a question, lines of answer, a question, lines of answer) and the composer's place held, so nothing moves when the real ones arrive. The blank chat, with its heading and big composer, is shown only when no chat was asked for. A chat that fails to load says so with Try again. Skeletons pulse gently and are still under reduced motion. |
| The page on chat | The page itself never scrolls on chat. The chat list and the conversation are the only things that scroll, each keeps its scrolling to itself at its ends, and the header never leaves the screen. Both scrollers are positioned, so text hidden for screen readers inside them cannot stretch the page. |
| Chat list | The list of chats is what scrolls. The logo, New chat and today's count stay where they are, on a desktop and in the phone drawer. Chats are listed most recent first and arrive a page at a time: reaching the end of the list brings the next page, with three dots while it comes. If a page fails, the list says so and waits to be tried again. It does not keep trying. |
| Opening a chat | A chat that is opened or reloaded starts at its very end, even when its last reply is long. Its turns arrive a page at a time, newest first, with three dots while the first page comes. Turns read back from history are simply there: nothing animates. |
| Earlier turns | Scrolling up to the first turn on screen brings the turns before it, one page at a time, and only when the reader gets there, never the whole history at once. What the reader is looking at stays exactly where it is when earlier turns are added above, wherever they have scrolled to in the meantime. The row above the first turn keeps one height whether it is waiting, loading or offering to try again. A failed page waits to be tried again. |
| Thread scrolling | A new question is brought to the top of the view and the answer runs on below it, so a long answer is read from its start. A reply that is arriving only ever moves the thread forwards, never back up. If the reader scrolls to the very end while it is arriving, the thread stays at the end as more comes. If they scroll anywhere else, it stays exactly where they put it. |
| Long question | A question longer than six lines is folded to six, with “Show more” under it in the bubble and “Show less” once open. Folding only changes how much is on show: every word is in the page, was sent, and is saved. Animate the fold while the question’s start is visible. If it has scrolled out of view, collapse in one paint and keep the toggle and following reply in place where the scroll range allows. A question keeps its line breaks. |
| Retry | A reply that failed has Retry under its notice. A stopped reply has Retry beside “Stopped”. It is unavailable while another reply is running. Running out of messages has no Retry. |
| Trying again | When something is being tried again on the way, such as a chart that did not load, one small line under the words says so while the reply is arriving. It is gone once the reply has arrived. |
| Search results | One line: the filters the agent used, in the words Type Search uses (`NT · not Blast last`, `INTJ or INFJ`, `FF Ni/Te BP/C(S)`), then the count. A dot joins what must all hold. Searches saved earlier keep the line they had. Then four cards. No panel, no box, no inner scrollbar: the thread is the only thing that scrolls. People cannot edit a search. They ask and the agent searches again, and the earlier search stays as it was. |
| Search results in full | “Show more” opens the search in place: twelve to a page, the first four staying where they were. While the first page loads, blank cards hold the room. “Show less” is bottom left with the range beside it (`13–24 of 73`). Numbered pages are bottom right, with previous and next. On a phone the pages take their own line, right aligned, with fewer numbers. Choosing a page brings the top of the search into view. A page that fails says so and can be tried again. |
| One open at a time | A chat has one visual open in full. Opening a second search closes the first back to its four cards and its first page, as a movement, and the one being opened stays where it was pressed. A new reply never closes anything: only the reader opening another does. The chat owns which one is open (`Expanded` in [src/ui.tsx](src/ui.tsx)), so other visuals can join later. It is remembered when moving between chats. |
| Recovery | Show Retry beside a stopped reply or below a failed one. Disable it during generation. While the agent corrects a tool failure, show a temporary status under the reply. Keep completed cards in place. |
| Teaching symbols | Within prose, use rounded squares for letters, diamonds for needs and circles for functions. Retain the letter and modality labels, and draw the modality's bars or waves inside the same shape. Use them generously when teaching. A symbol is drawn once in each paragraph, heading, list item and table cell, and a repeat inside the same one is plain words. |
| Teaching diagrams | The type diagram can be drawn at the level being taught: needs, letters, Observer and Decider, or functions, with an Animal order when it is known. Same ring, sizes and Savior and Demon treatment as a full type. A coin with no letter is `sky`, which belongs to no function. |
| Side by side | Figures written on one line stand beside each other. Type diagrams, Animal stacks and Social Type pyramids take equal columns, two to a row on a phone. An axis or a combination keeps its size and wraps. |
| Social Type figure | The pyramid large, over its four social needs from first to last, ranked with the same rows as an Animal stack. The first is the largest and glows, and the last is the smallest, dashed and red. |
| Teaching figures | Give an axis, combination or Animal order scale its own line between paragraphs. No enclosing card. Keep code examples literal. The [notation guide](src/notation-guide.ts) lists valid forms. |
| Data and tool results | The agent can show a search, types, trait spectrums, questions, a count chart, and the web sources of a reply that searched. Anything saved by an earlier version still draws, through the same components. |
| Types | Draw a type diagram and its stack directly in the reply. An Animal order gets its code and stack. A person gets a clickable profile card with portrait, type and links. |
| Several types | Align subjects by their labels. Only people get a card background. Two across from 420 wide, three across from 600 for three, five or six. Cards in a row are the same height and share their rows, so every diagram starts level whatever sits above it. On a phone they are one to a row, with who it is on the left and the diagram on the right. A name wraps and is never cut short. Pressing a person opens their profile. A person with only part of a type says “Only part of this type is on record.” |
| Trait spectrums | As the Academy's TypeChart draws them: one card per trait, no card around them. The pole's name, the percentage, “Ranked 61st out of 512”, then sixteen bars showing how every type spreads from 0% to 100% on that pole, with 0% and 100% under the ends. The bar a type falls in is lit. An incomplete type gives a range for both numbers and lights every bar it could fall in, which need not be next to each other. Bar heights are the Academy's real counts (`traitHeights`). Never invent a percentage or a rank: a reply saved before those were sent lights the bars its place falls in and says where it sits in words. |
| Interactive checklist | Use the Type Chart switches and diagram in Markdown. Keep the Animal stack beside the switches on wide screens. Below 640px of available width show the diagram above the switches and omit the stack. Changes affect this example only. |
| Type Chart spectra | One shared surface, five equal graphs and a common baseline. Use spacing between traits. On narrow screens the row scrolls horizontally with the next graph partially visible. Unconstrained traits show only the distribution, with no score, rank or glow. Keep the panel height stable as results appear. Reset restores the unselected state. |
| Chat and landing spectra | Same size for all subjects and traits, 187 wide, 233 high, corners 15. The graph is 85 high with sixteen thin bars, 5 wide and 5 apart, centred and never stretched to fill the card. Three to a row in chat, and whole cards wrap. On a phone the card keeps its 233 height and goes two to a row, with bars 4 wide and 5 apart, or 3 and 4 on the narrowest screens. Every part has a fixed height, so names, numbers, bars and the 0% and 100% line up from card to card. Nothing about a card changes size when another subject or the other pole is chosen. |
| Both poles | Pressing the trait's name turns the card over to the opposite pole, with its own bars, percentage and rank. The bars ease to their new heights. |
| Several subjects on a spectrum | Up to four. The cards do not multiply: a row of names above chooses whose numbers and lit bars every card shows. Each name has a mark, two shapes each filled then hollow, so they are told apart without relying on colour. A subject that falls in exactly one bar has its mark centred under that bar on every card. Two that share a bar sit side by side. An incomplete type gets no mark, because it has no single place. |
| Count chart | A single surface around the figure. Use a donut for shares of a whole, columns for short labels and horizontal bars for long labels or multiple groups. Include omitted people in the donut as Other. Equal counts share a rank across pages. |
| Count chart, scale | A bar is its group's share of that group's own people, so groups of different sizes compare fairly on one scale. The longest bar on the chart fills the width. The total is the whole group, which can be more than the rows shown: a share is never worked out from the bars drawn. |
| Count chart, figures | Every bar ends in its figures, the percentage then the exact count: `24.4% (309)`. No sentence explains the chart. Nobody counted is no bar at all, only `0% (0)`. |
| Count chart, comparing | Pressing a group in the key brings it forward and dims the others. Pressing it again brings them back. A row lights faintly under the pointer. On a phone the label sits above its bars. To a screen reader it is a table: a row per category and a cell per group, read as “NF: 137 of 309 people, 44.3%”. |
| Question choices | Short answers sit side by side, as on the landing page. When any answer runs past about 36 characters, each answer takes the full width, one under another, so a sentence is never squeezed or cut. |
| Questions | The typing case, for any lesson the agent writes: observations, then one question at a time with the reason shown on answering, then the read. An observation says “Unprompted” or “When asked”. A point about an idea, which was not observed, says neither. In chat there is no card around it: the observations and answers are already cards. The landing page keeps its own built-in case. |
| Composer in chat | One round button, always in the same place and the same size. With nothing running it is the white Send arrow. While a reply is running and the field is empty it is Stop, a square on the quiet button. While a reply is running and something is typed it is Add to queue, white again, with lines and a plus. Its name and tooltip change with it. The white and the icons fade over 150ms. Enter sends or queues real text on a keyboard, and does nothing in an empty field: it never stops a reply. Stop is never the form's submit, so stopping cannot send. Touch keyboards, Shift+Enter and text still being composed keep their new line. Queued messages use a dashed outline. Only screen readers announce the queue status. |
| Room in the composer | The chat composer grows with the message, in three steps. Compact: one line between the icons and Send. Stacked, once the message is wider than that line or has a second one: the words take the full width, up to 130 high and then scrolling, with the icons and Send in a row beneath, exactly where they were. Expanded, only when the reader presses the arrows at the top right: a writing area of 60% of the screen in view, 460 at most, less where the header, the keyboard or a lesson needs the room. The arrows then point inwards and close it, as does Escape once any menu is closed. It returns to compact when the message is 24 narrower than the line, so nothing flickers at the edge, and when it is sent or cleared. The field is the same element throughout. Changes take 240ms with the foot held still, and a thread at its end stays there. Words scrolled past an edge fade out. The hero composer has none of this. |
| Files in the composer | A paperclip at the left, 44 round. Files can also be pasted or dropped, and the fill lightens to `navy` while one is held over it. Each becomes a chip above the words, 56 high: a 40 tile, the name on one line, its type and size beneath, and a cross. The tile is the picture itself, or an icon for a PDF or a text file. A recording has a round play button instead, and once played a thin track and the time. While a file uploads, a ring fills in the tile, the line beneath says how far it is, the cross cancels it, and Send waits. A file that cannot be used is explained in `coral` at the foot of the composer. |
| Files that were sent | A row of chips above the bubble and outside it, 8 apart, flush with its right edge, also after a reload and in a shared chat. Files sent without a word have no bubble. Always one row. A chip is 172 wide, a recording 240. Those that do not fit wait behind a `+N` chip, 52 wide, at the end. Chips tighten to 132 and 188 and cut their names only where the row would otherwise show a single file. `+N` opens every file of the message: a card 480 wide, a bottom sheet on a phone. A picture is 200 high there, a recording shows its track and length, and each file can be opened and downloaded. A recording is one player wherever it shows, so it keeps its place and plays on when the list opens or closes or the row changes width. While one plays behind `+N`, three small bars move in the chip. One plays at a time. |
| Message length | Nothing until 20,000 characters. Then a count such as 24,120 / 25,000 at the foot of the composer. Over 25,000 it turns `coral`, says how to fix it, and Send waits. |
| Phone | Sidebar becomes a bottom sheet. Features stack copy first. |
| Phone, edges | The pages draw under the notch and home bar and keep their own content clear of them: the chat's top and sides, the composer's foot, the landing page's header, sides and foot, and the foot of every sheet. |
| Phone, keyboard | The chat is exactly as tall as what can be seen, so when the keyboard comes up the header stays in view and the composer sits on the keyboard, instead of the whole chat sliding up underneath it. A thread that was at its end stays at its end. Enter is a new line on a touch keyboard. Sending is the button. |
| Phone, text and taps | Every field is 16 or larger, so a phone does not zoom in when one is focused. Every control is at least 44 tall to the finger, the name chips above the trait cards and the logo link included. Starter labels are 14, never smaller. Text does not swell when the phone is turned on its side, and a tap is never held back to see if it is a double tap. |
| Phone, scrolling | The fade at the foot of the conversation is drawn from 700 wide only. A mask over something that scrolls is repainted on every frame of a scroll, and a phone is where that costs most. |

## People data

The four people on the landing page are editorial and come from `PEOPLE` in [src/ops.ts](src/ops.ts). Add someone there only from a verified typing record, with a licensed portrait in `public/people` and its line in `credits.txt`.

People in chat are records from the archive, shaped as `Profile` in [src/contracts.ts](src/contracts.ts). Many have no Social Type and some have no photo: leave the mark out, and show initials in the photo frame. A record may link or load pictures only from ordinary web addresses. Never fill in a missing part of a type.
