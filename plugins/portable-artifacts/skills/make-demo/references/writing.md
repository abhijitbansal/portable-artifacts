# The words

Read this before you write any word for a film, a promo, a guide or a recording's titles. The drafts speak control names
(`Click Pricing.`). A viewer should hear a person who knows the product and respects their time.

Write the words once, into `brief.lines` in `demo.json`, one entry per step:

```json
"lines": { "open-waitlist": { "say": "A cancelled class refills from the waitlist.", "super": "Automatic refill" } }
```

- `say` is the spoken sentence, up to 200 characters. A walk shot speaks one sentence per step, in the step's order. End each
  with one full stop (`?` and `!` also end a sentence: none inside).
- A `say` is make-motion narration markup, not plain text: `*word*` stresses a word, `_word_` is an aside (quicker), `...` or `…` is
  a pause of 0.35 s and `(0.4)` one of that many seconds, `[word](/ipa/)` sets the sound of a word, and `\*` is a literal star
  (`skills/make-motion/references/schema.md`, "Narration markup"). A pause never ends a sentence. A `*` or `_` left open is
  refused, and so is a line of more than one sentence: `validate.mjs` names `brief.lines.<id>.say`, because make-motion would refuse
  the film. Write one sentence a step; the guide shows the line without its marks.
- `super` is the label on screen, up to 42 characters. Leave it out when the step needs no label: most steps do not.
- The film, the promo and the guide read the same lines. The hook (`opening.hook`) and the facts (`opening.facts`) are written
  in `demo.json` as before, and the drafts place them as supers. The corner chip (`2 of 3 · Search`) is built from the use
  case title. You do not write any of these as lines.
- To change a sentence after a draft, edit `brief.lines` and run `film.mjs` again with `--out <new name>.json`. It never
  overwrites a file. An edit made only in `film.json` is lost on the next draft and never reaches the promo or the guide.

Words ride on the product. A frame with text and no product is the exception: the hook when it is too long for a label, one big
number, the closing card. Put the text on the step instead of between steps. Where the drafts put each kind of word:

| Word | Where it goes | When it stays a card |
|---|---|---|
| The hook | A `lower` super on the first step of the film (the first screen of a stills promo) | Over 42 characters (a note says so) |
| A use case title | A corner `chip` super, `n of N · title`, on the first step of each use case (the film; none with one use case) | Look has no supers on a walk |
| A fact with a `step` | A `beside` super on that step | Text over 42 characters, no box on the step, or another `beside` super there |
| A step's `super` | `beside` its step on a walk (`lower` if the step has no box); `lower` on a stills screen | Look has no supers, or over 42 characters (a film's or a promo's super is left out, with one note that counts them; there is no card for it) |
| A recording's title, a range's title | A `chip` on the first clip; a `lower` super on the range's first clip, 0.4 s in | Over 42 characters or the clip is too short |

The look decides: the studio family (`studio`, `midnight`, `terminal`, `spark`) takes supers on a walk; the stills looks (`keynote`, `desk`, `cosmos`, `ledger`, `poster`, `midnight`, `terminal`, `spark`) on a screen or a clip. In any other look the words stay on cards and
a note says `look "<name>" takes no supers`. A super is at most 42 characters, counted as make-motion counts them (an emoji is two); `validate.mjs` refuses a longer one. A hook or a fact placed as a super is shown, not spoken: the card that carried it to the voice is gone, so write what the voice should say in the step's `say`.

## The rules, with pairs

Each pair is a line for a real kind of demo. In every one, the page shows what the line says: check that before you keep it.

### 1. Say the outcome, not the click

The viewer needs what they get, not which control moves.

| Before | After |
|---|---|
| Click Orders. | See every order in one place. |
| Click the Revenue tab, then click Last 30 days. | See your revenue for the last 30 days. |
| Click the Date field, then click Next. | Pick a date and see the open slots. |

### 2. One idea a sentence, 20 words at most, for the ear

Write present tense, to "you". Read it aloud: a sentence you cannot say in one breath is two.

| Before | After |
|---|---|
| Here you can see that, with the platform, a manager is able to go ahead and review all of the bookings that the team has made across every one of the locations at a glance. | Every booking, from every location, sits in one list. |
| The user can then view the invoice history. | You see every past invoice in one list. |

### 3. No control nouns, unless the viewer needs them

Say "search", not "type into the search box". Name a control only when the viewer must find it.

| Before | After |
|---|---|
| Type a name into the search field. | Search by customer name. |
| Open the Status dropdown and select Shipped. | Show only the orders that have shipped. |

### 4. No hype, no "simply" or "just", no exclamation marks

