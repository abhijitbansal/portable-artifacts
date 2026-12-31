# Signing in for a demo

Read this when step 3 of SKILL.md found no saved session for the demo's origins, or when a reused session has expired. `<skill-dir>` is the folder holding SKILL.md. A demo that needs no sign-in never reaches this file.

## 1. Tell the user, then ask

Scout reads control names and headings on their pages, which can hold private text (a person's name, an account number). It also keeps what each page says about itself (its description, hero line, navigation names, section headings and first sentences, calls to action, plans and prices), never field values, and it saves a picture of each page. Nothing is hidden: a take, a film and a guide show the page as it is, and the agent looks at them. Blur or cut anything private in your own editor. Signed in, scout opens only the start URL and the pages named in `pages`: it follows no links, because a GET link on a live account can change it or end the session. Name every page you want read. Scout and build also refuse unless git ignores the whole demo folder (it holds the account's own pictures and text, in `scout/`, the click plan files, `shots/` and the take folders): keep the whole demo folder out of git. The default `.scratch/demos/<name>/` usually is; otherwise add the folder to a `.gitignore`. Say that in one message, then offer the two ways below and let them pick. Without their yes, nothing runs.

The user types their own sign-in, in the browser window (their own Chrome, or the one `login` opens). Never ask for, type or repeat a password, a code or a cookie, and never open or print a saved session file: the scripts read it, you do not.

## 2. First choice: borrow the sign-in from the Chrome they already use

`node <skill-dir>/scripts/session.mjs from-chrome <url> --name <name>` (add `--origin <origin>` for each other origin the site uses).

- They must be signed in to the site in Chrome 144 or later.
- They open `chrome://inspect/#remote-debugging` in Chrome and turn the toggle on. They click Allow only right after you run the command, and they can turn the toggle off again when it has finished: while it is on, any program on their computer can ask for the Allow dialog.
- Each run, Chrome shows an Allow dialog and they click Allow; the command waits 60 seconds for it.
- It copies only the demo's origins into the store, opens one new tab and closes it again, closes no other tab, and does not change their browser's settings. Recording still runs in the bundled browser.
- After copying, it loads the start address once in the bundled browser with the copied sign-in, the way scout does (see "What `from-chrome` reads"). It refuses to save when that page asks for a sign-in or goes to another origin, and saves with a warning line when it cannot tell (the page did not load, an error status, another headless browser is running, or the check could not run). It skips the check when the address is itself a sign-in, consent or challenge page (a path segment such as `login`, `signin`, `sign-in`, `auth`, `sso`, `consent`, `captcha`, `challenge` or `verify`).
- If it prints `not signed in to <origin> in Chrome?` or `the start page went to <origin>, likely a sign-in there`, it saved nothing and left any session of that name alone: they sign in to the site in Chrome and run it again. If they are signed in there and it still refuses, the site does not accept copied cookies (device-bound sessions): use `login`.
- If it prints `this program may not read Chrome's DevToolsActivePort`, ask the user for the port shown at `chrome://inspect/#remote-debugging` (offer 9222 as the default), then run it again with `--endpoint ws://127.0.0.1:<port>/devtools/browser`. This was reported from an agent host on a managed Mac.

## 3. Second choice: `login`

Run `node <skill-dir>/scripts/session.mjs login <url> --name <name>` in the background, or have them run it (`--origin <origin>` for each other origin the site uses). A window opens: they sign in and CLOSE it. Quitting the browser saves nothing, and so does closing it with nothing of the site stored (`no sign-in of <origin> when the window closed`). After they close the window, it loads the start address once in the bundled browser with what was saved, the way scout does, and refuses to save when that page still asks for a sign-in or goes to another origin (`the start page still asks for a sign-in at <origin>`); it saves with a warning line when it cannot tell, and skips the check when the address is itself a sign-in page. It gives up after 15 minutes.

## 4. After either command

It prints the name, origins and a cookie count. Add `"session": "<name>"` to `demo.json` and validate again.

## 5. A reused session that has expired

If scout later exits "not signed in" with a session you reused, the sign-in has expired. Offer `from-chrome` or `login` again under the same name (it replaces the file), then run scout again.

## What `from-chrome` reads

It connects once to the running Chrome (stable, default profile; Chrome asks the user to Allow) and keeps the cookies and localStorage of the listed origins only. The whole profile's cookies pass through memory while it filters; nothing else is kept or printed. The command picks the cookies itself: a domain cookie is kept when its domain covers a listed host, a host-only cookie only for that exact host, with no path or port rule. Storage is read in the one tab it opens: every request that tab makes is answered with an empty page, so no request reaches the site and no frame or script of the site runs, except that a service worker the site already installed in this Chrome can answer the tab itself (as when the user opens the site), and it visits each listed origin in turn and reads its localStorage. IndexedDB is not copied; a site that keeps its sign-in only there needs `login`. No other tab is opened or closed, the read stops after 30 seconds, and it disconnects without closing Chrome. It prints counts only. The endpoint is loopback only. The check visit that follows is separate from that tab: it runs in the bundled browser and loads the start page once, signed in, the way scout does: its subresources and the page's own requests (non-GET ones included) run as for any visitor, a move of the page off the listed origins or one that is not a GET is refused (a server redirect's own GET goes out first), and it prints fixed words, origins and, when it cannot tell, the wall reason, which can quote the page's title.

## Where a session is kept

`login` and `from-chrome` write the sign-in state to `demo-sessions/<name>.json` in the plugin data folder when the host sets one, else the user cache folder (`portable-artifacts`), folder mode 0700 and file 0600 (POSIX modes; they do nothing on Windows). Nothing prints its content. A saved session stays until the user asks to remove it with `session.mjs forget <name>`.
