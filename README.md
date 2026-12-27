# Pegs and Jokers

A private online board game for 4, 6 or 8 friends. One person hosts it on their own computer, and everyone else joins in a browser with a personal link. No accounts, nothing for friends to install, and no fee.

![A six-player game in progress](docs/game.png)

- **Private.** Every seat has its own signed link. Anyone without one is turned away.
- **Hard to break.** The game is saved after every move. Lose your connection or close the tab, and you come back to the same spot.
- **Your side faces you.** Everyone sees their own home at the bottom of their screen.
- **Ten decks.** Each player picks the style they like: Classic, Art deco, Pixel, Frontier, Cathedral, Modern, Nautical, Celestial, Botanical or Haunted.
- **Works on phones** as well as computers.

|                 Pick your deck                  |                    Split a 7                     |
| :---------------------------------------------: | :----------------------------------------------: |
| ![The ten decks to choose from](docs/decks.png) | ![Two pegs selected for a split](docs/split.png) |

## Host a game

1. Download `pegs-and-jokers.zip` from the [latest release](../../releases/latest) and unzip it.
2. Start it:
   - **Windows:** double-click `Start on Windows.bat`. If Windows says it protected your PC, choose "More info", then "Run anyway".
   - **Mac:** open Terminal, type `bash` and a space, drag `Start on Mac.command` onto the window, and press Return.
3. Your browser opens at the table. Choose 4, 6 or 8 players and the teams.
4. Wait for "Friends can join now" in the starter's window. Then press "Copy link" on each friend's row and send it to them.
5. Press "Start game".

![The table before a game, with a link for each player](docs/lobby.png)

Keep the starter's window open and the computer awake while you play. Links change each time you start the program, so send new ones.

The first start downloads up to two helper files: Node.js, only if you don't have version 22 or newer, and Cloudflare's free tunnel connector. They take about 150 MB and are kept in one folder (`~/.board-games` on a Mac, `%LOCALAPPDATA%\BoardGames` on Windows) that later versions share.

### Run it from the source code

With Node.js 22 or newer:

```sh
npm install
npm start
```

Add `-- --local` to try it on one computer without opening a tunnel, and `-- --new` to clear a saved game.

## Join a game

Open the link the host sent you, in any current browser. Type your name, pick a deck and wait for the host to start. Keep the link to yourself, because it is your seat.

If someone drops out for a while, the host can press "Play this turn for them". If a link gets into the wrong hands, the host can replace it under "Players".

## How to play

Bring your five pegs out of start, take them round the board and into your home. The first team with every peg home wins. Teammates have the same symbol on their pegs.

| Card              | What it does                                                              |
| ----------------- | ------------------------------------------------------------------------- |
| Ace               | Bring a peg out, or move 1                                                |
| King, queen, jack | Bring a peg out, or move 10                                               |
| 2 to 6, 9, 10     | Move that many holes                                                      |
| 7                 | Move 7, or split it between two pegs                                      |
| 8                 | Move back 8                                                               |
| Joker             | Move a peg from start or the track straight onto any peg of another color |

Landing on an opponent sends that peg back to start. Landing on a teammate sends that peg to the entrance of its home. You must play a card if one can move a peg, but you never have to play a joker.

The game follows the basic rules on [Pagat](https://www.pagat.com/race/pegsandjokers.html) with one change: on your turn you can move any peg on your team. The host can turn that off before a game. Where the rules are silent:

- A player chosen at random goes first.
- When the pack runs out, the played cards are shuffled into a new one.
- A joker can't take a peg out of its home.
- If a teammate is sent to their home entrance and an opponent stands there, the opponent goes back to start.

## Work on the code

TypeScript with no framework. `npm install` also builds it into `dist/`, and `npm run build` does so again after a change. The tests run on the source, so they need Node.js 22.18 or newer.

A security scan runs before every commit and stops it if something is found. The same scan is part of the check that every pull request must pass. It needs an internet connection.

| Folder        | What is in it                                               |
| ------------- | ----------------------------------------------------------- |
| `src/client/` | The page: the board, the cards and the live connection      |
| `src/server/` | The game engine, who may do what, the web server and tunnel |
| `src/shared/` | The rules and the messages, used by both                    |
| `public/`     | The page's HTML, styles and fonts                           |
| `test/`       | Tests for each rule, and whole random games                 |

```sh
npm run build   # check the types and build
npm run scan    # look for vulnerable packages, leaked secrets and risky code
npm run check   # the same plus lint, formatting and tests, as run on every pull request
npm run fix     # fix what can be fixed automatically
```

To publish a new version, publish a release with a new tag such as `v0.2`. The zip is built from it and added to the release.

Fonts are under the SIL Open Font License (see `public/fonts/LICENSES.txt`).