A claim with no number and no screen behind it is hype. Say what the screen shows.

| Before | After |
|---|---|
| Seamlessly unlock powerful insights with our revolutionary dashboard! | Spot a slow week at a glance. |
| Just click Export and simply download your report. | Export the report as a CSV. |

Three more rules have their own sections below: a super is a label, not a sentence ("Supers"); one closing action ("The closing
action"); numbers, names and claims only from the user or a page scout read ("Never invent a fact").

## Supers

A super is a label on the product. It is not a caption: a caption is the spoken sentence, shown.

- Sentence case, no full stop, a noun or a verb first.
- Up to 7 words and 42 characters (Netflix's English timed-text guide uses 42 characters a line, a primary source for
  subtitles; the 7-word cap is this skill's choice). `film.mjs` notes a super over 7 words, or one that repeats the narration. The chapter chip (`1 of 2 · Title`) is the drafter's label, not copy: it is not checked.
- The hook is a super too. Write it as a label of up to 42 characters: a longer one stays an opening card, and a note says so.
- Use one form across the film: all nouns (`Order search`) or all verbs (`Search orders`).
- Never the narration's words. A viewer who reads and hears the same words gets no more from the second (Mayer's redundancy
  principle, read from summaries). `film.mjs` notes a super whose words repeat its sentence, in order.
- Add what the voice does not say: a name, a number, a scope. The sentence carries the idea, the super names the thing.
- It sits beside what it names, at the moment the voice reaches it. The drafts place it. Never write a super to cover a
  moment the picture does not show.

| Before | After |
|---|---|
| Super: Here is where you can filter your orders by status. | Super: Filter by status |
| Say: See today's bookings. Super: See today's bookings | Say: Your day, in order. Super: Today's bookings |
| Say: Open the week view. Super: Open the week view | Say: See the whole week before it starts. Super: Week view |

## One line, five registers

The same fact, a studio's waitlist that refills a cancelled class, written for each audience. Only the register changes. The
fact is in all five.

| Audience | `say` | What changed |
|---|---|---|
| `end-user` | When someone cancels, the next person on the waitlist gets the spot. | Plain, in order, for the person who books. |
| `buyer` | A cancelled class refills from the waitlist. | The outcome for the studio, with no mechanism added to the fact. |
| `executive` | Cancelled classes refill on their own. | The result only, no mechanism. |
| `developer` | Cancel a booking: the first waitlist entry takes the spot. | Literal, the cause then the effect. |
| `social` | Someone cancels, and the next person gets the spot. | No term a stranger would not know, so no "waitlist". |

## Words to avoid

Guidance for you. No script checks it.

- Hype: seamless, powerful, robust, revolutionary, game-changing, effortless, unlock, supercharge, cutting-edge, elevate.
- Filler and false ease: simply, just, easy, quickly, "it's that simple", "go ahead and".
- Business jargon: leverage, utilize, incentivize, funnel.
- Exclamation marks.

Sources, with their weight: Google's developer style guide advises against "simply", "easy" and "quickly" in procedures and
against exclamation marks; Mailchimp's word list names leverage and incentivize. The rest is this skill's list. A word on
the list is fine when the product's own page uses it for a thing it names, such as a feature called "Quick add".

## The closing action

One action, verb first, the viewer's own next step. It is `brief.audience.action` and the `ending.ask` (up to 60
characters). Use the site's own call to action when scout read one. Never "learn more", "thanks for watching" or two asks.

| Before | After |
|---|---|
| Thanks for watching! Visit our website to learn more about everything we offer. | Start a free trial |
| Contact us, follow us or book a demo. | Book a demo |

Use the second line only if the site's primary call to action says it.

## Never invent a fact

A number, a name or a claim comes from the user's words or from a page scout read, and `opening.facts[].from` says which. A
fact you cannot source is cut, not softened. This covers speed ("in seconds"), counts ("10,000 teams"), comparisons and
awards. A third party's film carries no logo, brand or copied text.

| Before | After |
|---|---|
| Trusted by 10,000 teams. (the number is nowhere on the site) | Cut the line. Or, for an own or permitted product only, keep it as the site words it, with `from` naming the page: "Trusted by teams in 40 countries." For a third party, cut it: no copied text. |
| Find any order in seconds. | Find any order. (a speed claim needs a source) |

If the user gave no facts, write the hook only.

## Before you hand over

- Each sentence has one idea and fits one breath. No control noun, no hype word, no exclamation mark.
- Each super is a label of up to 7 words. None repeats its sentence.
- The film has one closing action.
- Every number, name and claim has a source.
- `film.mjs` prints no note about a placeholder sentence.
